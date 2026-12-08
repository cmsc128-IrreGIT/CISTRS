import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { employeeFullName } from "../../lib/employeeName.js";
import { HttpError } from "../../lib/httpError.js";
import { prisma } from "../../lib/prisma.js";
import { getStock, recordStockReceiptInTransaction } from "./stock.service.js";
import { quantityField } from "./shared.js";
import { transactionWithRetry } from "../../lib/dbErrors.js";
import { restock_date_is_valid } from "./restock_date.js";

const requestDateField = z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Required-by date must use YYYY-MM-DD")
    .refine((value) => {
        const date = new Date(`${value}T00:00:00.000Z`);
        return (
            value.slice(0, 4) !== "0000" &&
            !Number.isNaN(date.valueOf()) &&
            date.toISOString().slice(0, 10) === value
        );
    }, "Required-by date must be a valid date")
    .refine(
        (value) => restock_date_is_valid(value),
        "Required-by date must be today or later",
    )
    .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const createRestockRequestSchema = z
    .object({
        part_UUID: z.string().uuid("part_UUID must be a valid UUID"),
        location_UUID: z.string().uuid("location_UUID must be a valid UUID"),
        quantity: quantityField("Quantity").min(
            1,
            "Quantity must be at least 1",
        ),
        needed_by: requestDateField,
        reason: z
            .string()
            .trim()
            .min(1, "A reason is required")
            .max(500, "Reason must be at most 500 characters"),
    })
    .strict();
export type CreateRestockRequestInput = z.infer<
    typeof createRestockRequestSchema
>;

const requestStatuses = ["PENDING", "APPROVED", "REJECTED"] as const;

export const restockRequestListSchema = z
    .object({
        status: z.enum(requestStatuses).optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
        offset: z.coerce.number().int().min(0).max(10000).default(0),
    })
    .strict();
export type RestockRequestListQuery = z.infer<typeof restockRequestListSchema>;

const reviewNote = z
    .string()
    .trim()
    .min(1, "A rejection reason is required")
    .max(500, "Review note must be at most 500 characters");

export const decideRestockRequestSchema = z.discriminatedUnion("status", [
    z
        .object({
            status: z.literal("APPROVED"),
            review_note: z.string().trim().max(500).optional(),
        })
        .strict(),
    z
        .object({
            status: z.literal("REJECTED"),
            review_note: reviewNote,
        })
        .strict(),
]);
export type DecideRestockRequestInput = z.infer<
    typeof decideRestockRequestSchema
>;

const restockRequestInclude = {
    part: {
        select: {
            part_UUID: true,
            part_number: true,
            part_name: true,
            unit_of_measure: true,
        },
    },
    location: {
        select: {
            location_UUID: true,
            location_name: true,
            storage_area: true,
        },
    },
    requester: {
        select: { f_name: true, m_name: true, l_name: true, suffix: true },
    },
    reviewer: {
        select: { f_name: true, m_name: true, l_name: true, suffix: true },
    },
} satisfies Prisma.InventoryRestockRequestInclude;

type RestockRequestWithRelations = Prisma.InventoryRestockRequestGetPayload<{
    include: typeof restockRequestInclude;
}>;

function serializeRestockRequest(request: RestockRequestWithRelations) {
    return {
        request_UUID: request.request_UUID,
        kind: "RESTOCK" as const,
        status: request.status,
        part: request.part,
        location: request.location,
        quantity: request.quantity,
        recorded_quantity: null,
        needed_by: request.needed_by.toISOString().slice(0, 10),
        reason: request.reason,
        reference: null,
        requester: employeeFullName(request.requester),
        reviewer: request.reviewer ? employeeFullName(request.reviewer) : null,
        review_note: request.review_note,
        created_at: request.created_at,
        reviewed_at: request.reviewed_at,
    };
}

export function canReviewRestockRequests(position: string) {
    return /\b(admin|administrator|accountable manager|president|ceo|inventory officer)\b/i.test(
        position,
    );
}

