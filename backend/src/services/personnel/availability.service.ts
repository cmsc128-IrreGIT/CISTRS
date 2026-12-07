import { recordAuditEvent } from "../audit.service.js";
import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client.js";
import { HttpError } from "../../lib/httpError.js";
import { prisma } from "../../lib/prisma.js";
import {
    canAccessStaffAvailability,
    canManageStaffAvailability,
} from "../../config/permissions.js";
import type { AuthUser } from "../../middleware/auth.js";
import { dateField, toDbDate, uuidField } from "../../lib/validate.js";

// =============================================================================
// Employee Availability Service
//   CRUD for date-based availability records (EmployeeAvailability model)
// =============================================================================

export const createAvailabilitySchema = z
    .object({
        emp_UUID: uuidField("emp_UUID"),
        date: dateField("date"),
        status: z.enum(
            ["Available", "Unavailable"],
            "Status must be Available or Unavailable",
        ),
        notes: z
            .string()
            .max(500, "Notes must be at most 500 characters")
            .optional()
            .nullable(),
    })
    .strict();

export type CreateAvailabilityInput = z.infer<typeof createAvailabilitySchema>;

// One personal record per UTC calendar date; never silently skip a conflict.
const MAX_AVAILABILITY_RANGE_DAYS = 31;
export const createAvailabilityRangeSchema = createAvailabilitySchema
    .extend({
        end_date: dateField("end_date"),
    })
    .refine(
        ({ date, end_date }) => {
            const days =
                (toDbDate(end_date).getTime() - toDbDate(date).getTime()) /
                    86_400_000 +
                1;
            return (
                Number.isInteger(days) &&
                days >= 1 &&
                days <= MAX_AVAILABILITY_RANGE_DAYS &&
                date >= "0001-01-01"
            );
        },
        { path: ["end_date"], message: "Select a date range of 1 to 31 days" },
    );

type CreateAvailabilityRangeInput = z.infer<
    typeof createAvailabilityRangeSchema
>;

export const updateAvailabilitySchema = z
    .object({
        status: z
            .enum(
                ["Available", "Unavailable"],
                "Status must be Available or Unavailable",
            )
            .optional(),
        notes: z
            .string()
            .max(500, "Notes must be at most 500 characters")
            .nullable()
            .optional(),
    })
    .partial()
    .strict()
    .refine(
        (input) => Object.values(input).some((value) => value !== undefined),
        "At least one field must be provided",
    );

export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;

type AvailabilityActor = Pick<AuthUser, "emp_UUID" | "features" | "position">;

function canManageAvailability(actor: AvailabilityActor) {
    return canManageStaffAvailability(actor.features);
}

function assertCanReadAvailability(actor: AvailabilityActor) {
    if (
        !canAccessStaffAvailability(
            actor.features,
            actor.position.position_name,
        )
    ) {
        throw new HttpError(
            403,
            "Availability is only available to pilots and designated administrators",
        );
    }
}

function assertCanReadEmployeeAvailability(
    actor: AvailabilityActor,
    emp_UUID: string,
    hide_non_owner = false,
) {
    assertCanReadAvailability(actor);
    if (actor.emp_UUID !== emp_UUID && !canManageAvailability(actor)) {
        throw new HttpError(
            hide_non_owner ? 404 : 403,
            hide_non_owner
                ? "Availability record not found"
                : "You can only view your own availability",
        );
    }
}

function assertCanWriteAvailability(
    actor: AvailabilityActor,
    emp_UUID: string,
) {
    assertCanReadAvailability(actor);
    if (actor.emp_UUID !== emp_UUID && !canManageAvailability(actor)) {
        throw new HttpError(403, "You can only record your own availability");
    }
}

const availabilitySelect = {
    availability_UUID: true,
    emp_UUID: true,
    date: true,
    status: true,
    notes: true,
    created_at: true,
    updated_at: true,
} satisfies Prisma.EmployeeAvailabilitySelect;

