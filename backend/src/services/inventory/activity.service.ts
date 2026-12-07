import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { HttpError } from "../../lib/httpError.js";
import { employeeFullName } from "../../lib/employeeName.js";
import { prisma } from "../../lib/prisma.js";
import {
    toTransactionResponses,
    transactionInclude,
    type TransactionWithRelations,
} from "./history.service.js";

const transactionActions = [
    "RECEIPT",
    "ISSUE",
    "ADJUSTMENT",
    "RETURN",
    "TRANSFER",
] as const;
const partActions = ["CREATE", "UPDATE", "DEACTIVATE", "REACTIVATE"] as const;
const allActions = [...transactionActions, ...partActions] as const;

export type InventoryChangeAction = (typeof allActions)[number];

export const inventoryActivityQuerySchema = z.object({
    part_UUID: z.string().uuid("part_UUID must be a valid UUID").optional(),
    q: z.string().trim().max(100).optional(),
    action: z.enum(allActions).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export type InventoryActivityQuery = z.infer<
    typeof inventoryActivityQuerySchema
>;

const auditSelect = {
    audit_UUID: true,
    record_id: true,
    action: true,
    summary: true,
    previous_values: true,
    updated_values: true,
    actor_emp_UUID: true,
    actor_username: true,
    actor_name: true,
    created_at: true,
} satisfies Prisma.AuditEventSelect;

type PartAuditEvent = Prisma.AuditEventGetPayload<{
    select: typeof auditSelect;
}>;

export type InventoryChange = {
    change_UUID: string;
    created_at: Date;
    source: "part" | "stock";
    action: InventoryChangeAction;
    part_UUID: string;
    part_name: string | null;
    part_number: string | null;
    previous_values: Prisma.JsonValue | null;
    updated_values: Prisma.JsonValue | null;
    reference: string | null;
    actor_emp_UUID: string;
    location_name: string | null;
    aircraft_registration: string | null;
    quantity_change: number | null;
    summary: string;
    actor_name: string;
    actor_username: string | null;
};

function transactionSummary(
    record: Awaited<ReturnType<typeof toTransactionResponses>>[number],
) {
    const part = record.status.part;
    const item = `${part.part_name} (${part.part_number})`;
    const location = [
        record.status.location.location_name,
        record.status.location.storage_area,
    ]
        .filter(Boolean)
        .join(" / ");
    const aircraft = record.aircraft?.registration;
    const quantity = Math.abs(record.quantity_change);
    const quantityWithUnit = `${quantity} ${part.unit_of_measure}`;
    const signedQuantity =
        record.quantity_change > 0
            ? `+${record.quantity_change}`
            : String(record.quantity_change);

    let summary: string;
    switch (record.transaction_type) {
        case "RECEIPT":
            summary = `Received ${quantityWithUnit} of ${item} at ${location}`;
            break;
        case "ISSUE":
            summary = `Issued ${quantityWithUnit} of ${item} from ${location}${
                aircraft ? ` to aircraft ${aircraft}` : ""
            }`;
            break;
        case "RETURN":
            summary = `Returned ${quantityWithUnit} of ${item}${
                aircraft ? ` from aircraft ${aircraft}` : ""
            } to ${location}`;
            break;
        case "ADJUSTMENT":
            summary = `Adjusted ${item} stock by ${signedQuantity} at ${location}`;
            break;
        case "TRANSFER":
            summary = `Transferred ${quantityWithUnit} of ${item} at ${location}`;
            break;
    }

    const previousQuantity = currentQuantity(record.previous_values);
    const updatedQuantity = currentQuantity(record.updated_values);
    const quantityDetails =
        previousQuantity !== null && updatedQuantity !== null
            ? ` (location quantity ${previousQuantity} -> ${updatedQuantity})`
            : "";
    const withRemarks = record.remarks
        ? `${summary} - ${record.remarks}`
        : summary;
    return `${withRemarks}${quantityDetails}`;
}

function currentQuantity(values: Prisma.JsonValue | null) {
    if (
        values &&
        typeof values === "object" &&
        !Array.isArray(values) &&
        typeof values.current_quantity === "number"
    ) {
        return values.current_quantity;
    }
    return null;
}

function transactionChange(
    record: Awaited<ReturnType<typeof toTransactionResponses>>[number],
): InventoryChange {
    return {
        change_UUID: `stock:${record.transaction_UUID}`,
        created_at: record.created_at,
        source: "stock",
        action: record.transaction_type,
        part_UUID: record.status.part.part_UUID,
        part_name: record.status.part.part_name,
        part_number: record.status.part.part_number,
        previous_values: record.previous_values,
        updated_values: record.updated_values,
        reference: record.reference,
        location_name: [
            record.status.location.location_name,
            record.status.location.storage_area,
        ]
            .filter(Boolean)
            .join(" / "),
        aircraft_registration: record.aircraft?.registration ?? null,
        quantity_change: record.quantity_change,
        summary: transactionSummary(record),
        actor_name: employeeFullName(record.updater),
        actor_emp_UUID: record.updater.emp_UUID,
        actor_username: null,
    };
}

function partChange(
    record: PartAuditEvent,
    part: { part_name: string; part_number: string } | undefined,
): InventoryChange {
    return {
        change_UUID: `part:${record.audit_UUID}`,
        created_at: record.created_at,
        source: "part",
        action: record.action as InventoryChangeAction,
        part_UUID: record.record_id,
        part_name: part?.part_name ?? null,
        part_number: part?.part_number ?? null,
        previous_values: record.previous_values,
        updated_values: record.updated_values,
        reference: null,
        location_name: null,
        aircraft_registration: null,
        quantity_change: null,
        summary: record.summary,
        actor_name: record.actor_name,
        actor_emp_UUID: record.actor_emp_UUID,
        actor_username: record.actor_username,
    };
}

export async function listInventoryActivity(filters: InventoryActivityQuery) {
    if (filters.from && filters.to && filters.from > filters.to) {
        throw new HttpError(400, "from cannot be after to");
    }

    const search = filters.q || undefined;
    const selectedTransactionAction = transactionActions.find(
        (action) => action === filters.action,
    );
    const selectedPartAction = partActions.find(
        (action) => action === filters.action,
    );
    const includeTransactions =
        !filters.action || selectedTransactionAction !== undefined;
    const includePartEvents =
        !filters.action || selectedPartAction !== undefined;
    const to = filters.to ? new Date(filters.to) : undefined;
    if (
        to &&
        to.getUTCHours() === 0 &&
        to.getUTCMinutes() === 0 &&
        to.getUTCSeconds() === 0 &&
        to.getUTCMilliseconds() === 0
    ) {
        to.setUTCHours(23, 59, 59, 999);
    }

    const matchingParts = search
        ? await prisma.part.findMany({
              where: {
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
              },
              select: { part_UUID: true },
          })
        : [];
    const matchingPartIds = matchingParts.map((part) => part.part_UUID);

    const transactionSearch: Prisma.InventoryTransactionWhereInput[] = search
        ? [
              { remarks: { contains: search, mode: "insensitive" } },
              {
                  status: {
                      part: {
                          part_number: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                  },
              },
              {
                  status: {
                      part: {
                          part_name: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                  },
              },
              {
                  status: {
                      location: {
                          location_name: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                  },
              },
              {
                  status: {
                      location: {
                          storage_area: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                  },
              },
              {
                  updater: {
                      f_name: { contains: search, mode: "insensitive" },
                  },
              },
              {
                  updater: {
                      l_name: { contains: search, mode: "insensitive" },
                  },
              },
              {
                  updater: {
                      emp_number: { contains: search, mode: "insensitive" },
                  },
              },
          ]
        : [];

    const matchingTransactionActions = search
        ? transactionActions.filter((action) =>
              action.toLowerCase().includes(search.toLowerCase()),
          )
        : [];
    if (matchingTransactionActions.length > 0) {
        transactionSearch.push({
            transaction_type: { in: matchingTransactionActions },
        });
    }

    const transactionWhere: Prisma.InventoryTransactionWhereInput = {
        ...(filters.part_UUID
            ? { status: { part_UUID: filters.part_UUID } }
            : {}),
        ...(selectedTransactionAction
            ? { transaction_type: selectedTransactionAction }
            : {}),
        ...(filters.from || filters.to
            ? {
                  created_at: {
                      ...(filters.from ? { gte: filters.from } : {}),
                      ...(to ? { lte: to } : {}),
                  },
              }
            : {}),
        ...(search ? { OR: transactionSearch } : {}),
    };

    const partEventWhere: Prisma.AuditEventWhereInput = {
        record_type: "Part",
        action: { in: [...partActions] },
        ...(filters.part_UUID ? { record_id: filters.part_UUID } : {}),
        ...(selectedPartAction ? { action: selectedPartAction } : {}),
        ...(filters.from || filters.to
            ? {
                  created_at: {
                      ...(filters.from ? { gte: filters.from } : {}),
                      ...(to ? { lte: to } : {}),
                  },
              }
            : {}),
        ...(search
            ? {
                  OR: [
                      {
                          summary: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                      {
                          actor_name: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                      {
                          actor_username: {
                              contains: search,
                              mode: "insensitive",
                          },
                      },
                      ...(matchingPartIds.length > 0
                          ? [{ record_id: { in: matchingPartIds } }]
                          : []),
                  ],
              }
            : {}),
    };

    const fetchLimit = filters.offset + filters.limit;
    const transactionRowsPromise: Promise<TransactionWithRelations[]> =
        includeTransactions
            ? prisma.inventoryTransaction.findMany({
                  where: transactionWhere,
                  orderBy: [
                      { created_at: "desc" },
                      { transaction_UUID: "desc" },
                  ],
                  take: fetchLimit,
                  include: transactionInclude,
              })
            : Promise.resolve([]);
    const partEventsPromise: Promise<PartAuditEvent[]> = includePartEvents
        ? prisma.auditEvent.findMany({
              where: partEventWhere,
              orderBy: [{ created_at: "desc" }, { audit_UUID: "desc" }],
              take: fetchLimit,
              select: auditSelect,
          })
        : Promise.resolve([]);

    const [transactionCount, transactionRows, partEventCount, partEvents] =
        await Promise.all([
            includeTransactions
                ? prisma.inventoryTransaction.count({
                      where: transactionWhere,
                  })
                : Promise.resolve(0),
            transactionRowsPromise,
            includePartEvents
                ? prisma.auditEvent.count({ where: partEventWhere })
                : Promise.resolve(0),
            partEventsPromise,
        ]);

    const partIds = [...new Set(partEvents.map((event) => event.record_id))];
    const parts = partIds.length
        ? await prisma.part.findMany({
              where: { part_UUID: { in: partIds } },
              select: {
                  part_UUID: true,
                  part_name: true,
                  part_number: true,
              },
          })
        : [];
    const partById = new Map(
        parts.map((part) => [
            part.part_UUID,
            { part_name: part.part_name, part_number: part.part_number },
        ]),
    );
    const transactionRecords = await toTransactionResponses(transactionRows);
    const records = [
        ...transactionRecords.map(transactionChange),
        ...partEvents.map((event) =>
            partChange(event, partById.get(event.record_id)),
        ),
    ]
        .sort(
            (first, second) =>
                second.created_at.getTime() - first.created_at.getTime() ||
                second.change_UUID.localeCompare(first.change_UUID),
        )
        .slice(filters.offset, filters.offset + filters.limit);

    return {
        total: transactionCount + partEventCount,
        records,
    };
}
