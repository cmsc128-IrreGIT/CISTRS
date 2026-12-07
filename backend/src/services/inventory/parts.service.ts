import { z } from "zod";
import { resolveInventoryReference } from "../reference_options.service.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { HttpError } from "../../lib/httpError.js";
import {
    assertImageFile,
    deleteImage,
    discardUploadedImage,
    getImageUrl,
    imageFilenameFromUrl,
} from "../../lib/imageUpload.js";
import { prisma } from "../../lib/prisma.js";
import { recordAuditEvent, type AuditActor } from "../audit.service.js";
import {
    dateField,
    dateData,
    fromDbDate,
    textField,
    uuidField,
} from "../../lib/validate.js";
import { lockPart, locationAvailability, partAvailability } from "./shared.js";
import {
    assertOptimisticLock,
    transactionWithRetry,
} from "../../lib/dbErrors.js";
import { createQuery, buildListQuerySchema } from "../../lib/query.js";

// =============================================================================
// Inventory parts service
//   Shared      : field rules, query shape, response mapper
//   BE-02       : create an inventory record (part, with optional initial stock)
//   BE-03       : retrieve inventory records (list + single)
//   BE-04       : update an inventory record
// =============================================================================

// -----------------------------------------------------------------------------
// SHARED

// Field rules shared by the create and update schemas.
const partFields = z.object({
    part_number: z
        .string()
        .trim()
        .min(1, "Part number is required")
        .max(50, "Part number must be at most 50 characters"),
    part_name: z
        .string()
        .trim()
        .min(1, "Part name is required")
        .max(150, "Part name must be at most 150 characters"),
    unit_of_measure: z
        .string()
        .trim()
        .min(1, "Unit of measure is required")
        .max(20, "Unit of measure must be at most 20 characters"),
    min_stock_level: z
        .number("Minimum stock level must be a number")
        .int("Minimum stock level must be a whole number")
        .min(0, "Minimum stock level cannot be negative"),
    description: z
        .string()
        .trim()
        .max(500, "Description must be at most 500 characters")
        .optional(),
    category: textField("Category", 100).nullable().optional(),
    expiry_date: dateField("Expiry date").nullable().optional(),
    serial_number: textField("Serial number", 100).nullable().optional(),
});

const uuidListField = (label: string) =>
    z
        .array(uuidField(label))
        .refine(
            (values) =>
                new Set(values.map((value) => value.toLowerCase())).size ===
                values.length,
            `${label} cannot contain duplicates`,
        );

async function assertPartReferencesExist(
    tx: Prisma.TransactionClient,
    input: {
        supplier_UUIDs?: string[];
        manufacturer_UUIDs?: string[];
    },
) {
    if (input.supplier_UUIDs) {
        const suppliers = await tx.supplier.findMany({
            where: {
                organization_UUID: { in: input.supplier_UUIDs },
                is_active: true,
            },
            select: { organization_UUID: true },
        });
        if (suppliers.length !== input.supplier_UUIDs.length) {
            throw new HttpError(
                404,
                "One or more suppliers are unavailable or disabled",
                {
                    field: "supplier_UUIDs",
                },
            );
        }
    }

    if (input.manufacturer_UUIDs) {
        const manufacturers = await tx.manufacturer.findMany({
            where: {
                organization_UUID: { in: input.manufacturer_UUIDs },
                is_active: true,
            },
            select: { organization_UUID: true },
        });
        if (manufacturers.length !== input.manufacturer_UUIDs.length) {
            throw new HttpError(
                404,
                "One or more manufacturers are unavailable or disabled",
                { field: "manufacturer_UUIDs" },
            );
        }
    }
}

function sameIds(current: string[], next: string[]) {
    const normalized = new Set(current.map((value) => value.toLowerCase()));
    return (
        normalized.size === next.length &&
        next.every((value) => normalized.has(value.toLowerCase()))
    );
}

function formatAuditValue(value: unknown) {
    if (value === null) return "none";
    if (Array.isArray(value)) return value.length ? value.join(", ") : "none";
    if (typeof value === "object") return JSON.stringify(value) ?? "none";
    if (typeof value === "string" && value.length === 0) return "empty";
    return String(value);
}

