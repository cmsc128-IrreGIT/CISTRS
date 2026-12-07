import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { HttpError } from "../../lib/httpError.js";
import { getPart } from "./parts.service.js";
import {
    assertLocationExists,
    assertPartExists,
    lockPart,
    quantityField,
    remarksField,
} from "./shared.js";
import { transactionWithRetry } from "../../lib/dbErrors.js";

// -----------------------------------------------------------------------------
// BE-06: QUANTITY AND AVAILABILITY TRACKING
//   GET /api/inventory/parts/:part_UUID/stock
//   PUT /api/inventory/parts/:part_UUID/stock/:location_UUID
//
//   Quantity is stored per part + location (inventory_status.current_quantity).
//   Availability is derived from it, so updating quantity updates availability.
//   Manual quantity changes are ADJUSTMENTs; receipts are RECEIPTs. Both are
//   written with the quantity update so the ledger remains the source of truth.

export const setStockSchema = z
    .object({
        quantity: quantityField("Quantity").min(
            0,
            "Quantity cannot be negative",
        ),
        remarks: remarksField.optional(),
        reference: z
            .string()
            .trim()
            .max(120, "Reference must be at most 120 characters")
            .transform((value) => value || null)
            .nullable()
            .optional(),
    })
    .strict();
export type SetStockInput = z.infer<typeof setStockSchema>;

const receivedAtField = z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date received must use YYYY-MM-DD")
    .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);
        return (
            value.slice(0, 4) !== "0000" &&
            !Number.isNaN(date.valueOf()) &&
            date.toISOString().slice(0, 10) === value
        );
    }, "Date received must be a valid date")
    .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const receiveStockSchema = z
    .object({
        quantity: quantityField("Quantity").min(
            1,
            "Quantity must be at least 1",
        ),
        received_at: receivedAtField,
        supplier_UUID: z
            .string()
            .uuid("Supplier UUID must be a valid UUID")
            .nullable()
            .optional(),
        reference: z
            .string()
            .trim()
            .max(120, "Delivery reference must be at most 120 characters")
            .transform((value) => value || null)
            .nullable()
            .optional(),
        remarks: remarksField.optional(),
    })
    .strict();
export type ReceiveStockInput = z.infer<typeof receiveStockSchema>;

export type StockReceiptInput = {
    quantity: number;
    received_at: Date;
    updated_by: string;
    supplier_UUID?: string | null;
    reference?: string | null;
    remarks?: string | null;
};

// Quantity + availability for one part, in total and per location.
export async function getStock(part_UUID: string) {
    const part = await getPart(part_UUID);
    return {
        part_UUID: part.part_UUID,
        part_number: part.part_number,
        part_name: part.part_name,
        unit_of_measure: part.unit_of_measure,
        min_stock_level: part.min_stock_level,
        total_quantity: part.total_quantity,
        availability: part.availability,
        is_low_stock: part.is_low_stock,
        locations: part.locations,
    };
}

// Sets the quantity of a part at a location (creates the stock row if the part
// has never been stored there). Returns the part's updated stock view.
export async function setStock(
    part_UUID: string,
    location_UUID: string,
    input: SetStockInput,
    emp_UUID: string,
) {
    await assertPartExists(part_UUID);
    await assertLocationExists(location_UUID);

    const changed = await transactionWithRetry(async (tx) => {
        const part = await lockPart(tx, part_UUID);
        const row = await tx.inventoryStatus.findUnique({
            where: { part_UUID_location_UUID: { part_UUID, location_UUID } },
        });
        const before = row?.current_quantity ?? 0;
        const delta = input.quantity - before;
        if (part.decommissioned_at && delta > 0) {
            throw new HttpError(
                409,
                "Cannot increase stock for a decommissioned part",
            );
        }

        let status_UUID: string;
        if (!row) {
            const created = await tx.inventoryStatus.create({
                data: {
                    part_UUID,
                    location_UUID,
                    current_quantity: input.quantity,
                },
            });
            status_UUID = created.status_UUID;
        } else {
            status_UUID = row.status_UUID;
            if (delta !== 0) {
                // Only write if nobody changed the row since we read it.
                const result = await tx.inventoryStatus.updateMany({
                    where: { status_UUID, current_quantity: before },
                    data: { current_quantity: input.quantity },
                });
                if (result.count === 0) {
                    throw new HttpError(
                        409,
                        "Stock was changed by someone else. Please retry.",
                    );
                }
            }
        }

        if (delta !== 0) {
            await tx.inventoryTransaction.create({
                data: {
                    status_UUID,
                    transaction_type: "ADJUSTMENT",
                    quantity_change: delta,
                    updated_by: emp_UUID,
                    previous_values: { current_quantity: before },
                    updated_values: { current_quantity: input.quantity },
                    reference: input.reference ?? null,
                    remarks:
                        input.remarks ??
                        `Quantity set from ${before} to ${input.quantity}`,
                },
            });
        }
        return delta !== 0;
    });

    return { stock: await getStock(part_UUID), changed };
}

