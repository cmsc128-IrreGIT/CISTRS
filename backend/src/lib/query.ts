import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";

// =============================================================================
// Centralized Data Retrieval Layer (BE-40)
// =============================================================================

// -----------------------------------------------------------------------------
// Paging & Sorting Constants
// -----------------------------------------------------------------------------

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
export const MAX_OFFSET = 10_000;

// -----------------------------------------------------------------------------
// Filter Operators (DSL)
// -----------------------------------------------------------------------------

export type FilterOperator =
    | "eq"
    | "neq"
    | "in"
    | "nin"
    | "contains"
    | "startsWith"
    | "endsWith"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "between"
    | "isNull"
    | "isNotNull";

export interface FilterCondition<T = unknown> {
    field: string;
    operator: FilterOperator;
    value: T;
}

export type FilterValue =
    | string
    | number
    | boolean
    | Date
    | string[]
    | number[]
    | Date[]
    | { gte?: string | number | Date; lte?: string | number | Date }
    | null;

// -----------------------------------------------------------------------------
// Prisma Where Input Builder
// -----------------------------------------------------------------------------

function buildWhereInput(
    filters: FilterCondition[],
): Prisma.Sql | Record<string, unknown> {
    const conditions: Record<string, unknown> = {};

    for (const filter of filters) {
        const { field, operator, value } = filter;

        // Handle dot notation for nested fields (e.g., "aircraft.registration")
        const keys = field.split(".");
        let current: Record<string, unknown> = conditions;

        for (let i = 0; i < keys.length - 1; i++) {
            const key = keys[i];
            if (!(key in current)) current[key] = {};
            current = current[key] as Record<string, unknown>;
        }

        const leafKey = keys[keys.length - 1];
        const leafValue = value;

        switch (operator) {
            case "eq":
                current[leafKey] = leafValue;
                break;
            case "neq":
                current[leafKey] = { not: leafValue };
                break;
            case "in":
                current[leafKey] = { in: leafValue as unknown[] };
                break;
            case "nin":
                current[leafKey] = { notIn: leafValue as unknown[] };
                break;
            case "contains":
                current[leafKey] = {
                    contains: leafValue as string,
                    mode: "insensitive",
                };
                break;
            case "startsWith":
                current[leafKey] = {
                    startsWith: leafValue as string,
                    mode: "insensitive",
                };
                break;
            case "endsWith":
                current[leafKey] = {
                    endsWith: leafValue as string,
                    mode: "insensitive",
                };
                break;
            case "gt":
                current[leafKey] = { gt: leafValue };
                break;
            case "gte":
                current[leafKey] = { gte: leafValue };
                break;
            case "lt":
                current[leafKey] = { lt: leafValue };
                break;
            case "lte":
                current[leafKey] = { lte: leafValue };
                break;
            case "between": {
                const range = leafValue as { gte?: unknown; lte?: unknown };
                const rangeObj: Record<string, unknown> = {};
                if (range.gte !== undefined) rangeObj.gte = range.gte;
                if (range.lte !== undefined) rangeObj.lte = range.lte;
                current[leafKey] = rangeObj;
                break;
            }
            case "isNull":
                current[leafKey] = null;
                break;
            case "isNotNull":
                current[leafKey] = { not: null };
                break;
        }
    }

    return conditions;
}

// -----------------------------------------------------------------------------
// Search Tokenization (multi-field, multi-token)
// -----------------------------------------------------------------------------

export interface SearchConfig {
    fields: string[];
    /** If true, each token must match at least one field (AND across tokens) */
    requireAllTokens?: boolean;
}

/**
 * Builds a Prisma WHERE clause for multi-field, multi-token search.
 * Example: search="abc def" on fields ["name", "code"] with requireAllTokens=true
 * produces: (name contains "abc" OR code contains "abc") AND (name contains "def" OR code contains "def")
 */
export function buildSearchWhere(
    search: string,
    config: SearchConfig,
): Prisma.Sql | Record<string, unknown> {
    const tokens = search.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return {};

    const { fields, requireAllTokens = true } = config;

    if (requireAllTokens) {
        // AND across tokens: each token must match at least one field
        return {
            AND: tokens.map((token) => ({
                OR: fields.map((field) => ({
                    [field]: { contains: token, mode: "insensitive" as const },
                })),
            })),
        };
    } else {
        // OR across tokens: any token matching any field is enough
        return {
            OR: tokens.flatMap((token) =>
                fields.map((field) => ({
                    [field]: { contains: token, mode: "insensitive" as const },
                })),
            ),
        };
    }
}

// -----------------------------------------------------------------------------
// Sort Builder
// -----------------------------------------------------------------------------

export interface SortConfig {
    /** Allowed field names (for allowlist validation) */
    allowedFields: string[];
    /** Default sort field */
    defaultField: string;
    /** Default sort order */
    defaultOrder?: "asc" | "desc";
}