// What to load with a part. Used by both list and detail.
const partInclude = {
    inventory_status: { include: { location: true } },
    suppliers: { include: { supplier: { include: { organization: true } } } },
    manufacturers: {
        include: { manufacturer: { include: { organization: true } } },
    },
} satisfies Prisma.PartInclude;

type PartWithRelations = Prisma.PartGetPayload<{ include: typeof partInclude }>;

// One mapper for list, detail, create and update, so every endpoint returns the same shape for a part.
function toPartResponse(part: PartWithRelations) {
    const total_quantity = part.inventory_status.reduce(
        (sum, row) => sum + row.current_quantity,
        0,
    );
    return {
        part_UUID: part.part_UUID,
        part_number: part.part_number,
        part_name: part.part_name,
        photo_url: part.photo_path
            ? getImageUrl("parts", part.photo_path)
            : null,
        unit_of_measure: part.unit_of_measure,
        min_stock_level: part.min_stock_level,
        description: part.description,
        category: part.category,
        expiry_date: fromDbDate(part.expiry_date),
        serial_number: part.serial_number,
        decommissioned_at: part.decommissioned_at,
        decommission_reason: part.decommission_reason,
        total_quantity,
        is_low_stock: total_quantity < part.min_stock_level,
        availability: partAvailability(total_quantity, part.min_stock_level),
        locations: part.inventory_status.map((row) => ({
            status_UUID: row.status_UUID,
            location_UUID: row.location_UUID,
            location_name: row.location.location_name,
            storage_area: row.location.storage_area,
            current_quantity: row.current_quantity,
            availability: locationAvailability(row.current_quantity),
        })),
        suppliers: part.suppliers.map(
            (link) => link.supplier.organization.organization_name,
        ),
        supplier_UUIDs: part.suppliers.map((link) => link.supplier_UUID),
        manufacturers: part.manufacturers.map(
            (link) => link.manufacturer.organization.organization_name,
        ),
        manufacturer_UUIDs: part.manufacturers.map(
            (link) => link.manufacturer_UUID,
        ),
    };
}

// -----------------------------------------------------------------------------
// BE-02: CREATE
//   POST /api/inventory/parts

export const createPartSchema = partFields
    .extend({
        min_stock_level: partFields.shape.min_stock_level.default(0),
        supplier_UUIDs: uuidListField("Supplier UUIDs").optional(),
        manufacturer_UUIDs: uuidListField("Manufacturer UUIDs").optional(),
        // Optional starting stock: creates the stock row and a RECEIPT entry.
        initial_stock: z
            .object({
                location_UUID: z
                    .string()
                    .uuid("location_UUID must be a valid UUID"),
                quantity: z
                    .number("Quantity must be a number")
                    .int("Quantity must be a whole number")
                    .min(1, "Quantity must be at least 1"),
            })
            .strict()
            .optional(),
    })
    .strict();
export type CreatePartInput = z.infer<typeof createPartSchema>;

