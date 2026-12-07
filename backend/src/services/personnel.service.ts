import { assertReferenceOptionEnabled } from "./reference_options.service.js";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import {
    assertImageFile,
    deleteImage,
    discardUploadedImage,
    getImageUrl,
    imageFilenameFromUrl,
} from "../lib/imageUpload.js";
import { prisma } from "../lib/prisma.js";
import {
    dateField,
    textField,
    throwIfIssues,
    toDbDate,
    uuidField,
    type RuleIssue,
} from "../lib/validate.js";
import { transactionWithRetry, assertOptimisticLock } from "../lib/dbErrors.js";
import { createQuery, buildListQuerySchema } from "../lib/query.js";
import { employeeSummarySelect } from "./common/lookups.js";
import { nextEmployeeNumber } from "./personnel/employee_number.js";
import { resolve_department } from "./personnel/department.js";
import {
    personnel_age,
    personnel_today,
    minimum_personnel_age,
} from "./personnel/personnel_age.js";

// =============================================================================
// Personnel service (employees and pilots)
//   Shared      : field rules, reference checks, response mapper
//   BE-26       : create an employee / pilot record
//   BE-27       : retrieve records (list + single)
//   BE-28       : update a record
//
// There is no separate pilot table: a pilot is an employee whose
// personnel_category is "Pilot". One set of endpoints covers both.
// =============================================================================

// -----------------------------------------------------------------------------
// SHARED

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

// Must match the CHECK constraint employee_blood_type_valid in the database.
const bloodTypeField = z.enum(
    BLOOD_TYPES,
    "Blood type must be one of A+, A-, B+, B-, AB+, AB-, O+, O-",
);

