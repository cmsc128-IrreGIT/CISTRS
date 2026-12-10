// Shared maintenance deadline and dashboard-register view rules.
import { date_value } from "../../../shared/utils/local_date";
import type { MaintenanceSummaryRecord } from "./maintenance_summary";

export const MAINTENANCE_ALERT_DAYS = 30;
export const MAINTENANCE_ALERT_HOURS = 20;

export const maintenance_view_labels = {
    overdue: "Overdue tasks",
    soon: "Due soon (30 days or 20 flight hours)",
    month: "Accomplishments this month",
} as const;
export type MaintenanceRecordView = keyof typeof maintenance_view_labels;

export function parse_maintenance_view(
    value: string | null,
): MaintenanceRecordView | null {
    return value === "overdue" || value === "soon" || value === "month"
        ? value
        : null;
}

export function maintenance_due_soon(
    record: MaintenanceSummaryRecord,
    now = new Date(),
) {
    if (record.overdue) return false;
    const today = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
    );
    const due = /^\d{4}-\d{2}-\d{2}$/.test(record.due_date)
        ? Date.parse(record.due_date + "T00:00:00Z")
        : NaN;
    const days = (due - today) / 86_400_000;
    return (
        (days >= 0 && days <= MAINTENANCE_ALERT_DAYS) ||
        (record.hours_until_due != null &&
            record.hours_until_due >= 0 &&
            record.hours_until_due <= MAINTENANCE_ALERT_HOURS)
    );
}

export function matches_maintenance_view(
    record: MaintenanceSummaryRecord,
    view: MaintenanceRecordView | null,
    now = new Date(),
) {
    if (!view) return true;
    if (view === "month") {
        const today = date_value(now);
        const date = record.accomplished_date;
        return (
            /^\d{4}-\d{2}-\d{2}$/.test(date) &&
            date.startsWith(today.slice(0, 7)) &&
            date <= today
        );
    }
    if (!record.due_date && record.due_hours == null) return false;
    return view === "overdue"
        ? record.overdue
        : maintenance_due_soon(record, now);
}