export async function createPart(
    input: CreatePartInput,
    actor: AuditActor,
    photo?: Express.Multer.File,
) {
    try {
        if (photo) assertImageFile(photo);
        // Friendly 409 instead of relying only on the DB unique constraint.
        const existing = await prisma.part.findUnique({
            where: { part_number: input.part_number },
            select: { part_UUID: true },
        });
        if (existing) throw new HttpError(409, "Part number already exists");

        // All-or-nothing: no half-created records. With deadlock retry (BE-38).
        const created = await transactionWithRetry(async (tx) => {
            await assertPartReferencesExist(tx, input);
            const unit = await resolveInventoryReference(
                tx,
                "inventory_units",
                input.unit_of_measure,
            );
            const category = input.category
                ? await resolveInventoryReference(
                      tx,
                      "inventory_categories",
                      input.category,
                  )
                : input.category;
            if (input.initial_stock) {
                const location = await tx.inventoryLocation.findUnique({
                    where: {
                        location_UUID: input.initial_stock.location_UUID,
                    },
                    select: { location_UUID: true, is_active: true },
                });
                if (!location) throw new HttpError(404, "Location not found");
                if (!location.is_active)
                    throw new HttpError(409, "Location is disabled");
            }

            const part = await tx.part.create({
                data: {
                    part_number: input.part_number,
                    part_name: input.part_name,
                    unit_of_measure: unit,
                    min_stock_level: input.min_stock_level,
                    description: input.description,
                    category,
                    expiry_date: dateData(input.expiry_date),
                    serial_number: input.serial_number,
                    photo_path: photo?.filename ?? null,
                },
            });

            if (input.supplier_UUIDs?.length) {
                await tx.partSupplier.createMany({
                    data: input.supplier_UUIDs.map((supplier_UUID) => ({
                        part_UUID: part.part_UUID,
                        supplier_UUID,
                    })),
                });
            }
            if (input.manufacturer_UUIDs?.length) {
                await tx.partManufacturer.createMany({
                    data: input.manufacturer_UUIDs.map((manufacturer_UUID) => ({
                        part_UUID: part.part_UUID,
                        manufacturer_UUID,
                    })),
                });
            }

            if (input.initial_stock) {
                const { location_UUID, quantity } = input.initial_stock;

                const status = await tx.inventoryStatus.create({
                    data: {
                        part_UUID: part.part_UUID,
                        location_UUID,
                        current_quantity: quantity,
                    },
                });

                await tx.inventoryTransaction.create({
                    data: {
                        status_UUID: status.status_UUID,
                        transaction_type: "RECEIPT",
                        quantity_change: quantity,
                        updated_by: actor.emp_UUID,
                        previous_values: { current_quantity: 0 },
                        updated_values: { current_quantity: quantity },
                        remarks: "Initial stock on record creation",
                    },
                });
            }

            await recordAuditEvent(
                actor,
                {
                    record_type: "Part",
                    record_id: part.part_UUID,
                    action: "CREATE",
                    summary: `Created inventory part ${part.part_number} (${part.part_name})`,
                    updated_values: {
                        part_number: part.part_number,
                        part_name: part.part_name,
                        unit_of_measure: part.unit_of_measure,
                        min_stock_level: part.min_stock_level,
                        description: part.description,
                        category: part.category,
                        expiry_date: input.expiry_date ?? null,
                        serial_number: part.serial_number,
                        supplier_UUIDs: input.supplier_UUIDs ?? [],
                        manufacturer_UUIDs: input.manufacturer_UUIDs ?? [],
                        photo_url: part.photo_path
                            ? getImageUrl("parts", part.photo_path)
                            : null,
                    },
                },
                tx,
            );

            return part;
        });

        // Same response shape as GET, including initial stock if any.
        return getPart(created.part_UUID);
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }
}

export async function savePartPhoto(
    part_UUID: string,
    photo: Express.Multer.File | undefined,
    actor: AuditActor,
) {
    try {
        const uploadedPhoto = photo;
        assertImageFile(uploadedPhoto);
        const { existing, updated } = await transactionWithRetry(async (tx) => {
            await lockPart(tx, part_UUID);
            const existing = await tx.part.findUnique({
                where: { part_UUID },
                select: {
                    photo_path: true,
                    part_number: true,
                    updated_at: true,
                },
            });
            if (!existing) throw new HttpError(404, "Part not found");

            // Optimistic locking for photo update
            const result = await tx.part.updateMany({
                where: { part_UUID, updated_at: existing.updated_at },
                data: { photo_path: uploadedPhoto.filename },
            });
            assertOptimisticLock(result, "Part");

            const updated = await tx.part.findUnique({
                where: { part_UUID },
                include: partInclude,
            });
            if (!updated) throw new HttpError(404, "Part not found");

            await recordAuditEvent(
                actor,
                {
                    record_type: "Part",
                    record_id: part_UUID,
                    action: "UPDATE",
                    summary: `Updated photo for inventory part ${existing.part_number}`,
                    previous_values: {
                        photo_url: existing.photo_path
                            ? getImageUrl("parts", existing.photo_path)
                            : null,
                    },
                    updated_values: {
                        photo_url: getImageUrl("parts", uploadedPhoto.filename),
                    },
                },
                tx,
            );
            return { existing, updated };
        });
        const previous = imageFilenameFromUrl("parts", existing.photo_path);
        if (previous) deleteImage("parts", previous);
        return toPartResponse(updated);
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }
}