export async function receiveStock(
    part_UUID: string,
    location_UUID: string,
    input: ReceiveStockInput,
    emp_UUID: string,
) {
    await assertPartExists(part_UUID);
    await assertLocationExists(location_UUID);

    await transactionWithRetry((tx) =>
        recordStockReceiptInTransaction(tx, part_UUID, location_UUID, {
            ...input,
            updated_by: emp_UUID,
        }),
    );

    return getStock(part_UUID);
}

export async function recordStockReceiptInTransaction(
    tx: Prisma.TransactionClient,
    part_UUID: string,
    location_UUID: string,
    input: StockReceiptInput,
) {
    const part = await lockPart(tx, part_UUID);
    if (part.decommissioned_at) {
        throw new HttpError(
            409,
            "Cannot receive stock for a decommissioned part",
        );
    }

    const location = await tx.inventoryLocation.findUnique({
        where: { location_UUID },
        select: { location_UUID: true, is_active: true },
    });
    if (!location) throw new HttpError(404, "Location not found");
    if (!location.is_active) throw new HttpError(409, "Location is disabled");

    const supplier = input.supplier_UUID
        ? await tx.supplier.findUnique({
              where: { organization_UUID: input.supplier_UUID },
              select: {
                  is_active: true,
                  organization: { select: { organization_name: true } },
              },
          })
        : null;
    if (input.supplier_UUID && !supplier) {
        throw new HttpError(404, "Supplier not found");
    }
    if (supplier && !supplier.is_active)
        throw new HttpError(409, "Supplier is disabled");

    const row = await tx.inventoryStatus.findUnique({
        where: { part_UUID_location_UUID: { part_UUID, location_UUID } },
    });
    const before = row?.current_quantity ?? 0;
    const after = before + input.quantity;
    if (after > 2_147_483_647) {
        throw new HttpError(409, "Received quantity exceeds the maximum");
    }

    let status_UUID: string;
    if (row) {
        status_UUID = row.status_UUID;
        const result = await tx.inventoryStatus.updateMany({
            where: { status_UUID, current_quantity: before },
            data: { current_quantity: after },
        });
        if (result.count === 0) {
            throw new HttpError(
                409,
                "Stock was changed by someone else. Please retry.",
            );
        }
    } else {
        const created = await tx.inventoryStatus.create({
            data: {
                part_UUID,
                location_UUID,
                current_quantity: after,
            },
        });
        status_UUID = created.status_UUID;
    }

    await tx.inventoryTransaction.create({
        data: {
            status_UUID,
            transaction_type: "RECEIPT",
            quantity_change: input.quantity,
            updated_by: input.updated_by,
            received_at: input.received_at,
            supplier_UUID: input.supplier_UUID ?? null,
            supplier_name: supplier?.organization.organization_name ?? null,
            reference: input.reference ?? null,
            remarks: input.remarks ?? null,
            previous_values: { current_quantity: before },
            updated_values: { current_quantity: after },
        },
    });
}