const workEmailField = z
    .string()
    .trim()
    .max(254)
    .refine(
        (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
        "Enter a valid email address.",
    );
const contactNumberField = z
    .string()
    .trim()
    .max(40)
    .refine(
        (value) =>
            /^\+?[\d ()-]+$/.test(value) &&
            /^\d{7,15}$/.test(value.replace(/\D/g, "")),
        "Enter a valid contact number.",
    );

// Update only the employee's link; never mutate a shared Contact record.
// Multiple existing values of the same type need explicit contact management.
async function employeeContactPatch(
    tx: Prisma.TransactionClient,
    employee_UUID: string,
    type: "Email" | "Phone",
    value: string | null | undefined,
) {
    if (value === undefined) return;
    const links = await tx.employeeContact.findMany({
        where: { employee_UUID, contact: { contact_type: type } },
        include: { contact: true },
    });
    if (links.length === 0 && value === null) return;
    if (links.length === 1 && links[0].contact.contact_value === value) return;
    if (links.length > 1) {
        if (
            value !== null &&
            links.some((link) => link.contact.contact_value === value)
        )
            return;
        throw new HttpError(
            409,
            `Multiple ${type === "Email" ? "email addresses" : "phone numbers"} are recorded. Resolve the existing contacts before replacing them.`,
        );
    }
    if (value !== null) {
        const contact = await tx.contact.upsert({
            where: {
                contact_type_contact_value: {
                    contact_type: type,
                    contact_value: value,
                },
            },
            create: { contact_type: type, contact_value: value },
            update: {},
            select: { contact_UUID: true },
        });
        await tx.employeeContact.upsert({
            where: {
                employee_UUID_contact_UUID: {
                    employee_UUID,
                    contact_UUID: contact.contact_UUID,
                },
            },
            create: { employee_UUID, contact_UUID: contact.contact_UUID },
            update: {},
        });
    }
    if (links.length === 1) {
        await tx.employeeContact.delete({
            where: {
                employee_UUID_contact_UUID: {
                    employee_UUID,
                    contact_UUID: links[0].contact_UUID,
                },
            },
        });
    }
}

const employeeFields = {
    // Stored upper-case, e.g. "SA-0042".
    emp_number: z
        .string("Employee number must be text")
        .trim()
        .toUpperCase()
        .max(20, "Employee number must be at most 20 characters")
        .regex(/^SA-\d{4,}$/, "Employee number must look like SA-0001"),
    f_name: textField("First name", 100),
    m_name: textField("Middle name", 100),
    l_name: textField("Last name", 100),
    suffix: textField("Suffix", 20),
    date_of_birth: dateField("Date of birth").refine(
        (value) => value <= personnel_today(),
        "Date of birth cannot be in the future",
    ),
    sex: z.enum(["Male", "Female"], "Sex must be Male or Female"),
    blood_type: bloodTypeField,
    photo: textField("Photo", 500),
    date_hired: dateField("Date hired"),
    department: textField("Department", 100),
    record_status: z.enum(
        ["Active", "Inactive"],
        "Record status must be Active or Inactive",
    ),
    supervisor_emp_UUID: uuidField("supervisor_emp_UUID"),
    base_UUID: uuidField("base_UUID"),
    emp_status_UUID: uuidField("emp_status_UUID"),
    position_UUID: uuidField("position_UUID"),
    personnel_category_UUID: uuidField("personnel_category_UUID"),
};

// Detail used by list, single, create and update, so every endpoint returns
// the same shape.
const employeeInclude = {
    base: true,
    employment_status: true,
    personnel_category: true,
    position: { select: { position_UUID: true, position_name: true } },
    supervisor: { select: employeeSummarySelect },
    contacts: { include: { contact: true } },
    licenses: { include: { license_type: true } },
} satisfies Prisma.EmployeeInclude;

type EmployeeWithRelations = Prisma.EmployeeGetPayload<{
    include: typeof employeeInclude;
}>;

const day = (value: Date) => value.toISOString().slice(0, 10);

function toEmployeeResponse(employee: EmployeeWithRelations) {
    const { personnel_category, ...rest } = employee;
    const photo_filename = imageFilenameFromUrl("profile", employee.photo);
    return {
        ...rest,
        photo: photo_filename
            ? getImageUrl("profile", photo_filename)
            : employee.photo,
        // DATE columns are sent as "YYYY-MM-DD", the same format they are accepted in.
        date_of_birth: day(employee.date_of_birth),
        date_hired: day(employee.date_hired),
        // personnel_category is a lookup table. The category name keeps being
        // returned under the same field; personnel_category_UUID is included too.
        personnel_category: personnel_category.category_name,
    };
}

async function findEmployeeOr404(emp_UUID: string) {
    const employee = await prisma.employee.findUnique({
        where: { emp_UUID },
        include: employeeInclude,
    });
    if (!employee) throw new HttpError(404, "Employee not found");
    return employee;
}

// Cross-field rule (also enforced by the database): hired on or after birth.
function dateIssues(
    date_of_birth: string,
    date_hired: string,
    minimum: number,
): RuleIssue[] {
    const issues: RuleIssue[] = [];
    const current_age = personnel_age(date_of_birth, personnel_today());
    if (current_age === null || current_age < minimum) {
        issues.push({
            field: "date_of_birth",
            message: `Personnel in this category must be at least ${minimum} years old`,
        });
    }
    if (date_hired < date_of_birth) {
        issues.push({
            field: "date_hired",
            message: "Date hired cannot be before the date of birth",
        });
    } else if ((personnel_age(date_of_birth, date_hired) ?? -1) < minimum) {
        issues.push({
            field: "date_hired",
            message: `Must be at least ${minimum} years old on the hiring date`,
        });
    }
    return issues;
}

// Resolve lookup names from authoritative database records, never from client labels.
async function employmentMinimumAge(category_id: string, position_id: string) {
    const [category, position] = await Promise.all([
        prisma.personnelCategory.findUnique({
            where: { personnel_category_UUID: category_id },
            select: { category_name: true },
        }),
        prisma.position.findUnique({
            where: { position_UUID: position_id },
            select: { position_name: true },
        }),
    ]);
    return minimum_personnel_age(
        category?.category_name,
        position?.position_name,
    );
}

interface References {
    base_UUID?: string;
    emp_status_UUID?: string;
    position_UUID?: string;
    personnel_category_UUID?: string;
    supervisor_emp_UUID?: string | null;
}

// Every referenced record must exist (404) and, where it can be switched off,
// be active (400). Only IDs that are being set are checked, so an unchanged
// reference to a base or position that was deactivated later does not block
// unrelated edits.
async function assertReferences(refs: References, selfId?: string) {
    if (refs.base_UUID) {
        const base = await prisma.base.findUnique({
            where: { base_UUID: refs.base_UUID },
            select: { base_status: true },
        });
        if (!base) throw new HttpError(404, "Base not found");
        if (base.base_status !== "Active") {
            throw new HttpError(400, "Base is not active");
        }
    }

    if (refs.emp_status_UUID) {
        const status = await prisma.employmentStatus.findUnique({
            where: { emp_status_UUID: refs.emp_status_UUID },
            select: { emp_status_UUID: true },
        });
        if (!status) throw new HttpError(404, "Employment status not found");
    }

    if (refs.personnel_category_UUID) {
        const category = await prisma.personnelCategory.findUnique({
            where: { personnel_category_UUID: refs.personnel_category_UUID },
            select: { personnel_category_UUID: true, is_active: true },
        });
        if (!category) throw new HttpError(404, "Personnel category not found");
        if (!category.is_active)
            throw new HttpError(409, "Personnel category is disabled");
    }

    if (refs.position_UUID) {
        const position = await prisma.position.findUnique({
            where: { position_UUID: refs.position_UUID },
            select: { is_active: true },
        });
        if (!position) throw new HttpError(404, "Position not found");
        if (!position.is_active) {
            throw new HttpError(400, "Position is not active");
        }
    }

    if (refs.supervisor_emp_UUID) {
        const supervisorId = refs.supervisor_emp_UUID;
        if (selfId && supervisorId === selfId) {
            throw new HttpError(
                400,
                "An employee cannot be their own supervisor",
            );
        }

        const supervisor = await prisma.employee.findUnique({
            where: { emp_UUID: supervisorId },
            select: { record_status: true },
        });
        if (!supervisor) throw new HttpError(404, "Supervisor not found");
        if (supervisor.record_status !== "Active") {
            throw new HttpError(400, "Supervisor is not an active employee");
        }

        // Walk up the reporting line: it must never lead back to this employee.
        if (selfId) {
            const seen = new Set<string>();
            let cursor: string | null = supervisorId;
            while (cursor && !seen.has(cursor)) {
                if (cursor === selfId) {
                    throw new HttpError(
                        400,
                        "This supervisor assignment would create a reporting loop",
                    );
                }
                seen.add(cursor);
                const row: { supervisor_emp_UUID: string | null } | null =
                    await prisma.employee.findUnique({
                        where: { emp_UUID: cursor },
                        select: { supervisor_emp_UUID: true },
                    });
                cursor = row?.supervisor_emp_UUID ?? null;
            }
        }
    }
}

// Duplicate rules (409):
//   1. the employee number is already used (case-insensitive)
//   2. someone with the same first name, last name and date of birth exists
// `excludeId` is the record being updated, so it never conflicts with itself.
async function assertNoDuplicate(
    check: {
        emp_number?: string;
        f_name?: string;
        l_name?: string;
        date_of_birth?: string;
    },
    excludeId?: string,
) {
    const notSelf = excludeId ? { NOT: { emp_UUID: excludeId } } : {};

    if (check.emp_number !== undefined) {
        const sameNumber = await prisma.employee.findFirst({
            where: {
                emp_number: { equals: check.emp_number, mode: "insensitive" },
                ...notSelf,
            },
            select: { emp_UUID: true },
        });
        if (sameNumber) {
            throw new HttpError(409, "Employee number already exists");
        }
    }

    if (
        check.f_name !== undefined &&
        check.l_name !== undefined &&
        check.date_of_birth !== undefined
    ) {
        const sameIdentity = await prisma.employee.findFirst({
            where: {
                f_name: { equals: check.f_name, mode: "insensitive" },
                l_name: { equals: check.l_name, mode: "insensitive" },
                date_of_birth: toDbDate(check.date_of_birth),
                ...notSelf,
            },
            select: { emp_UUID: true, emp_number: true },
        });
        if (sameIdentity) {
            throw new HttpError(
                409,
                "An employee with the same name and date of birth already exists",
                {
                    emp_UUID: sameIdentity.emp_UUID,
                    emp_number: sameIdentity.emp_number,
                },
            );
        }
    }
}

// -----------------------------------------------------------------------------
// BE-26: CREATE
//   POST /api/personnel/employees

export const createEmployeeSchema = z
    .object({
        emp_number: employeeFields.emp_number.optional(),
        work_email: workEmailField.nullish(),
        contact_number: contactNumberField.nullish(),
        f_name: employeeFields.f_name,
        m_name: employeeFields.m_name.nullish(),
        l_name: employeeFields.l_name,
        suffix: employeeFields.suffix.nullish(),
        date_of_birth: employeeFields.date_of_birth,
        sex: employeeFields.sex,
        blood_type: employeeFields.blood_type.nullish(),
        photo: employeeFields.photo.nullish(),
        date_hired: employeeFields.date_hired,
        department: employeeFields.department,
        record_status: employeeFields.record_status.default("Active"),
        supervisor_emp_UUID: employeeFields.supervisor_emp_UUID.nullish(),
        base_UUID: employeeFields.base_UUID,
        emp_status_UUID: employeeFields.emp_status_UUID,
        position_UUID: employeeFields.position_UUID,
        personnel_category_UUID: employeeFields.personnel_category_UUID,
    })
    .strict();
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export async function createEmployee(
    input: CreateEmployeeInput,
    actor_emp_UUID: string,
    photo?: Express.Multer.File,
    can_create_department = false,
) {
    let persisted = false;
    try {
        if (photo) assertImageFile(photo);
        throwIfIssues(
            dateIssues(
                input.date_of_birth,
                input.date_hired,
                await employmentMinimumAge(
                    input.personnel_category_UUID,
                    input.position_UUID,
                ),
            ),
        );

        await assertNoDuplicate(input);
        await assertReferences(input);
        await assertReferenceOptionEnabled("departments", input.department);

        const created = await transactionWithRetry(async (tx) => {
            const department = await resolve_department(
                tx,
                input.department,
                can_create_department,
            );
            await tx.$executeRaw`LOCK TABLE "employee" IN SHARE ROW EXCLUSIVE MODE`;
            const emp_number =
                input.emp_number ??
                nextEmployeeNumber(
                    (
                        await tx.employee.findMany({
                            select: { emp_number: true },
                        })
                    ).map((row) => row.emp_number),
                );
            const employee = await tx.employee.create({
                data: {
                    emp_number,
                    f_name: input.f_name,
                    m_name: input.m_name ?? null,
                    l_name: input.l_name,
                    suffix: input.suffix ?? null,
                    date_of_birth: toDbDate(input.date_of_birth),
                    sex: input.sex,
                    blood_type: input.blood_type ?? null,
                    photo: photo?.filename ?? input.photo ?? null,
                    date_hired: toDbDate(input.date_hired),
                    department,
                    record_status: input.record_status,
                    supervisor_emp_UUID: input.supervisor_emp_UUID ?? null,
                    base_UUID: input.base_UUID,
                    emp_status_UUID: input.emp_status_UUID,
                    position_UUID: input.position_UUID,
                    personnel_category_UUID: input.personnel_category_UUID,
                    created_by: actor_emp_UUID,
                    updated_by: actor_emp_UUID,
                },
                select: { emp_UUID: true },
            });
            await employeeContactPatch(
                tx,
                employee.emp_UUID,
                "Email",
                input.work_email,
            );
            await employeeContactPatch(
                tx,
                employee.emp_UUID,
                "Phone",
                input.contact_number,
            );
            return employee;
        });
        persisted = true;

        // Same response shape as GET.
        return toEmployeeResponse(await findEmployeeOr404(created.emp_UUID));
    } catch (error) {
        if (!persisted) discardUploadedImage(photo);
        throw error;
    }
}

// -----------------------------------------------------------------------------
// BE-27: RETRIEVE
//   GET /api/personnel/employees              (list, optional filters and paging)
//   GET /api/personnel/employees/:emp_UUID    (single)

export const listEmployeesQuerySchema = z.object({
    record_status: z
        .enum(
            ["Active", "Inactive"],
            "record_status must be Active or Inactive",
        )
        .optional(),
    personnel_category_UUID: uuidField("personnel_category_UUID").optional(),
    base_UUID: uuidField("base_UUID").optional(),
    // Case-insensitive partial match on employee number or name. Several words
    // must each match something ("adrian reyes").
    q: z
        .string()
        .trim()
        .max(100, "q must be at most 100 characters")
        .optional(),
    // Without a limit every matching record is returned, as before.
    limit: z.coerce
        .number("limit must be a number")
        .int("limit must be a whole number")
        .min(1, "limit must be at least 1")
        .max(200, "limit must be at most 200")
        .optional(),
    offset: z.coerce
        .number("offset must be a number")
        .int("offset must be a whole number")
        .min(0, "offset cannot be negative")
        .default(0),
});
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;

// QueryBuilder-powered list with unified filter/sort/search/paging (BE-40)
export const listEmployeesQuerySchemaV2 = buildListQuerySchema({
    allowedSortFields: [
        "emp_number",
        "f_name",
        "l_name",
        "created_at",
        "updated_at",
    ],
    defaultSortField: "emp_number",
    searchFields: ["emp_number", "f_name", "m_name", "l_name"],
    requireAllSearchTokens: true,
    extraFields: {
        record_status: z.enum(["Active", "Inactive"]).optional(),
        personnel_category_UUID: uuidField(
            "personnel_category_UUID",
        ).optional(),
        base_UUID: uuidField("base_UUID").optional(),
    },
});

export type ListEmployeesQueryV2 = z.infer<typeof listEmployeesQuerySchemaV2>;

export async function listEmployees(query: ListEmployeesQuery) {
    const tokens = (query.q ?? "").split(/\s+/).filter(Boolean);

    const where: Prisma.EmployeeWhereInput = {
        record_status: query.record_status,
        personnel_category_UUID: query.personnel_category_UUID,
        base_UUID: query.base_UUID,
        ...(tokens.length > 0 && {
            AND: tokens.map((token) => ({
                OR: [
                    {
                        emp_number: {
                            contains: token,
                            mode: "insensitive" as const,
                        },
                    },
                    {
                        f_name: {
                            contains: token,
                            mode: "insensitive" as const,
                        },
                    },
                    {
                        m_name: {
                            contains: token,
                            mode: "insensitive" as const,
                        },
                    },
                    {
                        l_name: {
                            contains: token,
                            mode: "insensitive" as const,
                        },
                    },
                ],
            })),
        }),
    };

    const [total, employees] = await prisma.$transaction([
        prisma.employee.count({ where }),
        prisma.employee.findMany({
            where,
            orderBy: { emp_number: "asc" },
            include: employeeInclude,
            skip: query.offset,
            take: query.limit,
        }),
    ]);

    return { total, records: employees.map(toEmployeeResponse) };
}

export async function listEmployeesWithQuery(query: ListEmployeesQueryV2) {
    type EmployeeWithRelations = Prisma.EmployeeGetPayload<{
        include: typeof employeeInclude;
    }>;

    const builder = createQuery<EmployeeWithRelations>({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        model: prisma.employee as any,
        include: employeeInclude,
        search: {
            fields: ["emp_number", "f_name", "m_name", "l_name"],
            requireAllTokens: true,
        },
        sort: {
            allowedFields: [
                "emp_number",
                "f_name",
                "l_name",
                "created_at",
                "updated_at",
            ],
            defaultField: "emp_number",
        },
    });

    if (query.record_status)
        builder.filter("record_status", "eq", query.record_status);
    if (query.personnel_category_UUID)
        builder.filter(
            "personnel_category_UUID",
            "eq",
            query.personnel_category_UUID,
        );
    if (query.base_UUID) builder.filter("base_UUID", "eq", query.base_UUID);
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
        records: result.records.map(toEmployeeResponse),
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
    };
}

