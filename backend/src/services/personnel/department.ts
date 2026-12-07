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
    const managed = await tx.referenceOption.findUnique({
        where: {
            catalog_normalized: { catalog: "departments", normalized: key },
        },
    });
    if (managed) {
        if (!managed.is_active)
            throw new HttpError(
                409,
                "This reference value is disabled. Choose an enabled value.",
            );
        return managed.name;
    }

    // Support historical seed/import values and the original permission contract.
    const existing = await tx.department.findUnique({
        where: { normalized_name: key },
    });
    const legacy = (
        await tx.employee.findMany({
            distinct: ["department"],
            select: { department: true },
        })
    ).find((row) => department_key(row.department) === key);
    if (!can_create && !existing && !legacy) {
        throw new HttpError(
            403,
            "Personnel management permission required to add a department.",
        );
    }
    const canonical =
        existing?.department_name ??
        (legacy ? department_name(legacy.department) : name);
    // Native upsert preserves disabled status on concurrent saves and mirrors the new
    // reference option to the compatibility table via the migration trigger.
    const rows = await tx.$queryRaw<{ name: string; is_active: boolean }[]>`
        INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
        VALUES (gen_random_uuid(), 'departments', ${canonical}, ${key})
        ON CONFLICT ("catalog", "normalized") DO UPDATE SET "normalized" = EXCLUDED."normalized"
        RETURNING "name", "is_active"
    `;
    if (!rows[0].is_active)
        throw new HttpError(
            409,
            "This reference value is disabled. Choose an enabled value.",
        );
    return rows[0].name;
}
