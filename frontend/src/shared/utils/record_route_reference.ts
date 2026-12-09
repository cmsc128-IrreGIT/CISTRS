// Browser-only display references. These are reversible, not a security boundary.
// The original UUID remains the identity sent to services and APIs.
const uuid_pattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const compact_pattern = /^~[A-Za-z0-9_-]{22}$/;

export function compact_record_reference(id: string): string {
    if (!uuid_pattern.test(id)) return id;
    const hex = id.replaceAll("-", "");
    const bytes = Array.from({ length: 16 }, (_, index) =>
        parseInt(hex.slice(index * 2, index * 2 + 2), 16),
    );
    return (
        "~" +
        btoa(String.fromCharCode(...bytes))
            .replaceAll("+", "-")
            .replaceAll("/", "_")
            .replace(/=+$/, "")
    );
}

export function decode_record_reference(id?: string): string | undefined {
    if (!id || !compact_pattern.test(id)) return id;
    try {
        const bytes = atob(
            id.slice(1).replaceAll("-", "+").replaceAll("_", "/") + "==",
        );
        if (bytes.length !== 16) return id;
        const hex = Array.from(bytes, (byte) =>
            byte.charCodeAt(0).toString(16).padStart(2, "0"),
        ).join("");
        const uuid = [
            hex.slice(0, 8),
            hex.slice(8, 12),
            hex.slice(12, 16),
            hex.slice(16, 20),
            hex.slice(20),
        ].join("-");
        return compact_record_reference(uuid) === id ? uuid : id;
    } catch {
        return id;
    }
}

// Only detail/edit routes in the three affected modules are canonicalized.
// Do not change unrelated pages, query parameters, hashes, or record permissions.
export function compact_record_path(pathname: string): string {
    const match = pathname.match(
        /^\/(aircraft|inventory|logbook)\/([^/]+)(\/(?:status|edit))?(\/?)$/i,
    );
    if (!match) return pathname;
    const [, module, id, suffix = "", trailing = ""] = match;
    const allowed_suffix =
        module.toLowerCase() === "aircraft" ? "/status" : "/edit";
    if (suffix && suffix.toLowerCase() !== allowed_suffix) return pathname;
    const reference = compact_record_reference(id);
    return reference === id
        ? pathname
        : "/" + module + "/" + reference + suffix + trailing;
}

// CISTRS: lossless readable record routes v3
// A readable prefix is presentation only. The full reversible UUID is the identity.
// A shortened hash or a list index cannot safely identify a flight across deletion,
// insertion, changes to its route, or different browser sessions.
const reserved_record_segments = new Set([
    "new",
    "edit",
    "status",
    "history",
    "report",
    "changes",
    "requests",
    "corrections",
    "decommissioned",
    "restock-requests",
    "stock-corrections",
    "availability",
    "me",
]);
const safe_record_segment = (value: string) =>
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/.test(value) &&
    !reserved_record_segments.has(value.toLowerCase()) &&
    !uuid_pattern.test(value);

export function record_slug(value: string): string {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Za-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
}

function exact_readable_reference(label: string, id: string): string {
    if (!uuid_pattern.test(id)) return id;
    const prefix = record_slug(label).slice(0, 24).replace(/-+$/, "");
    return prefix + compact_record_reference(id);
}

// Accept old raw UUIDs, old lossless compact UUIDs, and new labelled UUIDs.
// Never resolve a truncated hash or sequential list number to a flight/task.
function exact_route_id(route: string): string | undefined {
    if (uuid_pattern.test(route)) return route.toLowerCase();
    const match = route.match(
        /^(?:[A-Za-z0-9][A-Za-z0-9-]{0,23})?(~[A-Za-z0-9_-]{22})$/,
    );
    if (!match) return undefined;
    const decoded = decode_record_reference(match[1]);
    return decoded && uuid_pattern.test(decoded) ? decoded : undefined;
}

export function aircraft_readable_reference(row: {
    registration: string;
}): string {
    return row.registration;
}
export function inventory_readable_reference(row: {
    part_number: string;
}): string {
    return row.part_number;
}
// CISTRS: permanent flight references v1
const permanent_flight_pattern = /^[A-Z0-9]+(?:-[A-Z0-9]+)*-[0-9]{3,}$/;
function permanent_flight_reference(row: {
    flight_reference?: string;
}): string | undefined {
    const value = row.flight_reference;
    return value &&
        permanent_flight_pattern.test(value) &&
        safe_record_segment(value)
        ? value
        : undefined;
}

export function logbook_readable_reference(row: {
    flight_reference?: string;
    sector_UUID: string;
    route: string;
    flight_date: string;
    aircraft: { registration: string };
}): string {
    const permanent = permanent_flight_reference(row);
    if (permanent) return permanent;
    return exact_readable_reference(
        record_slug(row.route) || "flight",
        row.sector_UUID,
    );
}
export function maintenance_readable_reference(
    row: {
        aircraft: { registration: string };
    } & (
        | { ad_UUID: string; faa_ad_number: string }
        | { cpcp_UUID: string; task_reference: string }
    ),
): string {
    const ad = "ad_UUID" in row;
    return exact_readable_reference(
        ad ? "AD-" + row.faa_ad_number : "CPCP-" + row.task_reference,
        ad ? row.ad_UUID : row.cpcp_UUID,
    );
}