// A nonexistent ID gives a 404, not a crash.
export async function getEmployee(emp_UUID: string) {
    return toEmployeeResponse(await findEmployeeOr404(emp_UUID));
}

// -----------------------------------------------------------------------------
// BE-28: UPDATE
//   PATCH /api/personnel/employees/:emp_UUID
//   Any subset of the fields. Unsent fields stay as they are; null clears the
//   optional ones (middle name, suffix, blood type, photo, supervisor).

export const updateEmployeeSchema = z
    .object({
        emp_number: employeeFields.emp_number,
        work_email: workEmailField.nullable(),
        contact_number: contactNumberField.nullable(),
        f_name: employeeFields.f_name,
        m_name: employeeFields.m_name.nullable(),
        l_name: employeeFields.l_name,
        suffix: employeeFields.suffix.nullable(),
        date_of_birth: employeeFields.date_of_birth,
        sex: employeeFields.sex,
        blood_type: employeeFields.blood_type.nullable(),
        photo: employeeFields.photo.nullable(),
        date_hired: employeeFields.date_hired,
        department: employeeFields.department,
        record_status: employeeFields.record_status,
        supervisor_emp_UUID: employeeFields.supervisor_emp_UUID.nullable(),
        base_UUID: employeeFields.base_UUID,
        emp_status_UUID: employeeFields.emp_status_UUID,
        position_UUID: employeeFields.position_UUID,
        personnel_category_UUID: employeeFields.personnel_category_UUID,
    })
    .partial()
    .strict()
    .refine(
        (input) => Object.values(input).some((value) => value !== undefined),
        "At least one field must be provided",
    );
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