export function buildSortOrder(
    sortBy: string | undefined,
    sortOrder: "asc" | "desc" | undefined,
    config: SortConfig,
): Record<string, Prisma.SortOrder> {
    const field =
        sortBy && config.allowedFields.includes(sortBy)
            ? sortBy
            : config.defaultField;
    const order = sortOrder === "desc" ? "desc" : "asc";
    return { [field]: order };
}

// -----------------------------------------------------------------------------
// Query Builder (Fluent API)
// -----------------------------------------------------------------------------

export interface PagingParams {
    limit: number;
    offset: number;
}

export interface PagedResult<T> {
    total: number;
    records: T[];
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface QueryOptions<T> {
    /** Prisma model delegate (e.g., prisma.part) */
    model: {
        findMany: (args: Record<string, unknown>) => Promise<T[]>;
        count: (args: Record<string, unknown>) => Promise<number>;
    };
    /** Base where clause (merged with filters) */
    where?: Record<string, unknown>;
    /** Include/select for findMany */
    include?: unknown;
    select?: unknown;
    /** Search configuration */
    search?: SearchConfig;
    /** Sort configuration */
    sort?: SortConfig;
    /** Default ordering when no sort params provided */
    defaultOrderBy?: unknown;
    /** Permission filter function (receives user context, returns additional where) */
    permissionFilter?: (
        context: unknown,
    ) => Record<string, unknown> | Promise<Record<string, unknown>>;
}

export class QueryBuilder<T> {
    private filters: FilterCondition[] = [];
    private searchValue?: string;
    private sortBy?: string;
    private sortOrder?: "asc" | "desc";
    private limit = DEFAULT_PAGE_SIZE;
    private offset = 0;
    private permissionContext?: unknown;

    constructor(private options: QueryOptions<T>) {}

    /** Add a filter condition */
    filter(field: string, operator: FilterOperator, value: FilterValue): this {
        this.filters.push({ field, operator, value });
        return this;
    }

    /** Add equality filter (shorthand) */
    eq(field: string, value: FilterValue): this {
        return this.filter(field, "eq", value);
    }

    /** Add IN filter (shorthand) */
    in(field: string, values: FilterValue[]): this {
        return this.filter(field, "in", values as FilterValue);
    }

    /** Add date range filter (shorthand) */
    between(
        field: string,
        gte: string | number | Date,
        lte: string | number | Date,
    ): this {
        return this.filter(field, "between", { gte, lte });
    }

    /** Add gte filter (shorthand) */
    gte(field: string, value: FilterValue): this {
        return this.filter(field, "gte", value);
    }

    /** Add lte filter (shorthand) */
    lte(field: string, value: FilterValue): this {
        return this.filter(field, "lte", value);
    }

    /** Add null check filter (shorthand) */
    isNull(field: string): this {
        return this.filter(field, "isNull", null);
    }

    /** Add not null check filter (shorthand) */
    isNotNull(field: string): this {
        return this.filter(field, "isNotNull", null);
    }

    /** Set search query */
    search(value: string): this {
        this.searchValue = value;
        return this;
    }

    /** Set sort field and order */
    sort(sortBy: string | undefined, sortOrder: "asc" | "desc" = "asc"): this {
        this.sortBy = sortBy;
        this.sortOrder = sortOrder;
        return this;
    }

    /** Set paging params (validated) */
    page(limit: number, offset: number): this {
        this.limit = Math.min(Math.max(1, limit), MAX_PAGE_SIZE);
        this.offset = Math.max(0, Math.min(offset, MAX_OFFSET));
        return this;
    }

    /** Set paging from page number (1-indexed) and page size */
    paginate(page: number, pageSize = DEFAULT_PAGE_SIZE): this {
        const safePage = Math.max(1, page);
        const safeSize = Math.min(Math.max(1, pageSize), MAX_PAGE_SIZE);
        this.limit = safeSize;
        this.offset = (safePage - 1) * safeSize;
        return this;
    }

    /** Set permission context for permission-aware queries */
    withPermission(context: unknown): this {
        this.permissionContext = context;
        return this;
    }

    /** Execute the query and return paged results */
    async execute(): Promise<PagedResult<T>> {
        const {
            model,
            where: baseWhere,
            include,
            select,
            search,
            sort,
            defaultOrderBy,
            permissionFilter,
        } = this.options;

        // Build where clause
        const whereConditions: Record<string, unknown> = { ...baseWhere };

        // Apply filters
        if (this.filters.length > 0) {
            Object.assign(whereConditions, buildWhereInput(this.filters));
        }

        // Apply search
        if (this.searchValue && search) {
            Object.assign(
                whereConditions,
                buildSearchWhere(this.searchValue, search),
            );
        }

        // Apply permission filter
        if (permissionFilter && this.permissionContext !== undefined) {
            const permWhere = await permissionFilter(this.permissionContext);
            Object.assign(whereConditions, permWhere);
        }

        // Build orderBy
        let orderBy: unknown = defaultOrderBy;
        if (sort) {
            orderBy = buildSortOrder(this.sortBy, this.sortOrder, sort);
        }

        // Execute count and findMany in parallel
        const [total, records] = await Promise.all([
            model.count({ where: whereConditions }),
            model.findMany({
                where: whereConditions,
                orderBy,
                take: this.limit,
                skip: this.offset,
                include,
                select,
            }),
        ]);

        const totalPages = Math.ceil(total / this.limit);
        const page = Math.floor(this.offset / this.limit) + 1;

        return {
            total,
            records,
            page,
            pageSize: this.limit,
            totalPages,
        };
    }

