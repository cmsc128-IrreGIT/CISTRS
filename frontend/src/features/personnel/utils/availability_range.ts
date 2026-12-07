export function range_day_count(start: string, end: string) {
    return (
        (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
            86_400_000 +
        1
    );
}
