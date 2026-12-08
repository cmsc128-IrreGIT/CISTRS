import type { InventoryItem } from "../../inventory/types/inventory_types";
import { get_stock_status } from "../../inventory/utils/stock_status";
import type { MaintenanceSummaryRecord } from "../../maintenance/utils/maintenance_summary";

// Calendar-date windows, independent of notification delivery schedules.
export const DASHBOARD_ALERT_DAYS = 30;
export const DASHBOARD_ALERT_HOURS = 20;

export function expiry_alert(value?: string | null, now = new Date()) {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const today = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
    );
    const expiry = Date.parse(value + "T00:00:00Z");
    const days = (expiry - today) / 86_400_000;
    if (days < 0) return "expired" as const;
    if (days <= DASHBOARD_ALERT_DAYS) return "expiring" as const;
    return null;
}

export function has_stock_alert(item: InventoryItem) {
    return (
        get_stock_status(item) !== "in_stock" ||
        expiry_alert(item.expiry_date) !== null
    );
}

export function stock_alert_priority(item: InventoryItem) {
    if (get_stock_status(item) === "out_of_stock") return 0;
    if (expiry_alert(item.expiry_date) === "expired") return 1;
    if (get_stock_status(item) === "low_stock") return 2;
    return 3;
}

export function maintenance_due_soon(record: MaintenanceSummaryRecord) {
    if (record.overdue) return false;
    const date = expiry_alert(record.due_date);
    return (
        date === "expiring" ||
        (record.hours_until_due != null &&
            record.hours_until_due >= 0 &&
            record.hours_until_due <= DASHBOARD_ALERT_HOURS)
    );
}

export function aircraft_requires_attention(status: string) {
    return !["airworthy", "operational"].includes(status.trim().toLowerCase());
}
