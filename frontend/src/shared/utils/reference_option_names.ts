// The first spelling wins. Prefer managed values, except for a currently edited legacy value.
export function uniqueReferenceNames(
    values: readonly string[],
    normalize = (value: string) =>
        value.trim().replace(/\s+/g, " ").toLowerCase(),
): string[] {
    const seen = new Set<string>();
    return values.filter((value) => {
        const key = normalize(value);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}
