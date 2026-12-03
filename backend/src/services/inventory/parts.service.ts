import { z } from "zod";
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
import { lockPart, locationAvailability, partAvailability } from "./shared.js";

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
});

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
        manufacturers: part.manufacturers.map(
            (link) => link.manufacturer.organization.organization_name,
        ),
    };
}

// -----------------------------------------------------------------------------
// BE-02: CREATE
//   POST /api/inventory/parts

export const createPartSchema = partFields.extend({
    min_stock_level: partFields.shape.min_stock_level.default(0),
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
        .optional(),
});
export type CreatePartInput = z.infer<typeof createPartSchema>;

export async function createPart(
    input: CreatePartInput,
    emp_UUID: string,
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

        if (input.initial_stock) {
            const location = await prisma.inventoryLocation.findUnique({
                where: { location_UUID: input.initial_stock.location_UUID },
                select: { location_UUID: true },
            });
            if (!location) throw new HttpError(404, "Location not found");
        }

        // All-or-nothing: no half-created records.
        const created = await prisma.$transaction(async (tx) => {
            const part = await tx.part.create({
                data: {
                    part_number: input.part_number,
                    part_name: input.part_name,
                    unit_of_measure: input.unit_of_measure,
                    min_stock_level: input.min_stock_level,
                    description: input.description,
                    photo_path: photo?.filename ?? null,
                },
            });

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
                        updated_by: emp_UUID,
                        remarks: "Initial stock on record creation",
                    },
                });
            }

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
) {
    try {
        assertImageFile(photo);
        const existing = await prisma.part.findUnique({
            where: { part_UUID },
            select: { photo_path: true },
        });
        if (!existing) throw new HttpError(404, "Part not found");

        const updated = await prisma.part.update({
            where: { part_UUID },
            data: { photo_path: photo.filename },
            include: partInclude,
        });
        const previous = imageFilenameFromUrl("parts", existing.photo_path);
        if (previous) deleteImage("parts", previous);
        return toPartResponse(updated);
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }
}

export async function deletePartPhoto(part_UUID: string) {
    const existing = await prisma.part.findUnique({
        where: { part_UUID },
        select: { photo_path: true },
    });
    if (!existing) throw new HttpError(404, "Part not found");
    if (!existing.photo_path) throw new HttpError(404, "No photo for this part");

    await prisma.part.update({
        where: { part_UUID },
        data: { photo_path: null },
    });
    const filename = imageFilenameFromUrl("parts", existing.photo_path);
    if (filename) deleteImage("parts", filename);
    return { deleted: true };
}

// -----------------------------------------------------------------------------
// BE-03: RETRIEVE
//   GET /api/inventory/parts            (multiple, optional ?search=)
//   GET /api/inventory/parts/:part_UUID (single)

export const listPartsQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
});

// Multiple records. Optional case-insensitive partial match on number or name.
export async function listParts(search?: string) {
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
                      { part_name: { contains: search, mode: "insensitive" } },
                  ],
              }
            : undefined,
        orderBy: { part_number: "asc" },
        include: partInclude,
    });
    return parts.map(toPartResponse);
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

// Every field optional, unknown fields rejected, null clears the description.
// No defaults here, so fields that are not sent are never overwritten.
export const updatePartSchema = partFields
    .extend({ description: partFields.shape.description.nullable() })
    .partial()
    .strict()
    .refine(
        (data) => Object.keys(data).length > 0,
        "Provide at least one field to update",
    );
export type UpdatePartInput = z.infer<typeof updatePartSchema>;

export async function updatePart(
    part_UUID: string,
    input: UpdatePartInput,
    photo?: Express.Multer.File,
) {
    let previous_photo_filename: string | null = null;
    const changed_fields: (keyof UpdatePartInput)[] = [];
    try {
        if (photo) assertImageFile(photo);
        const existing = await prisma.part.findUnique({
            where: { part_UUID },
            select: {
                part_number: true,
                part_name: true,
                unit_of_measure: true,
                min_stock_level: true,
                description: true,
                photo_path: true,
            },
        });
        if (!existing) throw new HttpError(404, "Part not found");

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

        if (changed_fields.includes("part_number") && input.part_number) {
            const taken = await prisma.part.findUnique({
                where: { part_number: input.part_number },
                select: { part_UUID: true },
            });
            if (taken) throw new HttpError(409, "Part number already exists");
        }

        if (changed_fields.length > 0 || photo) {
            if (photo) changes.photo_path = photo.filename;
            await prisma.part.update({ where: { part_UUID }, data: changes });
        }
        if (photo) {
            previous_photo_filename = imageFilenameFromUrl(
                "parts",
                existing.photo_path,
            );
        }
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }

    if (previous_photo_filename)
        deleteImage("parts", previous_photo_filename);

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
    return prisma.$transaction(async (tx) => {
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
    return prisma.$transaction(async (tx) => {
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