    /** Execute and return only records (no pagination metadata) */
    async executeRecords(): Promise<T[]> {
        const result = await this.execute();
        return result.records;
    }

    /** Execute and return total count only */
    async executeCount(): Promise<number> {
        const {
            model,
            where: baseWhere,
            search,
            permissionFilter,
        } = this.options;

        const whereConditions: Record<string, unknown> = { ...baseWhere };

        if (this.filters.length > 0) {
            Object.assign(whereConditions, buildWhereInput(this.filters));
        }

        if (this.searchValue && search) {
            Object.assign(
                whereConditions,
                buildSearchWhere(this.searchValue, search),
            );
        }

        if (permissionFilter && this.permissionContext !== undefined) {
            const permWhere = await permissionFilter(this.permissionContext);
            Object.assign(whereConditions, permWhere);
        }

        return model.count({ where: whereConditions });
    }
}

/** Factory function for cleaner syntax */
export function createQuery<T>(options: QueryOptions<T>): QueryBuilder<T> {
    return new QueryBuilder(options);
}

// -----------------------------------------------------------------------------
// Schema Builders (for route validation)
// -----------------------------------------------------------------------------

export const pagingSchema = {
    limit: z.coerce
        .number("limit must be a number")
        .int("limit must be a whole number")
        .min(1, "limit must be at least 1")
        .max(MAX_PAGE_SIZE, `limit must be at most ${MAX_PAGE_SIZE}`)
        .default(DEFAULT_PAGE_SIZE),
    offset: z.coerce
        .number("offset must be a number")
        .int("offset must be a whole number")
        .min(0, "offset cannot be negative")
        .max(MAX_OFFSET, `offset must be at most ${MAX_OFFSET}`)
        .default(0),
};

export const sortSchema = (allowedFields: string[], defaultField: string) => ({
    sort_by: z
        .enum(allowedFields as [string, ...string[]])
        .default(defaultField),
    sort_order: z.enum(["asc", "desc"]).default("asc"),
});

export const dateRangeSchema = {
    from: z.coerce.date("from must be a valid date").optional(),
    to: z.coerce.date("to must be a valid date").optional(),
};

/**
 * Build a standard list query schema with paging, sorting, optional search, and optional date range.
 */
export function buildListQuerySchema(options: {
    allowedSortFields: string[];
    defaultSortField: string;
    searchFields?: string[];
    requireAllSearchTokens?: boolean;
    includeDateRange?: boolean;
    extraFields?: Record<string, z.ZodTypeAny>;
}) {
    const {
        allowedSortFields,
        defaultSortField,
        searchFields,
        requireAllSearchTokens: _requireAllSearchTokens,
        includeDateRange,
        extraFields = {},
    } = options;

    const schema: Record<string, z.ZodTypeAny> = {
        ...pagingSchema,
        ...sortSchema(allowedSortFields, defaultSortField),
    };

    if (searchFields && searchFields.length > 0) {
        schema.search = z.string().trim().max(200).optional();
    }

    if (includeDateRange) {
        Object.assign(schema, dateRangeSchema);
    }

    Object.assign(schema, extraFields);

    return z.object(schema).strict();
}

export type ListQuerySchema = ReturnType<typeof buildListQuerySchema>;
export type PagingParamsInput = z.infer<z.ZodObject<typeof pagingSchema>>;
export type SortParamsInput = z.infer<
    z.ZodObject<ReturnType<typeof sortSchema>>
>;

// -----------------------------------------------------------------------------
// Response Envelope Helpers
// -----------------------------------------------------------------------------

export interface PagedResponseEnvelope<T> {
    total: number;
    records: T[];
    page: number;
    pageSize: number;
    totalPages: number;
}

/** Format paged result for JSON response with X-Total-Count header */
export function formatPagedResponse<T>(
    result: PagedResult<T>,
): PagedResponseEnvelope<T> {
    return {
        total: result.total,
        records: result.records,
        page: result.page,
        pageSize: result.pageSize,
        totalPages: result.totalPages,
    };
}

/** Set X-Total-Count header on Express response */
export function setTotalCountHeader(
    res: { set: (header: string, value: string) => void },
    total: number,
) {
    res.set("X-Total-Count", String(total));
}