export async function deletePartPhoto(part_UUID: string, actor: AuditActor) {
    const existing = await transactionWithRetry(async (tx) => {
        await lockPart(tx, part_UUID);
        const existing = await tx.part.findUnique({
            where: { part_UUID },
            select: { photo_path: true, part_number: true, updated_at: true },
        });
        if (!existing) throw new HttpError(404, "Part not found");
        if (!existing.photo_path)
            throw new HttpError(404, "No photo for this part");

        // Optimistic locking for photo deletion
        const result = await tx.part.updateMany({
            where: { part_UUID, updated_at: existing.updated_at },
            data: { photo_path: null },
        });
        assertOptimisticLock(result, "Part");

        await recordAuditEvent(
            actor,
            {
                record_type: "Part",
                record_id: part_UUID,
                action: "UPDATE",
                summary: `Removed photo for inventory part ${existing.part_number}`,
                previous_values: {
                    photo_url: getImageUrl("parts", existing.photo_path),
                },
                updated_values: { photo_url: null },
            },
            tx,
        );
        return existing;
    });
    const filename = imageFilenameFromUrl("parts", existing.photo_path);
    if (filename) deleteImage("parts", filename);
    return { deleted: true };
}

// -----------------------------------------------------------------------------
// BE-03: RETRIEVE
//   GET /api/inventory/parts            (multiple, optional ?search=, ?limit=, ?offset=, ?sort_by=, ?sort_order=)
//   GET /api/inventory/parts/:part_UUID (single)

export const listPartsQuerySchema = buildListQuerySchema({
    allowedSortFields: ["part_number", "part_name", "created_at", "updated_at"],
    defaultSortField: "part_number",
    searchFields: ["part_number", "part_name"],
});

// Multiple records. Optional case-insensitive partial match on number or name.
// Now supports paging, sorting, and search via the unified query layer (BE-40).
export async function listParts(search?: string) {
    // Backward-compatible: if only search is provided, use simple path
    if (search !== undefined && arguments.length === 1) {
        const parts = await prisma.part.findMany({
            where: search
                ? {
                      OR: [
                          {
                              part_number: {
                                  contains: search,
                                  mode: "insensitive",
                              },
                          },
                          {
                              part_name: {
                                  contains: search,
                                  mode: "insensitive",
                              },
                          },
                      ],
                  }
                : undefined,
            orderBy: { part_number: "asc" },
            include: partInclude,
        });
        return parts.map(toPartResponse);
    }

    // New path with full query builder (used when called with query object)
    // This is a placeholder - the route should call listPartsWithQuery instead
    const parts = await prisma.part.findMany({
        orderBy: { part_number: "asc" },
        include: partInclude,
    });
    return parts.map(toPartResponse);
}

// New function using the unified query layer (BE-40)
export async function listPartsWithQuery(
    query: z.infer<typeof listPartsQuerySchema>,
) {
    type PartWithRelations = Prisma.PartGetPayload<{
        include: typeof partInclude;
    }>;

    const result = await createQuery<PartWithRelations>({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        model: prisma.part as any,
        include: partInclude,
        search: {
            fields: ["part_number", "part_name"],
            requireAllTokens: true,
        },
        sort: {
            allowedFields: [
                "part_number",
                "part_name",
                "created_at",
                "updated_at",
            ],
            defaultField: "part_number",
        },
    })
        .search(typeof query.search === "string" ? query.search : "")
        .sort(
            typeof query.sort_by === "string" ? query.sort_by : undefined,
            (typeof query.sort_order === "string"
                ? query.sort_order
                : "asc") as "asc" | "desc",
        )
        .page(
            typeof query.limit === "number" ? query.limit : 50,
            typeof query.offset === "number" ? query.offset : 0,
        )
        .execute();

    return {
        total: result.total,
        records: result.records.map(toPartResponse),
    };
}

// Single record. A nonexistent ID gives a 404, not a crash.
export async function getPart(part_UUID: string) {
    const part = await prisma.part.findUnique({
        where: { part_UUID },
        include: partInclude,
    });
    if (!part) throw new HttpError(404, "Part not found");
    return toPartResponse(part);
}

// -----------------------------------------------------------------------------
// BE-04: UPDATE
//   PATCH /api/inventory/parts/:part_UUID

