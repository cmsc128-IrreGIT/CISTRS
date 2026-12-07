import { z, type ZodType } from "zod";
import { HttpError } from "./httpError.js";
import { buildListQuerySchema } from "./query.js";

// Re-export query layer (BE-40)
export * from "./query.js";

// =============================================================================
// Centralized Validation Layer (BE-37)
// =============================================================================

// Validate request data against a Zod schema. Throws a 400 with field-level details.
export function parseOrThrow<T>(schema: ZodType<T>, data: unknown): T {
    const result = schema.safeParse(data);
    if (!result.success) {
        throw new HttpError(
            400,
            "Validation failed",
            result.error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message,
                code: issue.code,
            })),
        );
    }
    return result.data;
}

// Validate a UUID taken from the URL (for example :part_UUID).
// A malformed ID gives a clean 400 instead of a database error (500).
export function parseUuid(value: unknown, label = "ID"): string {
    const result = z.string().uuid().safeParse(value);
    if (!result.success) throw new HttpError(400, `Invalid ${label}`);
    return result.data;
}

// -----------------------------------------------------------------------------
// Reusable Field Rules
// -----------------------------------------------------------------------------

const INT_MAX = 2_147_483_647;

// Non-negative DECIMAL with at most 2 decimal places and an upper bound
// (DECIMAL(10,2) -> 99_999_999.99, DECIMAL(6,2) -> 9_999.99).
export const decimalField = (label: string, max = 99_999_999.99) =>
    z
        .number(`${label} must be a number`)
        .min(0, `${label} cannot be negative`)
        .max(max, `${label} is too large`)
        .refine(
            (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
            `${label} can have at most 2 decimal places`,
        );

// Required, non-blank text with a length cap.
export const textField = (label: string, max: number) =>
    z
        .string(`${label} must be text`)
        .trim()
        .min(1, `${label} is required`)
        .max(max, `${label} must be at most ${max} characters`);

// Optional text field that can be null or omitted.
export const optionalTextField = (label: string, max: number) =>
    z
        .string(`${label} must be text`)
        .trim()
        .max(max, `${label} must be at most ${max} characters`)
        .nullable()
        .optional();

// Whole number with optional min/max.
export const quantityField = (label: string, min = 0, max = INT_MAX) =>
    z
        .number(`${label} must be a number`)
        .int(`${label} must be a whole number`)
        .min(min, `${label} must be at least ${min}`)
        .max(max, `${label} is too large`);

// Calendar date as "YYYY-MM-DD". Impossible dates (2026-02-30) are rejected.
export const dateField = (label: string) =>
    z.iso.date(`${label} must be a valid date (YYYY-MM-DD)`);

// Optional date field.
export const optionalDateField = (label: string) =>
    dateField(label).nullable().optional();

// Timestamp with an explicit zone.
export const dateTimeField = (label: string) =>
    z.iso.datetime({
        offset: true,
        error: `${label} must be a valid timestamp with a time zone (e.g. 2026-10-15T01:00:00Z)`,
    });

// UUID field with custom label.
export const uuidField = (label: string) =>
    z.string(`${label} must be text`).uuid(`${label} must be a valid UUID`);

// Array of UUIDs with duplicate prevention.
export const uuidListField = (label: string) =>
    z
        .array(uuidField(label))
        .refine(
            (values) =>
                new Set(values.map((value) => value.toLowerCase())).size ===
                values.length,
            `${label} cannot contain duplicates`,
        )
        .optional();

// Paging fields for list endpoints.
export const pagingFields = {
    limit: z.coerce
        .number("limit must be a number")
        .int("limit must be a whole number")
        .min(1, "limit must be at least 1")
        .max(200, "limit must be at most 200")
        .default(50),
    offset: z.coerce
        .number("offset must be a number")
        .int("offset must be a whole number")
        .min(0, "offset cannot be negative")
        .default(0),
};

// Sort fields for list endpoints.
export const sortFields = (allowedFields: string[], defaultField: string) => ({
    sort_by: z
        .enum(allowedFields as [string, ...string[]])
        .default(defaultField),
    sort_order: z.enum(["asc", "desc"]).default("asc"),
});

// -----------------------------------------------------------------------------
// Cross-Field Validation Helpers
// -----------------------------------------------------------------------------

export interface RuleIssue {
    field: string;
    message: string;
    code?: string;
}

// Rejects with a 400 in the same { field, message } shape as schema errors.
export function throwIfIssues(issues: RuleIssue[]) {
    if (issues.length > 0) {
        throw new HttpError(400, "Validation failed", issues);
    }
}

// Validate that referenced records exist. Throws 404 with field context.
export async function assertReferencesExist(
    checks: Array<{
        field: string;
        uuids: string[];
        findMany: (uuids: string[]) => Promise<Array<{ uuid: string }>>;
        uuidKey: string;
    }>,
) {
    const issues: RuleIssue[] = [];
    for (const check of checks) {
        if (!check.uuids.length) continue;
        const found = await check.findMany(check.uuids);
        const foundSet = new Set(found.map((f) => f.uuid.toLowerCase()));
        const missing = check.uuids.filter(
            (u) => !foundSet.has(u.toLowerCase()),
        );
        if (missing.length > 0) {
            issues.push({
                field: check.field,
                message: `One or more ${check.field} not found`,
                code: "not_found",
            });
        }
    }
    throwIfIssues(issues);
}

// Check for duplicate unique field values before DB insert.
// Returns existing record if found, null otherwise.
export async function checkUnique<T>(
    findUnique: (value: string) => Promise<T | null>,
    field: string,
    value: string,
    label: string,
): Promise<T | null> {
    const existing = await findUnique(value);
    if (existing) {
        throw new HttpError(409, `${label} already exists`, {
            field,
            message: `${label} already exists`,
            code: "duplicate",
        });
    }
    return null;
}

// -----------------------------------------------------------------------------
// Common Schema Builders
// -----------------------------------------------------------------------------

// Standard CRUD schemas that all entities can extend.
export const createBaseSchema = z.object({}).strict();

export const updateBaseSchema = z
    .object({})
    .partial()
    .strict()
    .refine(
        (data) => Object.keys(data).length > 0,
        "Provide at least one field to update",
    );

// Standard list query schema with paging, sorting, and search.
// Uses the unified builder from query.ts (BE-40).
export function listQuerySchema<
    TAllowedFields extends string,
    TSearchFields extends string,
>(
    allowedFields: TAllowedFields[],
    defaultField: TAllowedFields,
    searchFields: TSearchFields[] = [],
) {
    return buildListQuerySchema({
        allowedSortFields: allowedFields,
        defaultSortField: defaultField,
        searchFields,
        requireAllSearchTokens: true,
    });
}

// -----------------------------------------------------------------------------
// Date Helpers (for Prisma DATE columns stored as UTC midnight)
// -----------------------------------------------------------------------------

// "YYYY-MM-DD" -> the Date Prisma stores in a DATE column (UTC midnight).
export function toDbDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

export function fromDbDate(value: Date | null): string | null {
    return value ? value.toISOString().slice(0, 10) : null;
}

// For update input: undefined = leave alone, null = clear, string = set.
export function dateData(value: string | null | undefined) {
    if (value === undefined) return undefined;
    return value === null ? null : toDbDate(value);
}

// Today in YYYY-MM-DD (UTC).
export function todayUtc(): string {
    return new Date().toISOString().slice(0, 10);
}

// Backward-compat alias (some code may import this name)
export type ValidationIssue = RuleIssue;
