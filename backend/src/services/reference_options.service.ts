import { z } from "zod";
import { inventoryUnitKey } from "./inventory/unit_names.js";
import { prisma } from "../lib/prisma.js";
import { parseOrThrow } from "../lib/validate.js";
import { HttpError } from "../lib/httpError.js";
import { isPrismaError } from "../lib/dbErrors.js";
import { recordAuditEvent, type AuditActor } from "./audit.service.js";

const catalogs = {
    inventory_units: 20,
    inventory_categories: 100,
    departments: 100,
    maintenance_work_types: 100,
    aircraft_document_types: 120,
    ad_categories: 100,
} as const;
const selection = { id: true, name: true, description: true } as const;

function catalog_key(value: unknown): keyof typeof catalogs {
    if (
        typeof value !== "string" ||
        !Object.prototype.hasOwnProperty.call(catalogs, value)
    )
        throw new HttpError(404, "Unknown reference catalog");
    return value as keyof typeof catalogs;
}

export async function listReferenceOptions(value: unknown) {
    const catalog = catalog_key(value);
    return prisma.referenceOption.findMany({
        where: { catalog, is_active: true },
        orderBy: { normalized: "asc" },
        select: selection,
    });
}

export async function createReferenceOption(
    value: unknown,
    body: unknown,
    actor: AuditActor,
) {
    const catalog = catalog_key(value);
    const input = parseOrThrow(
        z.object({
            name: z
                .string()
                .trim()
                .transform((name) => name.replace(/\s+/g, " "))
                .pipe(z.string().min(1).max(catalogs[catalog])),
            description: z.string().trim().max(500).default(""),
        }),
        body,
    );
    try {
        return await prisma.$transaction(async (tx) => {
            const row = await tx.referenceOption.create({
                data: {
                    ...input,
                    catalog,
                    normalized:
                        catalog === "inventory_units"
                            ? inventoryUnitKey(input.name)
                            : input.name.toLowerCase(),
                },
                select: selection,
            });
            await recordAuditEvent(
                actor,
                {
                    record_type: "ReferenceOption",
                    record_id: row.id,
                    action: "CREATE",
                    summary: `Added ${row.name} to ${catalog}`,
                    updated_values: { catalog, ...row },
                },
                tx,
            );
            return row;
        });
    } catch (error) {
        if (isPrismaError(error) && error.code === "P2002")
            throw new HttpError(409, "This reference value already exists");
        throw error;
    }
}

// Resolve new/changed inventory choices to an approved catalog label.
export async function resolveInventoryReference(
    tx: Pick<typeof prisma, "referenceOption">,
    catalog: "inventory_units" | "inventory_categories",
    value: string,
): Promise<string> {
    const normalized =
        catalog === "inventory_units"
            ? inventoryUnitKey(value)
            : value.trim().replace(/\s+/g, " ").toLowerCase();
    const row = await tx.referenceOption.findUnique({
        where: { catalog_normalized: { catalog, normalized } },
        select: { name: true, is_active: true },
    });
    if (!row || !row.is_active)
        throw new HttpError(
            400,
            "Choose an enabled, approved value from Settings",
            {
                field:
                    catalog === "inventory_units"
                        ? "unit_of_measure"
                        : "category",
            },
        );
    return row.name;
}

// Preserve the existing free-text contract, but a disabled managed value must not be reused.
export async function assertReferenceOptionEnabled(
    catalog: "departments" | "aircraft_document_types" | "ad_categories",
    value: string,
    db: Pick<typeof prisma, "referenceOption"> = prisma,
) {
    const normalized = value.trim().replace(/\s+/g, " ").toLowerCase();
    const row = await db.referenceOption.findUnique({
        where: { catalog_normalized: { catalog, normalized } },
        select: { is_active: true },
    });
    if (row && !row.is_active)
        throw new HttpError(
            409,
            "This reference value is disabled. Choose an enabled value.",
        );
}