const DATE_KEYS = ["date_of_birth", "date_hired"] as const;

export async function updateEmployee(
    emp_UUID: string,
    input: UpdateEmployeeInput,
    actor_emp_UUID: string,
    photo?: Express.Multer.File,
    can_create_department = false,
) {
    let persisted = false;
    try {
        if (photo) assertImageFile(photo);
        const existing = await findEmployeeOr404(emp_UUID);

        // The current values in the same form the API accepts them in.
        const current: Record<string, unknown> = {
            ...existing,
            date_of_birth: day(existing.date_of_birth),
            date_hired: day(existing.date_hired),
        };

        // Only fields that were sent AND differ from what is stored.
        const { work_email, contact_number, ...employee_input } = input;
        const changes: Omit<
            UpdateEmployeeInput,
            "work_email" | "contact_number"
        > = {};
        for (const key of Object.keys(
            employee_input,
        ) as (keyof typeof employee_input)[]) {
            if (
                employee_input[key] !== undefined &&
                employee_input[key] !== current[key]
            ) {
                Object.assign(changes, { [key]: employee_input[key] });
            }
        }
        if (photo) changes.photo = photo.filename;

        // Nothing to change: leave the record, and its audit columns, untouched.
        if (
            Object.keys(changes).length === 0 &&
            work_email === undefined &&
            contact_number === undefined
        ) {
            return toEmployeeResponse(existing);
        }

        // The final dates (changed or not) must still make sense together.
        throwIfIssues(
            dateIssues(
                changes.date_of_birth ?? day(existing.date_of_birth),
                changes.date_hired ?? day(existing.date_hired),
                await employmentMinimumAge(
                    changes.personnel_category_UUID ??
                        existing.personnel_category_UUID,
                    changes.position_UUID ?? existing.position_UUID,
                ),
            ),
        );

        // Deactivating yourself would lock you out of the system.
        if (
            changes.record_status === "Inactive" &&
            emp_UUID === actor_emp_UUID
        ) {
            throw new HttpError(400, "You cannot deactivate your own record");
        }

        // Duplicate checks run on the final name and birth date when any of them changes.
        const identityChanged =
            changes.f_name !== undefined ||
            changes.l_name !== undefined ||
            changes.date_of_birth !== undefined;
        await assertNoDuplicate(
            {
                emp_number: changes.emp_number,
                ...(identityChanged
                    ? {
                          f_name: changes.f_name ?? existing.f_name,
                          l_name: changes.l_name ?? existing.l_name,
                          date_of_birth:
                              changes.date_of_birth ??
                              day(existing.date_of_birth),
                      }
                    : {}),
            },
            emp_UUID,
        );

        await assertReferences(changes, emp_UUID);
        if (changes.department !== undefined)
            await assertReferenceOptionEnabled(
                "departments",
                changes.department,
            );

        const data: Prisma.EmployeeUncheckedUpdateInput = {
            ...changes,
            updated_by: actor_emp_UUID,
        };
        for (const key of DATE_KEYS) {
            const value = changes[key];
            if (value !== undefined) data[key] = toDbDate(value);
        }

        await transactionWithRetry(async (tx) => {
            const updateData = { ...data };
            if (changes.department !== undefined) {
                updateData.department = await resolve_department(
                    tx,
                    changes.department,
                    can_create_department,
                );
            }
            const result = await tx.employee.updateMany({
                where: { emp_UUID, updated_at: existing.updated_at },
                data: updateData,
            });
            assertOptimisticLock(result, "employee");
            await employeeContactPatch(tx, emp_UUID, "Email", work_email);
            await employeeContactPatch(tx, emp_UUID, "Phone", contact_number);
        });
        persisted = true;

        return toEmployeeResponse(await findEmployeeOr404(emp_UUID));
    } catch (error) {
        if (!persisted) discardUploadedImage(photo);
        throw error;
    }
}

