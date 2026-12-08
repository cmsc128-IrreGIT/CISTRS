// Restock dates are date-only business values in the Philippine time zone.
export function restock_today(now = new Date()): string {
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

export function restock_date_is_valid(
    value: string,
    now = new Date(),
): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
        return false;
    const day = new Date(`${value}T00:00:00.000Z`);
    return (
        Number.isFinite(day.getTime()) &&
        day.toISOString().slice(0, 10) === value &&
        value >= restock_today(now)
    );
}
