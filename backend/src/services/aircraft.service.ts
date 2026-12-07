import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import { assertImageFile } from "../lib/imageUpload.js";
import { prisma } from "../lib/prisma.js";
import { recordAuditEvent, type AuditActor } from "./audit.service.js";
import { attachAircraftPhoto, photoUrlOf } from "./aircraft_photo.service.js";
import { discardUploadedImage } from "../lib/imageUpload.js";
import { transactionWithRetry, assertOptimisticLock } from "../lib/dbErrors.js";
import { createQuery, buildListQuerySchema } from "../lib/query.js";

// =============================================================================
// Aircraft status service
//   Shared      : field rules, response mapper
//   BE-12       : record an aircraft's status
//   BE-13       : retrieve status (all aircraft, one aircraft, allowed values)
//   BE-14       : update an aircraft's status
//   Admin       : add a new aircraft (POST /api/admin/aircraft)
//
// "Status information" for an aircraft is its status (Airworthy, In Maintenance,
// AOG, ...) plus its current flight hours. Both live on the aircraft row, and
// aircraft.aircraft_status_UUID is NOT NULL, so every aircraft always has a status.
// =============================================================================

// -----------------------------------------------------------------------------
// SHARED

// aircraft.current_hours is DECIMAL(10,2): at most 8 digits before the point and 2 after.
const hoursField = z
    .number("Current hours must be a number")
    .min(0, "Current hours cannot be negative")
    .max(99_999_999.99, "Current hours is too large")
    .refine(
        (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
        "Current hours can have at most 2 decimal places",
    );

const statusField = z
    .string()
    .uuid("aircraft_status_UUID must be a valid UUID");

const aircraftInclude = {
    status: true,
    type: true,
    photo: { select: { file_path: true } },
} satisfies Prisma.AircraftInclude;

type AircraftWithRelations = Prisma.AircraftGetPayload<{
    include: typeof aircraftInclude;
}>;

// One mapper for list, detail, record and update, so every endpoint returns the same shape.
function toStatusResponse(aircraft: AircraftWithRelations) {
    return {
        aircraft_UUID: aircraft.aircraft_UUID,
        registration: aircraft.registration,
        aircraft_type: {
            aircraft_type_UUID: aircraft.type.aircraft_type_UUID,
            type_name: aircraft.type.type_name,
        },
        status: {
            aircraft_status_UUID: aircraft.status.aircraft_status_UUID,
            status_name: aircraft.status.status_name,
            description: aircraft.status.description,
        },
        // Prisma returns Decimal objects; the API sends plain numbers.
        current_hours: aircraft.current_hours.toNumber(),
        hours_updated_at: aircraft.hours_updated_at,
        photo_url: aircraft.photo ? photoUrlOf(aircraft.photo) : null,
    };
}

async function findAircraftOr404(aircraft_UUID: string) {
    const aircraft = await prisma.aircraft.findUnique({
        where: { aircraft_UUID },
        include: aircraftInclude,
    });
    if (!aircraft) throw new HttpError(404, "Aircraft not found");
    return aircraft;
}

async function assertStatusExists(aircraft_status_UUID: string) {
    const status = await prisma.aircraftStatus.findUnique({
        where: { aircraft_status_UUID },
        select: { aircraft_status_UUID: true },
    });
    if (!status) throw new HttpError(404, "Aircraft status not found");
}

// -----------------------------------------------------------------------------
// BE-13: RETRIEVE
//   GET /api/aircraft/statuses                  (allowed status values)
//   GET /api/aircraft                           (every aircraft with its status)
//   GET /api/aircraft/:aircraft_UUID/status     (one aircraft)

export async function listAircraftStatuses() {
    return prisma.aircraftStatus.findMany({
        orderBy: { status_name: "asc" },
        select: {
            aircraft_status_UUID: true,
            status_name: true,
            description: true,
        },
    });
}

export async function listAircraftWithStatus() {
    const aircraft = await prisma.aircraft.findMany({
        orderBy: { registration: "asc" },
        include: aircraftInclude,
    });
    return aircraft.map(toStatusResponse);
}

// QueryBuilder-powered list with filtering, search, sort, and paging (BE-40)
export const listAircraftQuerySchema = buildListQuerySchema({
    allowedSortFields: ["registration", "current_hours", "hours_updated_at"],
    defaultSortField: "registration",
    searchFields: ["registration", "type.type_name", "status.status_name"],
    requireAllSearchTokens: true,
});

export type ListAircraftQuery = z.infer<typeof listAircraftQuerySchema>;

export async function listAircraftWithQuery(query: ListAircraftQuery) {
    type AircraftWithRelations = Prisma.AircraftGetPayload<{
        include: typeof aircraftInclude;
    }>;

    const builder = createQuery<AircraftWithRelations>({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        model: prisma.aircraft as any,
        include: aircraftInclude,
        search: {
            fields: ["registration", "type.type_name", "status.status_name"],
            requireAllTokens: true,
        },
        sort: {
            allowedFields: [
                "registration",
                "current_hours",
                "hours_updated_at",
            ],
            defaultField: "registration",
            defaultOrder: "asc",
        },
    });

    if (query.registration)
        builder.filter("registration", "eq", query.registration);
    builder.search(typeof query.search === "string" ? query.search : "");
    builder.sort(
        typeof query.sort_by === "string" ? query.sort_by : undefined,
        (typeof query.sort_order === "string" ? query.sort_order : "asc") as
            "asc" | "desc",
    );
    builder.page(
        typeof query.limit === "number" ? query.limit : 50,
        typeof query.offset === "number" ? query.offset : 0,
    );

    const result = await builder.execute();

    return {
        total: result.total,
        records: result.records.map(toStatusResponse),
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
    };
}

// A nonexistent aircraft ID gives a 404, not a crash.
export async function getAircraftStatus(aircraft_UUID: string) {
    return toStatusResponse(await findAircraftOr404(aircraft_UUID));
}

// -----------------------------------------------------------------------------
// BE-12: RECORD
//   POST /api/aircraft/:aircraft_UUID/status
//   The status is required. Hours are optional; when sent, hours_updated_at is refreshed.

export const recordAircraftStatusSchema = z
    .object({
        aircraft_status_UUID: statusField,
        current_hours: hoursField.optional(),
    })
    .strict();
export type RecordAircraftStatusInput = z.infer<
    typeof recordAircraftStatusSchema
>;

export async function recordAircraftStatus(
    aircraft_UUID: string,
    input: RecordAircraftStatusInput,
    actor: AuditActor,
) {
    return writeAircraftStatus(aircraft_UUID, input, actor);
}

// -----------------------------------------------------------------------------
// BE-14: UPDATE
//   PATCH /api/aircraft/:aircraft_UUID/status
//   Any subset of { aircraft_status_UUID, current_hours }. Unsent fields stay as they are.

export const updateAircraftStatusSchema = z
    .object({
        aircraft_status_UUID: statusField,
        current_hours: hoursField,
    })
    .partial()
    .strict()
    .refine(
        (data) => Object.keys(data).length > 0,
        "Provide at least one field to update",
    );
export type UpdateAircraftStatusInput = z.infer<
    typeof updateAircraftStatusSchema
>;

export async function updateAircraftStatus(
    aircraft_UUID: string,
    input: UpdateAircraftStatusInput,
    actor: AuditActor,
) {
    return writeAircraftStatus(aircraft_UUID, input, actor);
}

// Serialize concurrent status changes to the same aircraft so the recorded
// previous status always matches the status immediately before the update.
async function writeAircraftStatus(
    aircraft_UUID: string,
    input: UpdateAircraftStatusInput,
    actor: AuditActor,
) {
    return transactionWithRetry(async (tx) => {
        const locked = await tx.$queryRaw<{ aircraft_UUID: string }[]>`
            SELECT "aircraft_UUID"
            FROM "aircraft"
            WHERE "aircraft_UUID" = ${aircraft_UUID}::uuid
            FOR UPDATE
        `;
        if (locked.length === 0) {
            throw new HttpError(404, "Aircraft not found");
        }

        const previous = await tx.aircraft.findUniqueOrThrow({
            where: { aircraft_UUID },
            include: { status: true },
        });

        if (input.aircraft_status_UUID !== undefined) {
            const next = await tx.aircraftStatus.findUnique({
                where: { aircraft_status_UUID: input.aircraft_status_UUID },
                select: { aircraft_status_UUID: true },
            });
            if (!next) throw new HttpError(404, "Aircraft status not found");
        }

        const data: Prisma.AircraftUpdateInput = {
            ...(input.aircraft_status_UUID !== undefined
                ? { aircraft_status_UUID: input.aircraft_status_UUID }
                : {}),
            ...(input.current_hours !== undefined
                ? {
                      current_hours: input.current_hours,
                      hours_updated_at: new Date(),
                  }
                : {}),
        };

        // Optimistic lock: update only if updated_at hasn't changed
        const count = await tx.aircraft.updateMany({
            where: { aircraft_UUID, updated_at: previous.updated_at },
            data,
        });
        assertOptimisticLock(count, "aircraft");

        const updated = await tx.aircraft.findUniqueOrThrow({
            where: { aircraft_UUID },
            include: aircraftInclude,
        });

        const status_changed =
            previous.aircraft_status_UUID !== updated.aircraft_status_UUID;

        if (status_changed) {
            await tx.aircraftStatusHistory.create({
                data: {
                    aircraft_UUID,
                    previous_status_UUID: previous.aircraft_status_UUID,
                    previous_status_name: previous.status.status_name,
                    new_status_UUID: updated.aircraft_status_UUID,
                    new_status_name: updated.status.status_name,
                    actor_emp_UUID: actor.emp_UUID,
                    actor_account_UUID: actor.account_UUID,
                    actor_username: actor.username,
                    actor_name: actor.full_name || actor.username,
                    changed_at: new Date(),
                },
            });
        }

        await recordAuditEvent(
            actor,
            {
                record_type: "Aircraft",
                record_id: aircraft_UUID,
                action: status_changed ? "STATUS_CHANGE" : "UPDATE",
                summary: status_changed
                    ? `Changed aircraft ${updated.registration} status from ${previous.status.status_name} to ${updated.status.status_name}`
                    : `Updated aircraft status or hours for ${updated.registration} without a status change`,
            },
            tx,
        );

        return toStatusResponse(updated);
    });
}

// AIR-03: history is read-only and scoped to a single aircraft.
// Recent fleet transitions for dashboards with Aircraft access.
export async function listRecentAircraftStatusHistory() {
    return prisma.aircraftStatusHistory.findMany({
        orderBy: [{ changed_at: "desc" }, { history_UUID: "desc" }],
        take: 20,
        include: { aircraft: { select: { registration: true } } },
    });
}

export async function listAircraftStatusHistory(aircraft_UUID: string) {
    const aircraft = await prisma.aircraft.findUnique({
        where: { aircraft_UUID },
        select: { aircraft_UUID: true },
    });
    if (!aircraft) throw new HttpError(404, "Aircraft not found");

    return prisma.aircraftStatusHistory.findMany({
        where: { aircraft_UUID },
        orderBy: [{ changed_at: "desc" }, { history_UUID: "desc" }],
    });
}

// -----------------------------------------------------------------------------
// ADMIN: ADD AIRCRAFT
//   POST /api/admin/aircraft   (User Accounts feature, see routes/admin.ts)
//   registration is stored trimmed and upper-case, and is unique ignoring case.
//   current_hours is optional and starts at 0.

export const createAircraftSchema = z
    .object({
        registration: z
            .string("Registration must be text")
            .trim()
            .toUpperCase()
            .min(2, "Registration is required")
            .max(12, "Registration must be at most 12 characters")
            .regex(
                /^[A-Z0-9-]+$/,
                "Registration can only contain letters, numbers and hyphens",
            ),
        aircraft_type_UUID: z
            .string()
            .uuid("aircraft_type_UUID must be a valid UUID"),
        aircraft_status_UUID: statusField,
        current_hours: hoursField.optional(),
    })
    .strict();
export type CreateAircraftInput = z.infer<typeof createAircraftSchema>;

export async function createAircraft(
    input: CreateAircraftInput,
    photo?: Express.Multer.File,
    uploaded_by?: string,
) {
    try {
        const taken = await prisma.aircraft.findFirst({
            where: {
                registration: {
                    equals: input.registration,
                    mode: "insensitive",
                },
            },
            select: { aircraft_UUID: true },
        });
        if (taken) {
            throw new HttpError(
                409,
                "An aircraft with this registration already exists",
            );
        }

        const type = await prisma.aircraftType.findUnique({
            where: { aircraft_type_UUID: input.aircraft_type_UUID },
            select: { aircraft_type_UUID: true, is_active: true },
        });
        if (!type) throw new HttpError(404, "Aircraft type not found");
        if (!type.is_active)
            throw new HttpError(409, "Aircraft type is disabled");
        await assertStatusExists(input.aircraft_status_UUID);
        if (photo) assertImageFile(photo);

        const created = await transactionWithRetry(async (tx) => {
            return tx.aircraft.create({
                data: {
                    registration: input.registration,
                    aircraft_type_UUID: input.aircraft_type_UUID,
                    aircraft_status_UUID: input.aircraft_status_UUID,
                    ...(input.current_hours !== undefined
                        ? { current_hours: input.current_hours }
                        : {}),
                },
                include: aircraftInclude,
            });
        });

        if (!photo) return toStatusResponse(created);

        try {
            const savedPhoto = await attachAircraftPhoto(
                created.aircraft_UUID,
                photo,
                uploaded_by,
            );
            return toStatusResponse({
                ...created,
                photo: savedPhoto ? { file_path: savedPhoto.file_path } : null,
            });
        } catch (error) {
            // Keep aircraft creation atomic with its photo.
            try {
                await prisma.aircraft.delete({
                    where: { aircraft_UUID: created.aircraft_UUID },
                });
            } catch (rollbackError) {
                console.error(
                    `Could not roll back aircraft ${created.aircraft_UUID} after photo upload failure`,
                    rollbackError,
                );
            }
            throw error;
        }
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }
}