function toAvailabilityResponse(
    record: Prisma.EmployeeAvailabilityGetPayload<{
        select: typeof availabilitySelect;
    }>,
    actor: AvailabilityActor,
) {
    return {
        ...record,
        // Only the owner and designated availability administrators can read
        // records; notes are never exposed to other employees.
        notes:
            actor.emp_UUID === record.emp_UUID || canManageAvailability(actor)
                ? record.notes
                : null,
        date: record.date.toISOString().slice(0, 10),
    };
}

async function findAvailabilityOr404(availability_UUID: string) {
    const record = await prisma.employeeAvailability.findUnique({
        where: { availability_UUID },
        select: availabilitySelect,
    });
    if (!record) throw new HttpError(404, "Availability record not found");
    return record;
}

async function assertEmployeeExists(emp_UUID: string) {
    const employee = await prisma.employee.findUnique({
        where: { emp_UUID },
        select: { emp_UUID: true, record_status: true },
    });
    if (!employee) throw new HttpError(404, "Employee not found");
    if (employee.record_status !== "Active")
        throw new HttpError(400, "Employee is not active");
    return employee;
}

// -----------------------------------------------------------------------------
// CREATE
// POST /api/personnel/availability

export async function createAvailability(
    input: CreateAvailabilityInput,
    actor: AvailabilityActor,
) {
    assertCanWriteAvailability(actor, input.emp_UUID);
    await assertEmployeeExists(input.emp_UUID);

    // Check for existing record on same date
    const existing = await prisma.employeeAvailability.findUnique({
        where: {
            emp_UUID_date: {
                emp_UUID: input.emp_UUID,
                date: toDbDate(input.date),
            },
        },
        select: { availability_UUID: true },
    });
    if (existing)
        throw new HttpError(
            409,
            "Availability record for this date already exists",
        );

    const created = await prisma.employeeAvailability.create({
        data: {
            emp_UUID: input.emp_UUID,
            date: toDbDate(input.date),
            status: input.status,
            notes: input.notes ?? null,
        },
        select: availabilitySelect,
    });

    return toAvailabilityResponse(created, actor);
}

// -----------------------------------------------------------------------------
// LIST
// GET /api/personnel/availability?emp_UUID=&from=&to=

export const listAvailabilityQuerySchema = z.object({
    emp_UUID: uuidField("emp_UUID").optional(),
    from: dateField("from").optional(),
    to: dateField("to").optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100).optional(),
    offset: z.coerce.number().int().min(0).default(0).optional(),
});

export type ListAvailabilityQuery = z.infer<typeof listAvailabilityQuerySchema>;

export async function listAvailability(
    query: ListAvailabilityQuery,
    actor: AvailabilityActor,
) {
    assertCanReadAvailability(actor);
    if (query.from && query.to && query.from > query.to) {
        throw new HttpError(400, "from cannot be after to");
    }
    if (query.emp_UUID)
        assertCanReadEmployeeAvailability(actor, query.emp_UUID);
    const where: Prisma.EmployeeAvailabilityWhereInput = {};
    if (canManageAvailability(actor)) {
        if (query.emp_UUID) where.emp_UUID = query.emp_UUID;
    } else {
        where.emp_UUID = actor.emp_UUID;
    }

    if (query.from || query.to) {
        where.date = {};
        if (query.from) where.date.gte = toDbDate(query.from);
        if (query.to) where.date.lte = toDbDate(query.to);
    }

    const [total, records] = await prisma.$transaction([
        prisma.employeeAvailability.count({ where }),
        prisma.employeeAvailability.findMany({
            where,
            orderBy: [{ date: "asc" }, { availability_UUID: "asc" }],
            select: availabilitySelect,
            skip: query.offset,
            take: query.limit,
        }),
    ]);

    return {
        total,
        records: records.map((record) => toAvailabilityResponse(record, actor)),
    };
}

// -----------------------------------------------------------------------------
// GET SINGLE
// GET /api/personnel/availability/:availability_UUID