export async function createRestockRequest(
    input: CreateRestockRequestInput,
    requester_emp_UUID: string,
) {
    const [part, location] = await Promise.all([
        prisma.part.findUnique({
            where: { part_UUID: input.part_UUID },
            select: { part_UUID: true, decommissioned_at: true },
        }),
        prisma.inventoryLocation.findUnique({
            where: { location_UUID: input.location_UUID },
            select: { location_UUID: true, is_active: true },
        }),
    ]);
    if (!part) throw new HttpError(404, "Part not found");
    if (part.decommissioned_at) {
        throw new HttpError(
            409,
            "Cannot request stock for a decommissioned part",
        );
    }
    if (!location) throw new HttpError(404, "Location not found");
    if (!location.is_active) throw new HttpError(409, "Location is disabled");

    const request = await prisma.inventoryRestockRequest.create({
        data: {
            part_UUID: input.part_UUID,
            location_UUID: input.location_UUID,
            requester_emp_UUID,
            quantity: input.quantity,
            needed_by: input.needed_by,
            reason: input.reason,
        },
        include: restockRequestInclude,
    });
    return serializeRestockRequest(request);
}

export async function listRestockRequests(
    filters: RestockRequestListQuery,
    requester_emp_UUID: string,
    can_review: boolean,
) {
    const where: Prisma.InventoryRestockRequestWhereInput = {
        ...(filters.status ? { status: filters.status } : {}),
        ...(!can_review ? { requester_emp_UUID } : {}),
    };
    const [total, requests] = await Promise.all([
        prisma.inventoryRestockRequest.count({ where }),
        prisma.inventoryRestockRequest.findMany({
            where,
            orderBy: [{ created_at: "desc" }, { request_UUID: "desc" }],
            take: filters.limit,
            skip: filters.offset,
            include: restockRequestInclude,
        }),
    ]);
    return {
        total,
        records: requests.map(serializeRestockRequest),
    };
}

export async function getRestockRequest(
    request_UUID: string,
    requester_emp_UUID: string,
    can_review: boolean,
) {
    const request = await prisma.inventoryRestockRequest.findUnique({
        where: { request_UUID },
        include: restockRequestInclude,
    });
    if (
        !request ||
        (!can_review && request.requester_emp_UUID !== requester_emp_UUID)
    ) {
        throw new HttpError(404, "Restock request not found");
    }
    return serializeRestockRequest(request);
}

export async function decideRestockRequest(
    request_UUID: string,
    reviewer_emp_UUID: string,
    decision: DecideRestockRequestInput,
) {
    const existing = await prisma.inventoryRestockRequest.findUnique({
        where: { request_UUID },
        select: {
            request_UUID: true,
            part_UUID: true,
            location_UUID: true,
            quantity: true,
            reason: true,
            status: true,
        },
    });
    if (!existing) throw new HttpError(404, "Restock request not found");
    if (existing.status !== "PENDING") {
        throw new HttpError(409, "Restock request has already been processed");
    }

    const reviewed_at = new Date();
    const request = await transactionWithRetry(async (tx) => {
        const updated = await tx.inventoryRestockRequest.updateMany({
            where: { request_UUID, status: "PENDING" },
            data: {
                status: decision.status,
                reviewer_emp_UUID,
                review_note: decision.review_note ?? null,
                reviewed_at,
            },
        });
        if (updated.count !== 1) {
            throw new HttpError(
                409,
                "Restock request has already been processed",
            );
        }

        if (decision.status === "APPROVED") {
            await recordStockReceiptInTransaction(
                tx,
                existing.part_UUID,
                existing.location_UUID,
                {
                    quantity: existing.quantity,
                    received_at: new Date(
                        Date.UTC(
                            reviewed_at.getUTCFullYear(),
                            reviewed_at.getUTCMonth(),
                            reviewed_at.getUTCDate(),
                        ),
                    ),
                    updated_by: reviewer_emp_UUID,
                    reference: `RESTOCK-${request_UUID}`,
                    remarks: "Restock request approved",
                },
            );
        }

        const result = await tx.inventoryRestockRequest.findUnique({
            where: { request_UUID },
            include: restockRequestInclude,
        });
        if (!result) throw new HttpError(404, "Restock request not found");
        return serializeRestockRequest(result);
    });

    return {
        request,
        stock:
            decision.status === "APPROVED"
                ? await getStock(existing.part_UUID)
                : null,
    };
}
