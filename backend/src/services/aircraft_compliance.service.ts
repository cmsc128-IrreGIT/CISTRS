import { z } from "zod";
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
} from "./common/fields.js";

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

    const record = await prisma.$transaction(async (tx) => {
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

    const record = await prisma.$transaction(async (tx) => {
        const existing = await tx.aircraftComplianceRecord.findFirst({
            where: {
                aircraft_UUID,
                compliance_UUID,
            },
        });

        if (!existing) {
            throw new HttpError(404, "Compliance record not found");
        }

        const date_issued =
            input.date_issued ??
            existing.date_issued.toISOString().slice(0, 10);

        const expiry_date =
            input.expiry_date === undefined
                ? fromDbDate(existing.expiry_date)
                : input.expiry_date;

        validateDates(date_issued, expiry_date);

        const updated = await tx.aircraftComplianceRecord.update({
            where: { compliance_UUID, aircraft_UUID },
            data: {
                date_issued: toDbDate(date_issued),
                expiry_date: dateData(expiry_date),
                ...(input.remarks !== undefined
                    ? { remarks: input.remarks || null }
                    : {}),
            },
        });

        await recordAuditEvent(
            actor,
            {
                record_type: "AircraftComplianceRecord",
                record_id: compliance_UUID,
                action: "UPDATE",
                summary: `Updated ${updated.requirement} compliance record for ${aircraft.registration}`,
            },
            tx,
        );

        return updated;
    });

    return toComplianceResponse(record);
}
