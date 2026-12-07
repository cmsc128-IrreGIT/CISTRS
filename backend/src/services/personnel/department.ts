import type { Prisma } from "../../generated/prisma/client.js";
import { HttpError } from "../../lib/httpError.js";

export const department_name = (value: string) =>
    value.trim().replace(/\s+/g, " ");
export const department_key = (value: string) =>
    department_name(value).toLowerCase();

// Initial suggested defaults, not constraints or access-control rules.
const position_defaults: Readonly<
    Record<string, readonly [string, string | null]>
> = {
    Captain: ["Flight Operations", "Pilot"],
    "First Officer": ["Flight Operations", "Pilot"],
    "Chief Aircraft Mechanic": [
        "Maintenance",
        "Aircraft Maintenance Technician",
    ],
    "Inventory Officer": ["Inventory", "Inventory Personnel"],
    "Accountable Manager": ["Operations", "Operations Personnel"],
    "Quality Manager": ["Quality and Safety", "Quality / Safety Personnel"],
    "Assistant Safety Manager": [
        "Quality and Safety",
        "Quality / Safety Personnel",
    ],
    "President / CEO": ["Executive Management", null],
};

export function position_assignment_defaults(position: string) {
    return Object.prototype.hasOwnProperty.call(position_defaults, position)
        ? position_defaults[position]
        : undefined;
}

// Old seed/import records may predate the catalog. Keep their names selectable.
export function merge_department_names(catalog: string[], legacy: string[]) {
    const values = new Map<string, string>();
    for (const name of [...catalog, ...legacy]) {
        const key = department_key(name);
        if (key && !values.has(key)) values.set(key, department_name(name));
    }
    return [...values.values()].sort((a, b) => a.localeCompare(b));
}

export async function resolve_department(
    tx: Prisma.TransactionClient,
    value: string,
    can_create: boolean,
) {
    const name = department_name(value);
    const key = department_key(name);
    if (!key || name.length > 100)
        throw new HttpError(400, "Enter a valid department name.");
    const existing = await tx.department.findUnique({
        where: { normalized_name: key },
    });
    if (existing) return existing.department_name;

    // Preserve the existing text API and legacy seed/import values.
    const legacy = (
        await tx.employee.findMany({
            distinct: ["department"],
            select: { department: true },
        })
    ).find((row) => department_key(row.department) === key);
    if (!can_create) {
        if (legacy) return legacy.department;
        throw new HttpError(
            403,
            "Personnel management permission required to add a department.",
        );
    }
    // Atomic native PostgreSQL upsert, including concurrent admin saves.
    const rows = await tx.$queryRaw<{ department_name: string }[]>`
        INSERT INTO "department" ("department_UUID", "department_name", "normalized_name")
        VALUES (gen_random_uuid(), ${legacy ? department_name(legacy.department) : name}, ${key})
        ON CONFLICT ("normalized_name") DO UPDATE SET "normalized_name" = EXCLUDED."normalized_name"
        RETURNING "department_name"
    `;
    return rows[0].department_name;
}
