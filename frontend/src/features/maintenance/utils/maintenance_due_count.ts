const due_date_format = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
});

export function format_due_date(value: string) {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? value : due_date_format.format(date);
}

export function format_due_interval(
    value: number | null,
    unit: "day" | "hour",
    upcoming_suffix = "",
) {
    if (value == null) return "Not scheduled";

    const amount = Math.abs(value);
    const suffix = value < 0 ? " overdue" : upcoming_suffix;
    return `${amount.toLocaleString()} ${unit}${amount === 1 ? "" : "s"}${suffix}`;
}
