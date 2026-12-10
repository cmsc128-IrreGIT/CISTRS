import type { MaintenanceSummaryRecord } from "../../maintenance/utils/maintenance_summary";

// Match dashboard alert classification: compare UTC calendar dates, not elapsed hours.
export function maintenance_deadline_label(
    record: MaintenanceSummaryRecord,
    soon: boolean,
    now = new Date(),
): string {
    const date = record.due_date;
    const today = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
    );
    const due = /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? Date.parse(date + "T00:00:00Z")
        : NaN;
    const days =
        Number.isFinite(due) &&
        new Date(due).toISOString().slice(0, 10) === date
            ? (due - today) / 86_400_000
            : NaN;
    const hours = record.hours_until_due;
    const valid_hours = typeof hours === "number" && Number.isFinite(hours);
    const day_label = (n: number) => (n === 1 ? "1 day" : `${n} days`);
    const hour_label = (n: number) => `${Number(n.toFixed(2))} h`;
    if (record.overdue) {
        if (days < 0) return `${day_label(-days)} overdue`;
        if (valid_hours && hours < 0) return `${hour_label(-hours)} overdue`;
        return "Overdue";
    }
    if (soon) {
        if (days === 0) return "Due today";
        if (days > 0 && days <= 30) return `Due in ${day_label(days)}`;
        if (valid_hours && hours === 0) return "Due now";
        if (valid_hours && hours > 0 && hours <= 20)
            return `Due in ${hour_label(hours)}`;
        return "Due soon";
    }
    return record.status || "Not recorded";
}