export async function saveEmployeePhoto(
    emp_UUID: string,
    photo: Express.Multer.File | undefined,
) {
    let previous_filename: string | null;
    try {
        assertImageFile(photo);
        const existing = await prisma.employee.findUnique({
            where: { emp_UUID },
            select: { photo: true, updated_at: true },
        });
        if (!existing) throw new HttpError(404, "Employee not found");

        const count = await transactionWithRetry(async (tx) => {
            return tx.employee.updateMany({
                where: { emp_UUID, updated_at: existing.updated_at },
                data: { photo: photo.filename },
            });
        });
        assertOptimisticLock(count, "employee");

        previous_filename = imageFilenameFromUrl("profile", existing.photo);
    } catch (error) {
        discardUploadedImage(photo);
        throw error;
    }

    if (previous_filename) deleteImage("profile", previous_filename);
    return getEmployee(emp_UUID);
}

export async function deleteEmployeePhoto(emp_UUID: string) {
    const existing = await prisma.employee.findUnique({
        where: { emp_UUID },
        select: { photo: true, updated_at: true },
    });
    if (!existing) throw new HttpError(404, "Employee not found");
    if (!existing.photo) throw new HttpError(404, "No photo for this employee");

    const count = await transactionWithRetry(async (tx) => {
        return tx.employee.updateMany({
            where: { emp_UUID, updated_at: existing.updated_at },
            data: { photo: null },
        });
    });
    assertOptimisticLock(count, "employee");

    const filename = imageFilenameFromUrl("profile", existing.photo);
    if (filename) deleteImage("profile", filename);
    return { deleted: true };
}