// Every field optional, unknown fields rejected, and nullable details can be cleared.
// No defaults here, so fields that are not sent are never overwritten.
export const updatePartSchema = partFields
    .extend({
        description: partFields.shape.description.nullable(),
        supplier_UUIDs: uuidListField("Supplier UUIDs"),
        manufacturer_UUIDs: uuidListField("Manufacturer UUIDs"),
    })
    .partial()
    .strict()
    .refine(
        (data) => Object.keys(data).length > 0,
        "Provide at least one field to update",
    );
export type UpdatePartInput = z.infer<typeof updatePartSchema>;

export async function updatePart(
    part_UUID: string,
    requested: UpdatePartInput,
    actor: AuditActor,
    photo?: Express.Multer.File,
) {
    let previous_photo_filename: string | null = null;
    const changed_fields: (keyof UpdatePartInput)[] = [];
    const uploadedPhoto = photo;

    try {
        if (uploadedPhoto) assertImageFile(uploadedPhoto);

        // Use transactionWithRetry for deadlock resilience (BE-38)
        await transactionWithRetry(async (tx) => {
            await lockPart(tx, part_UUID);
            const existing = await tx.part.findUnique({
                where: { part_UUID },
                select: {
                    part_number: true,
                    part_name: true,
                    unit_of_measure: true,
                    min_stock_level: true,
                    description: true,
                    category: true,
                    expiry_date: true,
                    serial_number: true,
                    updated_at: true, // For optimistic locking
                    suppliers: { select: { supplier_UUID: true } },
                    manufacturers: { select: { manufacturer_UUID: true } },
                    photo_path: true,
                },
            });
            if (!existing) throw new HttpError(404, "Part not found");

            // Do not reinterpret existing historical values on unrelated edits.
            const input = { ...requested };
            if (
                input.unit_of_measure !== undefined &&
                input.unit_of_measure !== existing.unit_of_measure
            )
                input.unit_of_measure = await resolveInventoryReference(
                    tx,
                    "inventory_units",
                    input.unit_of_measure,
                );
            if (input.category && input.category !== existing.category)
                input.category = await resolveInventoryReference(
                    tx,
                    "inventory_categories",
                    input.category,
                );

            const changes: Prisma.PartUpdateInput = {};
            if (
                input.part_number !== undefined &&
                input.part_number !== existing.part_number
            ) {
                changes.part_number = input.part_number;
                changed_fields.push("part_number");
            }
            if (
                input.part_name !== undefined &&
                input.part_name !== existing.part_name
            ) {
                changes.part_name = input.part_name;
                changed_fields.push("part_name");
            }
            if (
                input.unit_of_measure !== undefined &&
                input.unit_of_measure !== existing.unit_of_measure
            ) {
                changes.unit_of_measure = input.unit_of_measure;
                changed_fields.push("unit_of_measure");
            }
            if (
                input.min_stock_level !== undefined &&
                input.min_stock_level !== existing.min_stock_level
            ) {
                changes.min_stock_level = input.min_stock_level;
                changed_fields.push("min_stock_level");
            }
            if (
                input.description !== undefined &&
                input.description !== existing.description
            ) {
                changes.description = input.description;
                changed_fields.push("description");
            }
            if (
                input.category !== undefined &&
                input.category !== existing.category
            ) {
                changes.category = input.category;
                changed_fields.push("category");
            }
            if (
                input.expiry_date !== undefined &&
                input.expiry_date !== fromDbDate(existing.expiry_date)
            ) {
                changes.expiry_date = dateData(input.expiry_date);
                changed_fields.push("expiry_date");
            }
            if (
                input.serial_number !== undefined &&
                input.serial_number !== existing.serial_number
            ) {
                changes.serial_number = input.serial_number;
                changed_fields.push("serial_number");
            }
            const currentSupplierUUIDs = existing.suppliers.map(
                (link) => link.supplier_UUID,
            );
            const currentManufacturerUUIDs = existing.manufacturers.map(
                (link) => link.manufacturer_UUID,
            );
            const replaceSuppliers =
                input.supplier_UUIDs !== undefined &&
                !sameIds(currentSupplierUUIDs, input.supplier_UUIDs);
            if (replaceSuppliers) changed_fields.push("supplier_UUIDs");
            const replaceManufacturers =
                input.manufacturer_UUIDs !== undefined &&
                !sameIds(currentManufacturerUUIDs, input.manufacturer_UUIDs);
            if (replaceManufacturers) changed_fields.push("manufacturer_UUIDs");

            if (changed_fields.includes("part_number") && input.part_number) {
                const taken = await tx.part.findUnique({
                    where: { part_number: input.part_number },
                    select: { part_UUID: true },
                });
                if (taken)
                    throw new HttpError(409, "Part number already exists");
            }

            if (changed_fields.length === 0 && !uploadedPhoto) return;

            const addedIds = (current: string[], next: string[]) =>
                next.filter(
                    (id) =>
                        !current.some(
                            (value) => value.toLowerCase() === id.toLowerCase(),
                        ),
                );
            const addedSuppliers = replaceSuppliers
                ? addedIds(currentSupplierUUIDs, input.supplier_UUIDs ?? [])
                : [];
            const addedManufacturers = replaceManufacturers
                ? addedIds(
                      currentManufacturerUUIDs,
                      input.manufacturer_UUIDs ?? [],
                  )
                : [];
            await assertPartReferencesExist(tx, {
                supplier_UUIDs: addedSuppliers,
                manufacturer_UUIDs: addedManufacturers,
            });

            if (uploadedPhoto) changes.photo_path = uploadedPhoto.filename;

            // Optimistic locking via updated_at (BE-38)
            if (Object.keys(changes).length > 0) {
                const result = await tx.part.updateMany({
                    where: {
                        part_UUID,
                        updated_at: existing.updated_at,
                    },
                    data: changes,
                });
                assertOptimisticLock(result, "Part");
            }

            if (replaceSuppliers) {
                await tx.partSupplier.deleteMany({
                    where: {
                        part_UUID,
                        supplier_UUID: {
                            in: addedIds(
                                input.supplier_UUIDs ?? [],
                                currentSupplierUUIDs,
                            ),
                        },
                    },
                });
                if (addedSuppliers.length) {
                    await tx.partSupplier.createMany({
                        data: addedSuppliers.map((supplier_UUID) => ({
                            part_UUID,
                            supplier_UUID,
                        })),
                    });
                }
            }
            if (replaceManufacturers) {
                await tx.partManufacturer.deleteMany({
                    where: {
                        part_UUID,
                        manufacturer_UUID: {
                            in: addedIds(
                                input.manufacturer_UUIDs ?? [],
                                currentManufacturerUUIDs,
                            ),
                        },
                    },
                });
                if (addedManufacturers.length) {
                    await tx.partManufacturer.createMany({
                        data: addedManufacturers.map((manufacturer_UUID) => ({
                            part_UUID,
                            manufacturer_UUID,
                        })),
                    });
                }
            }

            const previous_values = {
                part_number: existing.part_number,
                part_name: existing.part_name,
                unit_of_measure: existing.unit_of_measure,
                min_stock_level: existing.min_stock_level,
                description: existing.description,
                category: existing.category,
                expiry_date: fromDbDate(existing.expiry_date),
                serial_number: existing.serial_number,
                supplier_UUIDs: currentSupplierUUIDs,
                manufacturer_UUIDs: currentManufacturerUUIDs,
                photo_url: existing.photo_path
                    ? getImageUrl("parts", existing.photo_path)
                    : null,
            };
            const updated_values = {
                part_number: input.part_number ?? existing.part_number,
                part_name: input.part_name ?? existing.part_name,
                unit_of_measure:
                    input.unit_of_measure ?? existing.unit_of_measure,
                min_stock_level:
                    input.min_stock_level ?? existing.min_stock_level,
                description:
                    input.description !== undefined
                        ? input.description
                        : existing.description,
                category:
                    input.category !== undefined
                        ? input.category
                        : existing.category,
                expiry_date:
                    input.expiry_date !== undefined
                        ? input.expiry_date
                        : fromDbDate(existing.expiry_date),
                serial_number:
                    input.serial_number !== undefined
                        ? input.serial_number
                        : existing.serial_number,
                supplier_UUIDs: replaceSuppliers
                    ? (input.supplier_UUIDs ?? [])
                    : currentSupplierUUIDs,
                manufacturer_UUIDs: replaceManufacturers
                    ? (input.manufacturer_UUIDs ?? [])
                    : currentManufacturerUUIDs,
                photo_url: uploadedPhoto
                    ? getImageUrl("parts", uploadedPhoto.filename)
                    : previous_values.photo_url,
            };
            const changeDetails = changed_fields.map(
                (field) =>
                    `${field}: ${formatAuditValue(previous_values[field])} -> ${formatAuditValue(updated_values[field])}`,
            );
            if (uploadedPhoto) changeDetails.push("photo updated");
            await recordAuditEvent(
                actor,
                {
                    record_type: "Part",
                    record_id: part_UUID,
                    action: "UPDATE",
                    summary: `Updated inventory part ${updated_values.part_number}: ${changeDetails.join("; ")}`,
                    previous_values,
                    updated_values,
                },
                tx,
            );
            if (uploadedPhoto) {
                previous_photo_filename = imageFilenameFromUrl(
                    "parts",
                    existing.photo_path,
                );
            }
        });
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }

    if (previous_photo_filename) deleteImage("parts", previous_photo_filename);

    return {
        part: await getPart(part_UUID),
        changed_fields,
    };
}

