import type {
    InventoryItem,
    InventoryLocation,
} from "../types/inventory_types";

export function get_inventory_locations(
    items: InventoryItem[],
): InventoryLocation[] {
    const locations = new Map<string, InventoryLocation>();
    for (const item of items) {
        for (const location of item.locations) {
            locations.set(location.location_UUID, location);
        }
    }
    return Array.from(locations.values());
}

export function inventory_location_label(location: {
    location_name: string;
    storage_area: string | null;
}) {
    return location.storage_area
        ? `${location.location_name} / ${location.storage_area}`
        : location.location_name;
}

export function inventory_today() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 10);
}

// Required-by dates use the same business day as the backend, even when the browser is abroad.
export function inventory_request_today(now = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(now);
    const part = (type: string) =>
        parts.find((item) => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
}

export function inventory_request_date_is_valid(
    value: string,
    now = new Date(),
): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
        return false;
    const day = new Date(`${value}T00:00:00.000Z`);
    return (
        Number.isFinite(day.getTime()) &&
        day.toISOString().slice(0, 10) === value &&
        value >= inventory_request_today(now)
    );
}

export function inventory_request_date(value: string | null) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
        ? "—"
        : date.toLocaleDateString("en-GB", {
              dateStyle: "medium",
              timeZone: "UTC",
          });
}

export function can_review_inventory_requests(position: string) {
    return /\b(admin|administrator|accountable manager|president|ceo|inventory officer)\b/i.test(
        position,
    );
}