// -----------------------------------------------------------------------------
// LICENSES

export async function listExpiringLicenses(days: number) {
    const limit = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return await prisma.employeeLicense.findMany({
        where: { expiry_date: { not: null, lte: limit } },
        orderBy: { expiry_date: "asc" },
        include: {
            license_type: true,
            employee: {
                select: { emp_number: true, f_name: true, l_name: true },
            },
        },
    });
}

// License CRUD

const licenseInclude = {
    license_type: true,
    renewal_status: true,
} satisfies Prisma.EmployeeLicenseInclude;

type LicenseWithRelations = Prisma.EmployeeLicenseGetPayload<{
    include: typeof licenseInclude;
}>;

function toLicenseResponse(license: LicenseWithRelations) {
    return {
        emp_license_UUID: license.emp_license_UUID,
        emp_UUID: license.emp_UUID,
        license_type_UUID: license.license_type_UUID,
        license_type_name: license.license_type.license_type_name,
        renewal_status_UUID: license.renewal_status_UUID,
        renewal_status_name: license.renewal_status?.status_name ?? null,
        license_number: license.license_number,
        issuing_authority: license.issuing_authority,
        date_issued: license.date_issued.toISOString().slice(0, 10),
        expiry_date: license.expiry_date?.toISOString().slice(0, 10) ?? null,
        remarks: license.remarks,
        created_at: license.created_at,
        updated_at: license.updated_at,
    };
}