export const decommissionPartSchema = z
    .object({
        reason: z
            .string()
            .trim()
            .min(1, "A decommission reason is required")
            .max(500, "Reason must be at most 500 characters"),
    })
    .strict();
export type DecommissionPartInput = z.infer<typeof decommissionPartSchema>;

export async function decommissionPart(
    part_UUID: string,
    actor: AuditActor,
    reason: string,
) {
    return transactionWithRetry(async (tx) => {
        const part = await lockPart(tx, part_UUID);
        if (part.decommissioned_at) {
            throw new HttpError(409, "Part is already decommissioned");
        }

        const now = new Date();
        const result = await tx.part.updateMany({
            where: { part_UUID, decommissioned_at: null },
            data: {
                decommissioned_at: now,
                decommissioned_by: actor.emp_UUID,
                decommission_reason: reason,
            },
        });
        if (result.count !== 1) {
            throw new HttpError(409, "Part lifecycle changed. Please retry.");
        }

        await recordAuditEvent(
            actor,
            {
                record_type: "Part",
                record_id: part_UUID,
                action: "DEACTIVATE",
                summary: `Decommissioned inventory part ${part.part_number}: ${reason}`,
                previous_values: {
                    decommissioned_at: null,
                    decommissioned_by: null,
                    decommission_reason: null,
                },
                updated_values: {
                    decommissioned_at: now.toISOString(),
                    decommissioned_by: actor.emp_UUID,
                    decommission_reason: reason,
                },
            },
            tx,
        );

        const updated = await tx.part.findUnique({
            where: { part_UUID },
            include: partInclude,
        });
        if (!updated) throw new HttpError(404, "Part not found");
        return toPartResponse(updated);
    });
}

