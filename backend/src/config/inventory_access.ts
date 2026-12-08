import { FEATURE } from "./permissions.js";

// Match the position-based inventory workspace rule. An Administrator workspace
// label alone must never grant operational access. The Inventory feature is required.
export function canManageInventory(
    features: readonly string[],
    position: string,
) {
    if (!features.includes(FEATURE.Inventory)) return false;
    if (
        /\b(admin|administrator|accountable manager|president|ceo)\b/i.test(
            position,
        )
    )
        return true;
    const mechanic = /\b(mechanic|maintenance)\b/i.test(position);
    const pilot = /\b(pilot|captain|first officer)\b/i.test(position);
    const inventory = /\binventory\b/i.test(position);
    // A combined Inventory & Mechanic position explicitly manages inventory;
    // Pilot & Mechanic and ordinary mechanics retain read-only stock access.
    return !mechanic || (inventory && !pilot);
}
