import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import { prisma } from "../lib/prisma.js";
import type { AuthUser } from "../middleware/auth.js";

export const auditActions = [
    "CREATE",
    "UPDATE",
    "DEACTIVATE",
    "REACTIVATE",
    "DELETE",
    "ASSIGN",
    "RETURN",
    "STATUS_CHANGE",
] as const;

export type AuditAction = (typeof auditActions)[number];
export type AuditActor = Pick<
    AuthUser,
    "account_UUID" | "emp_UUID" | "username" | "full_name"
>;

export type AuditEventInput = {
    record_type: string;
    record_id: string;
    action: AuditAction;
    summary: string;
    previous_values?: Prisma.InputJsonValue;
    updated_values?: Prisma.InputJsonValue;
};

export const auditQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    record_type: z.string().trim().min(1).max(80).optional(),
    record_id: z.string().trim().min(1).max(100).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
});

export type AuditQuery = z.infer<typeof auditQuerySchema>;

function auditSummaryForResponse(record: {
    record_type: string;
    action: string;
    summary: string;
}) {
    if (record.record_type !== "EmployeeAvailability") return record.summary;

    switch (record.action) {
        case "CREATE":
            return "Created availability record";
        case "UPDATE":
            return "Updated availability record";
        case "DELETE":
            return "Deleted availability record";
        default:
            return "Changed availability record";
    }
}

export async function recordAuditEvent(
    actor: AuditActor,
    event: AuditEventInput,
    db: Pick<Prisma.TransactionClient, "auditEvent"> = prisma,
) {
    return db.auditEvent.create({
        data: {
            ...event,
            actor_emp_UUID: actor.emp_UUID,
            actor_account_UUID: actor.account_UUID,
            actor_username: actor.username,
            actor_name: actor.full_name || actor.username,
        },
    });
}

export async function listAuditEvents(query: AuditQuery) {
    if (query.from && query.to && query.from > query.to) {
        throw new HttpError(400, "from cannot be after to");
    }

    const where = {
        ...(query.record_type ? { record_type: query.record_type } : {}),
        ...(query.record_id ? { record_id: query.record_id } : {}),
        ...(query.from || query.to
            ? {
                  created_at: {
                      ...(query.from ? { gte: query.from } : {}),
                      ...(query.to ? { lte: query.to } : {}),
                  },
              }
            : {}),
        ...(query.q
            ? {
                  OR: [
                      {
                          record_type: {
                              contains: query.q,
                              mode: "insensitive" as const,
                          },
                      },
                      {
                          record_id: {
                              contains: query.q,
                              mode: "insensitive" as const,
                          },
                      },
                      {
                          action: {
                              contains: query.q,
                              mode: "insensitive" as const,
                          },
                      },
                      {
                          summary: {
                              contains: query.q,
                              mode: "insensitive" as const,
                          },
                      },
                      {
                          actor_username: {
                              contains: query.q,
                              mode: "insensitive" as const,
                          },
                      },
                      {
                          actor_name: {
                              contains: query.q,
                              mode: "insensitive" as const,
                          },
                      },
                  ],
              }
            : {}),
    };

    const [total, records] = await Promise.all([
        prisma.auditEvent.count({ where }),
        prisma.auditEvent.findMany({
            where,
            orderBy: [{ created_at: "desc" }, { audit_UUID: "desc" }],
            take: query.limit,
            skip: query.offset,
            select: {
                record_type: true,
                action: true,
                summary: true,
                actor_username: true,
                actor_name: true,
                created_at: true,
            },
        }),
    ]);

    return {
        total,
        records: records.map((record, index) => ({
            ...record,
            summary: auditSummaryForResponse(record),
            event_key: query.offset + index,
        })),
    };
}
