import type { PersonnelRecord } from "../types/personnel_types";

type RouteRecord = Pick<PersonnelRecord, "id" | "employee_number">;
type RouteAccess = { employee_id: string; can_manage: boolean };
export const personnel_uuid_pattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reserved = new Set(["me", "new", "availability"]);

// Employee numbers are display aliases only. UUIDs remain authoritative for APIs.
export function find_personnel_route_record<T extends RouteRecord>(
    rows: readonly T[],
    route: string | undefined,
    employee_id?: string,
): T | undefined {
    if (!route || (reserved.has(route.toLowerCase()) && route !== "me"))
        return undefined;
    if (route === "me") return rows.find((row) => row.id === employee_id);
    const by_id = rows.find((row) => row.id === route);
    if (by_id) return by_id;
    // UUID-shaped identifiers cannot be interpreted as employee numbers.
    if (personnel_uuid_pattern.test(route)) return undefined;
    const matches = rows.filter((row) => row.employee_number === route);
    return matches.length === 1 ? matches[0] : undefined;
}

export function personnel_profile_path(
    record: RouteRecord,
    access: RouteAccess,
): string {
    if (!access.can_manage && record.id === access.employee_id)
        return "/personnel/me";
    const number = record.employee_number;
    const safe =
        typeof number === "string" &&
        /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(number) &&
        !reserved.has(number.toLowerCase()) &&
        !personnel_uuid_pattern.test(number);
    return `/personnel/${encodeURIComponent(safe ? number : record.id)}`;
}
