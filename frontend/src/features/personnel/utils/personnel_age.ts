// Date-only arithmetic: birthdays, not elapsed milliseconds or year alone.
export function personnel_today(now = new Date()): string {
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

export function valid_personnel_date(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
        return false;
    const date = new Date(`${value}T00:00:00Z`);
    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
}

export function personnel_age(birth: string, on: string): number | null {
    if (!valid_personnel_date(birth) || !valid_personnel_date(on) || birth > on)
        return null;
    return (
        Number(on.slice(0, 4)) -
        Number(birth.slice(0, 4)) -
        (on.slice(5) < birth.slice(5) ? 1 : 0)
    );
}

export function minimum_personnel_age(
    category?: string,
    position?: string,
): number {
    const c = category?.trim().toLowerCase();
    const p = position?.trim().toLowerCase();
    return c === "pilot" ||
        c === "aircraft maintenance technician" ||
        p === "captain" ||
        p === "first officer" ||
        p === "chief aircraft mechanic" ||
        p === "aircraft maintenance technician"
        ? 18
        : 15;
}

export function latest_personnel_birth_date(
    on: string,
    minimum: number,
): string {
    const year = Number(on.slice(0, 4)) - minimum;
    const month = Number(on.slice(5, 7));
    const day = Math.min(
        Number(on.slice(8, 10)),
        new Date(Date.UTC(year, month, 0)).getUTCDate(),
    );
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