export async function getAvailability(
    availability_UUID: string,
    actor: AvailabilityActor,
) {
    assertCanReadAvailability(actor);
    const record = await findAvailabilityOr404(availability_UUID);
    assertCanReadEmployeeAvailability(actor, record.emp_UUID, true);
    return toAvailabilityResponse(record, actor);
}

// -----------------------------------------------------------------------------
// UPDATE
// PATCH /api/personnel/availability/:availability_UUID

export async function updateAvailability(
    availability_UUID: string,
    input: UpdateAvailabilityInput,
    actor: AvailabilityActor,
) {
    assertCanReadAvailability(actor);
    const existing = await findAvailabilityOr404(availability_UUID);
    assertCanReadEmployeeAvailability(actor, existing.emp_UUID, true);

    assertCanWriteAvailability(actor, existing.emp_UUID);

    const data: Prisma.EmployeeAvailabilityUncheckedUpdateInput = {
        ...input,
    };

    if (Object.keys(data).length === 0) {
        return toAvailabilityResponse(existing, actor);
    }

    const updated = await prisma.employeeAvailability.update({
        where: { availability_UUID },
        data,
        select: availabilitySelect,
    });

    return toAvailabilityResponse(updated, actor);
}

// -----------------------------------------------------------------------------
// DELETE
// DELETE /api/personnel/availability/:availability_UUID

export async function deleteAvailability(
    availability_UUID: string,
    actor: AvailabilityActor,
) {
    if (!canManageAvailability(actor)) {
        throw new HttpError(
            403,
            "Only administrators can clear availability records",
        );
    }
    await findAvailabilityOr404(availability_UUID);
    await prisma.employeeAvailability.delete({ where: { availability_UUID } });
    return { deleted: true };
}

// Personal range creation is atomic, including the per-record audit events.
export async function createAvailabilityRange(
    input: CreateAvailabilityRangeInput,
    actor: AuthUser,
) {
    assertCanWriteAvailability(actor, input.emp_UUID);
    if (actor.emp_UUID !== input.emp_UUID)
        throw new HttpError(
            403,
            "You can only record a range for your own availability",
        );
    const validated = createAvailabilityRangeSchema.safeParse(input);
    if (!validated.success)
        throw new HttpError(400, "Select a valid date range of 1 to 31 days");
    await assertEmployeeExists(input.emp_UUID);
    const first = toDbDate(input.date).getTime();
    const last = toDbDate(input.end_date).getTime();
    const dates = Array.from(
        { length: (last - first) / 86_400_000 + 1 },
        (_, index) => new Date(first + index * 86_400_000),
    );
    try {
        return await prisma.$transaction(
            async (tx) => {
                const conflict = await tx.employeeAvailability.findFirst({
                    where: { emp_UUID: input.emp_UUID, date: { in: dates } },
                    select: { date: true },
                });
                if (conflict)
                    throw new HttpError(
                        409,
                        `Availability already exists for ${conflict.date.toISOString().slice(0, 10)}. No dates were recorded.`,
                    );
                const created =
                    await tx.employeeAvailability.createManyAndReturn({
                        data: dates.map((date) => ({
                            emp_UUID: input.emp_UUID,
                            date,
                            status: input.status,
                            notes: input.notes ?? null,
                        })),
                        select: { availability_UUID: true },
                    });
                for (const record of created) {
                    await recordAuditEvent(
                        actor,
                        {
                            record_type: "EmployeeAvailability",
                            record_id: record.availability_UUID,
                            action: "CREATE",
                            summary: "Created availability record",
                        },
                        tx,
                    );
                }
                return { count: created.length };
            },
            { timeout: 15_000 },
        );
    } catch (error) {
        // A concurrent single-date or range create may win after the conflict check.
        // The unique constraint rolls back the entire transaction in that case.
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "P2002"
        ) {
            throw new HttpError(
                409,
                "One or more selected dates are already recorded. No dates were recorded.",
            );
        }
        throw error;
    }
}
