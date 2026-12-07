import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { AircraftComplianceRecord } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import { prisma } from "../lib/prisma.js";
import { recordAuditEvent } from "./audit.service.js";
import type { AuditActor } from "./audit.service.js";
import {
    dateField,
    dateData,
    toDbDate,
    todayUtc,
    fromDbDate,
} from "../lib/validate.js";
import { transactionWithRetry, assertOptimisticLock } from "../lib/dbErrors.js";

// =============================================================================
// Aircraft compliance
// =============================================================================

const complianceRequirements = ["Registration", "Airworthiness"] as const;

const complianceFields = {
    date_issued: dateField("Date issued"),
    expiry_date: dateField("Expiry date").nullable().optional(),
    remarks: z.string().trim().max(1000).nullable().optional(),
};

export const createComplianceSchema = z
    .object({
        requirement: z.enum(complianceRequirements),
        ...complianceFields,
    })
    .strict();

export const updateComplianceSchema = z
    .object(complianceFields)
    .partial()
    .strict()
    .refine(
        (input) => Object.values(input).some((value) => value !== undefined),
        "Provide at least one field to update",
    );

export type CreateComplianceInput = z.infer<typeof createComplianceSchema>;
export type UpdateComplianceInput = z.infer<typeof updateComplianceSchema>;

// -----------------------------------------------------------------------------
// Shared helpers

function validateDates(date_issued: string, expiry_date: string | null) {
    if (date_issued > todayUtc()) {
        throw new HttpError(400, "Date issued cannot be in the future");
    }

    if (expiry_date && expiry_date < date_issued) {
        throw new HttpError(
            400,
            "Expiry date cannot be before the date issued",
        );
    }
}

function getComplianceStatus(expiry_date: string | null) {
    if (!expiry_date) return "No expiry recorded";
    if (expiry_date < todayUtc()) return "Expired";

    return "Current";
}

function toComplianceResponse(record: AircraftComplianceRecord) {
    const expiry_date = fromDbDate(record.expiry_date);

    return {
        ...record,
        date_issued: record.date_issued.toISOString().slice(0, 10),
        expiry_date,
        status: getComplianceStatus(expiry_date),
    };
}

async function assertAircraftExists(aircraft_UUID: string) {
    const aircraft = await prisma.aircraft.findUnique({
        where: { aircraft_UUID },
        select: { aircraft_UUID: true, registration: true },
    });

    if (!aircraft) {
        throw new HttpError(404, "Aircraft not found");
    }

    return aircraft;
}

// -----------------------------------------------------------------------------
// Retrieve compliance records

// Expose only aircraft compliance activity, not the full Audit Trail.
// Join against existing records to exclude orphaned events from deleted test data.
type RecentComplianceActivity = {
    audit_UUID: string;
    aircraft_UUID: string;
    registration: string;
    requirement: (typeof complianceRequirements)[number];
    action: "CREATE" | "UPDATE";
    actor_name: string;
    actor_username: string;
    changed_at: Date;
};

export async function listRecentAircraftComplianceActivity() {
    return prisma.$queryRaw<RecentComplianceActivity[]>`
        SELECT e."audit_UUID", c."aircraft_UUID", a."registration",
               c."requirement"::text AS "requirement", e."action", e."actor_name", e."actor_username",
               e."created_at" AS "changed_at"
        FROM "audit_event" e
        JOIN "aircraft_compliance_record" c
            ON e."record_id" = c."compliance_UUID"::text
        JOIN "aircraft" a ON a."aircraft_UUID" = c."aircraft_UUID"
        WHERE e."record_type" = 'AircraftComplianceRecord'
          AND e."action" IN ('CREATE', 'UPDATE')
        ORDER BY e."created_at" DESC, e."audit_UUID" DESC
        LIMIT 20
    `;
}

export async function listAircraftCompliance(aircraft_UUID: string) {
    await assertAircraftExists(aircraft_UUID);

    const records = await prisma.aircraftComplianceRecord.findMany({
        where: { aircraft_UUID },
        orderBy: { requirement: "asc" },
    });

    return records.map(toComplianceResponse);
}

// -----------------------------------------------------------------------------
// Create compliance record

export async function createAircraftCompliance(
    aircraft_UUID: string,
    input: CreateComplianceInput,
    actor: AuditActor,
) {
    const aircraft = await assertAircraftExists(aircraft_UUID);

    validateDates(input.date_issued, input.expiry_date ?? null);

    const record = await transactionWithRetry(async (tx) => {
        const created = await tx.aircraftComplianceRecord.create({
            data: {
                aircraft_UUID,
                requirement: input.requirement,
                date_issued: toDbDate(input.date_issued),
                expiry_date: dateData(input.expiry_date) ?? null,
                remarks: input.remarks || null,
            },
        });

        await recordAuditEvent(
            actor,
            {
                record_type: "AircraftComplianceRecord",
                record_id: created.compliance_UUID,
                action: "CREATE",
                summary: `Added ${input.requirement} compliance record for ${aircraft.registration}`,
            },
            tx,
        );

        return created;
    });

    return toComplianceResponse(record);
}

// -----------------------------------------------------------------------------
// Update compliance record

export async function updateAircraftCompliance(
    aircraft_UUID: string,
    compliance_UUID: string,
    input: UpdateComplianceInput,
    actor: AuditActor,
) {
    const aircraft = await assertAircraftExists(aircraft_UUID);

    const existing = await prisma.aircraftComplianceRecord.findFirst({
        where: {
            aircraft_UUID,
            compliance_UUID,
        },
    });

    if (!existing) {
        throw new HttpError(404, "Compliance record not found");
    }

    const date_issued =
        input.date_issued ?? existing.date_issued.toISOString().slice(0, 10);

    const expiry_date =
        input.expiry_date === undefined
            ? fromDbDate(existing.expiry_date)
            : input.expiry_date;

    validateDates(date_issued, expiry_date);

    const data: Prisma.AircraftComplianceRecordUncheckedUpdateInput = {
        date_issued: toDbDate(date_issued),
        expiry_date: dateData(expiry_date),
        ...(input.remarks !== undefined
            ? { remarks: input.remarks || null }
            : {}),
    };

    // Optimistic lock: update only if updated_at hasn't changed
    const count = await transactionWithRetry(async (tx) => {
        return tx.aircraftComplianceRecord.updateMany({
            where: {
                compliance_UUID,
                aircraft_UUID,
                updated_at: existing.updated_at,
            },
            data,
        });
    });
    assertOptimisticLock(count, "aircraftComplianceRecord");

    const updated = await prisma.aircraftComplianceRecord.findUniqueOrThrow({
        where: { compliance_UUID },
    });

    await recordAuditEvent(actor, {
        record_type: "AircraftComplianceRecord",
        record_id: compliance_UUID,
        action: "UPDATE",
        summary: `Updated ${updated.requirement} compliance record for ${aircraft.registration}`,
    });

    return toComplianceResponse(updated);
}
