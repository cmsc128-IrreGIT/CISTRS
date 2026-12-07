import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { parseOrThrow, parseUuid } from "../../lib/validate.js";
import { HttpError } from "../../lib/httpError.js";
import { recordAuditEvent, type AuditActor } from "../audit.service.js";

const selection = {
    base_UUID: true,
    base_name: true,
    base_location: true,
    base_status: true,
} as const;

export function listManagedBases() {
    return prisma.base.findMany({
        orderBy: { base_name: "asc" },
        select: selection,
    });
}

export async function setBaseEnabled(
    id: unknown,
    body: unknown,
    actor: AuditActor,
) {
    const base_UUID = parseUuid(id, "base ID");
    const { enabled } = parseOrThrow(
        z.object({ enabled: z.boolean() }).strict(),
        body,
    );
    const base_status = enabled ? "Active" : "Inactive";
    return prisma.$transaction(async (tx) => {
        // Serialize status changes so concurrent requests cannot disable the last active base.
        await tx.$executeRaw`LOCK TABLE "base" IN SHARE ROW EXCLUSIVE MODE`;
        const existing = await tx.base.findUnique({
            where: { base_UUID },
            select: selection,
        });
        if (!existing) throw new HttpError(404, "Base not found");
        if (existing.base_status === base_status) return existing;
        if (
            !enabled &&
            (await tx.base.count({ where: { base_status: "Active" } })) <= 1
        ) {
            throw new HttpError(409, "At least one base must remain enabled");
        }
        const updated = await tx.base.update({
            where: { base_UUID },
            data: { base_status },
            select: selection,
        });
        await recordAuditEvent(
            actor,
            {
                record_type: "Base",
                record_id: base_UUID,
                action: enabled ? "REACTIVATE" : "DEACTIVATE",
                summary: `${enabled ? "Enabled" : "Disabled"} base ${existing.base_name}`,
                previous_values: { base_status: existing.base_status },
                updated_values: { base_status },
            },
            tx,
        );
        return updated;
    });
}
