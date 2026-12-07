// Caller must hold a database write lock when allocating from stored numbers.
// BigInt prevents precision loss for long, valid employee identifiers.
export function nextEmployeeNumber(numbers: readonly string[]): string {
    let max = BigInt(0);
    for (const number of numbers) {
        const match = /^SA-(\d{4,})$/i.exec(number);
        if (!match) continue;
        const value = BigInt(match[1]);
        if (value > max) max = value;
    }
    const next = `SA-${String(max + BigInt(1)).padStart(4, "0")}`;
    if (next.length > 20) throw new Error("Employee ID range exhausted.");
    return next;
}