const licenseFields = {
    license_type_UUID: uuidField("license_type_UUID"),
    renewal_status_UUID: uuidField("renewal_status_UUID"),
    license_number: z
        .string()
        .min(1, "License number is required")
        .max(100, "License number must be at most 100 characters"),
    issuing_authority: z
        .string()
        .min(1, "Issuing authority is required")
        .max(200, "Issuing authority must be at most 200 characters"),
    date_issued: dateField("date_issued"),
    expiry_date: dateField("expiry_date").nullable().optional(),
    remarks: z
        .string()
        .max(1000, "Remarks must be at most 1000 characters")
        .nullable()
        .optional(),
};

export const createLicenseSchema = z
    .object({
        emp_UUID: uuidField("emp_UUID"),
        ...licenseFields,
    })
    .strict();

export type CreateLicenseInput = z.infer<typeof createLicenseSchema>;

export const updateLicenseSchema = z
    .object({
        ...licenseFields,
    })
    .partial()
    .strict()
    .refine(
        (input) => Object.values(input).some((value) => value !== undefined),
        "At least one field must be provided",
    );

export type UpdateLicenseInput = z.infer<typeof updateLicenseSchema>;

async function findLicenseOr404(emp_license_UUID: string) {
    const license = await prisma.employeeLicense.findUnique({
        where: { emp_license_UUID },
        include: licenseInclude,
    });
    if (!license) throw new HttpError(404, "License not found");
    return license;
}

async function assertLicenseReferences(input: {
    license_type_UUID?: string;
    renewal_status_UUID?: string;
}) {
    if (input.license_type_UUID) {
        const type = await prisma.licenseType.findUnique({
            where: { license_type_UUID: input.license_type_UUID },
            select: { license_type_UUID: true, is_active: true },
        });
        if (!type) throw new HttpError(404, "License type not found");
        if (!type.is_active)
            throw new HttpError(409, "License type is disabled");
    }
    if (input.renewal_status_UUID) {
        const status = await prisma.renewalStatus.findUnique({
            where: { renewal_status_UUID: input.renewal_status_UUID },
            select: { renewal_status_UUID: true },
        });
        if (!status) throw new HttpError(404, "Renewal status not found");
    }
}