export async function reactivatePart(part_UUID: string, actor: AuditActor) {
    return transactionWithRetry(async (tx) => {
        const part = await lockPart(tx, part_UUID);
        if (!part.decommissioned_at) {
            throw new HttpError(409, "Part is already active");
        }

        const result = await tx.part.updateMany({
            where: { part_UUID, decommissioned_at: { not: null } },
            data: {
                decommissioned_at: null,
                decommissioned_by: null,
                decommission_reason: null,
            },
        });
        if (result.count !== 1) {
            throw new HttpError(409, "Part lifecycle changed. Please retry.");
        }

        await recordAuditEvent(
            actor,
            {
                record_type: "Part",
                record_id: part_UUID,
                action: "REACTIVATE",
                summary: `Reactivated inventory part ${part.part_number}`,
                previous_values: {
                    decommissioned_at:
                        part.decommissioned_at?.toISOString() ?? null,
                    decommissioned_by: part.decommissioned_by,
                    decommission_reason: part.decommission_reason,
                },
                updated_values: {
                    decommissioned_at: null,
                    decommissioned_by: null,
                    decommission_reason: null,
                },
            },
            tx,
        );

        const updated = await tx.part.findUnique({
            where: { part_UUID },
            include: partInclude,
        });
        if (!updated) throw new HttpError(404, "Part not found");
        return toPartResponse(updated);
    });
}