type RecordReader<T> = (row: T) => string;
export function find_readable_record<T>(
    rows: readonly T[],
    route: string | undefined,
    get_id: RecordReader<T>,
    get_reference: RecordReader<T>,
): T | undefined {
    if (!route) return undefined;
    const exact_id = exact_route_id(route);
    if (exact_id) {
        const matches = rows.filter(
            (row) => get_id(row).toLowerCase() === exact_id,
        );
        return matches.length === 1 ? matches[0] : undefined;
    }
    // Malformed encoded IDs must fail closed; never fall through to an alias.
    if (route.includes("~")) return undefined;
    // Legacy non-UUID identifiers (including test fixtures).
    const direct = rows.filter((row) => get_id(row) === route);
    if (direct.length) return direct.length === 1 ? direct[0] : undefined;
    if (!safe_record_segment(route)) return undefined;
    // Existing Inventory/Aircraft business-key lookups only. Flights and tasks
    // return a labelled lossless ID instead, so old hash-only aliases fail closed.
    const matches = rows.filter((row) => get_reference(row) === route);
    return matches.length === 1 ? matches[0] : undefined;
}
export function readable_record_segment<T>(
    rows: readonly T[],
    record: T,
    get_id: RecordReader<T>,
    get_reference: RecordReader<T>,
): string {
    const id = get_id(record);
    if (!uuid_pattern.test(id)) return id;
    const candidate = get_reference(record);
    if (exact_route_id(candidate) === id.toLowerCase()) return candidate;
    if (
        safe_record_segment(candidate) &&
        rows.filter((row) => get_reference(row) === candidate).length === 1 &&
        !rows.some((row) => get_id(row) !== id && get_id(row) === candidate)
    )
        return candidate;
    return compact_record_reference(id);
}

// CISTRS: clean detail navigation v1
// The visible label is not a record key. Only an exact UUID from the current
// history entry, or an explicitly identifiable legacy link, can select a record.
export type DetailNavigationModule = "logbook" | "maintenance";

export function detail_navigation_label(
    label: string,
    fallback: string,
): string {
    const slug = record_slug(label);
    return safe_record_segment(slug) ? slug : fallback;
}

export function logbook_navigation_label(row: {
    route: string;
    flight_reference?: string;
}): string {
    const permanent = permanent_flight_reference(row);
    if (permanent) return permanent;
    return detail_navigation_label(row.route, "flight");
}

export function maintenance_navigation_label(
    row:
        | { ad_UUID: string; faa_ad_number: string }
        | { cpcp_UUID: string; task_reference: string },
): string {
    return detail_navigation_label(
        "ad_UUID" in row
            ? "AD-" + row.faa_ad_number
            : "CPCP-" + row.task_reference,
        "task",
    );
}

export function detail_navigation_state(
    previous: unknown,
    module: DetailNavigationModule,
    reference: string,
    id: string,
) {
    const other =
        previous && typeof previous === "object" && !Array.isArray(previous)
            ? previous
            : {};
    return { ...other, cistrs_record_navigation: { module, reference, id } };
}

export function detail_navigation_id(
    state: unknown,
    module: DetailNavigationModule,
    route: string | undefined,
): string | undefined {
    if (
        !route ||
        !safe_record_segment(route) ||
        !state ||
        typeof state !== "object" ||
        !("cistrs_record_navigation" in state)
    )
        return undefined;
    const detail = state.cistrs_record_navigation;
    if (
        !detail ||
        typeof detail !== "object" ||
        !("module" in detail) ||
        !("reference" in detail) ||
        !("id" in detail)
    )
        return undefined;
    if (
        detail.module !== module ||
        detail.reference !== route ||
        typeof detail.id !== "string" ||
        !uuid_pattern.test(detail.id)
    )
        return undefined;
    return detail.id.toLowerCase();
}

export function find_detail_navigation_record<T>(
    rows: readonly T[],
    route: string | undefined,
    state: unknown,
    module: DetailNavigationModule,
    get_id: (row: T) => string,
    get_legacy_reference: (row: T) => string,
): T | undefined {
    // A permanent reference must resolve independently of browser history.
    if (module === "logbook" && route && permanent_flight_pattern.test(route)) {
        return find_readable_record(rows, route, get_id, get_legacy_reference);
    }
    const id = detail_navigation_id(state, module, route);
    if (id) {
        // A deleted record or missing permission must not select a different
        // row with the same label. Never fall back to a name or list index.
        const matches = rows.filter((row) => get_id(row).toLowerCase() === id);
        return matches.length === 1 ? matches[0] : undefined;
    }
    // The installed lossless resolver accepts raw UUIDs and full encoded IDs.
    // A label by itself is not enough to resolve a production flight or task.
    return find_readable_record(rows, route, get_id, get_legacy_reference);
}

export function detail_navigation_segment(
    id: string,
    label: string,
): string | undefined {
    return uuid_pattern.test(id) && safe_record_segment(label)
        ? label
        : undefined;
}