// POST /api/personnel/employees/:emp_UUID/licenses
export async function createLicense(
    emp_UUID: string,
    input: CreateLicenseInput,
    _actor_emp_UUID: string,
) {
    await assertEmployeeExistsOr404(emp_UUID);
    await assertLicenseReferences(input);

    // Check duplicate: same employee, license type, and license number
    const existing = await prisma.employeeLicense.findFirst({
        where: {
            emp_UUID,
            license_type_UUID: input.license_type_UUID,
            license_number: input.license_number,
        },
        select: { emp_license_UUID: true },
    });
    if (existing)
        throw new HttpError(
            409,
            "License with this number already exists for this employee and type",
        );

    const created = await prisma.employeeLicense.create({
        data: {
            emp_UUID,
            license_type_UUID: input.license_type_UUID,
            renewal_status_UUID: input.renewal_status_UUID,
            license_number: input.license_number,
            issuing_authority: input.issuing_authority,
            date_issued: toDbDate(input.date_issued),
            expiry_date: input.expiry_date ? toDbDate(input.expiry_date) : null,
            remarks: input.remarks ?? null,
        },
        include: licenseInclude,
    });

    return toLicenseResponse(created);
}

// GET /api/personnel/employees/:emp_UUID/licenses
export async function listLicenses(emp_UUID: string) {
    await assertEmployeeExistsOr404(emp_UUID);

    const licenses = await prisma.employeeLicense.findMany({
        where: { emp_UUID },
        orderBy: { date_issued: "desc" },
        include: licenseInclude,
    });

    return licenses.map(toLicenseResponse);
}

// GET /api/personnel/licenses/:emp_license_UUID
export async function getLicense(emp_license_UUID: string) {
    return toLicenseResponse(await findLicenseOr404(emp_license_UUID));
}

// PATCH /api/personnel/licenses/:emp_license_UUID
export async function updateLicense(
    emp_license_UUID: string,
    input: UpdateLicenseInput,
    _actor_emp_UUID: string,
) {
    const existing = await findLicenseOr404(emp_license_UUID);

    // Check references if changed
    if (input.license_type_UUID || input.renewal_status_UUID) {
        await assertLicenseReferences({
            license_type_UUID:
                input.license_type_UUID !== existing.license_type_UUID
                    ? input.license_type_UUID
                    : undefined,
            renewal_status_UUID:
                input.renewal_status_UUID !== existing.renewal_status_UUID
                    ? input.renewal_status_UUID
                    : undefined,
        });
    }

    // Check duplicate if license_number or license_type_UUID changed
    if (
        input.license_number !== undefined ||
        input.license_type_UUID !== undefined
    ) {
        const checkType = input.license_type_UUID ?? existing.license_type_UUID;
        const checkNumber = input.license_number ?? existing.license_number;
        const duplicate = await prisma.employeeLicense.findFirst({
            where: {
                emp_UUID: existing.emp_UUID,
                license_type_UUID: checkType,
                license_number: checkNumber,
                NOT: { emp_license_UUID },
            },
            select: { emp_license_UUID: true },
        });
        if (duplicate)
            throw new HttpError(
                409,
                "License with this number already exists for this employee and type",
            );
    }

    const data: Prisma.EmployeeLicenseUncheckedUpdateInput = {};
    // Handle each field individually for proper type narrowing
    if (input.date_issued !== undefined) {
        data.date_issued = toDbDate(input.date_issued);
    }
    if (input.expiry_date !== undefined) {
        data.expiry_date =
            input.expiry_date === null ? null : toDbDate(input.expiry_date);
    }
    if (input.license_type_UUID !== undefined)
        data.license_type_UUID = input.license_type_UUID;
    if (input.renewal_status_UUID !== undefined)
        data.renewal_status_UUID = input.renewal_status_UUID;
    if (input.license_number !== undefined)
        data.license_number = input.license_number;
    if (input.issuing_authority !== undefined)
        data.issuing_authority = input.issuing_authority;
    if (input.remarks !== undefined) data.remarks = input.remarks;

    if (Object.keys(data).length === 0) {
        return toLicenseResponse(existing);
    }

    const updated = await prisma.employeeLicense.update({
        where: { emp_license_UUID },
        data,
        include: licenseInclude,
    });

    return toLicenseResponse(updated);
}

// DELETE /api/personnel/licenses/:emp_license_UUID
export async function deleteLicense(
    emp_license_UUID: string,
    _actor_emp_UUID: string,
) {
    await findLicenseOr404(emp_license_UUID);
    await prisma.employeeLicense.delete({ where: { emp_license_UUID } });
    return { deleted: true };
}

// Helper to check employee exists and is active
async function assertEmployeeExistsOr404(emp_UUID: string) {
    const employee = await prisma.employee.findUnique({
        where: { emp_UUID },
        select: { emp_UUID: true, record_status: true },
    });
    if (!employee) throw new HttpError(404, "Employee not found");
    if (employee.record_status !== "Active")
        throw new HttpError(400, "Employee is not active");
}
