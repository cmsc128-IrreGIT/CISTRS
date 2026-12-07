import { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "./httpError.js";
import { prisma } from "./prisma.js";

// =============================================================================
// Structured Database Error Handling (BE-38)
// =============================================================================

// Standardized error codes for frontend consumption.
export enum DbErrorCode {
    // Validation errors (400)
    VALIDATION_FAILED = "VALIDATION_FAILED",
    INVALID_UUID = "INVALID_UUID",
    INVALID_JSON = "INVALID_JSON",

    // Not found (404)
    NOT_FOUND = "NOT_FOUND",
    PART_NOT_FOUND = "PART_NOT_FOUND",
    LOCATION_NOT_FOUND = "LOCATION_NOT_FOUND",
    SUPPLIER_NOT_FOUND = "SUPPLIER_NOT_FOUND",
    MANUFACTURER_NOT_FOUND = "MANUFACTURER_NOT_FOUND",
    AIRCRAFT_NOT_FOUND = "AIRCRAFT_NOT_FOUND",
    USER_NOT_FOUND = "USER_NOT_FOUND",

    // Conflict / concurrency (409)
    DUPLICATE_RECORD = "DUPLICATE_RECORD",
    PART_NUMBER_EXISTS = "PART_NUMBER_EXISTS",
    OPTIMISTIC_LOCK_FAILED = "OPTIMISTIC_LOCK_FAILED",
    STALE_DATA = "STALE_DATA",
    DECOMISSIONED_PART = "DECOMISSIONED_PART",
    ALREADY_PROCESSED = "ALREADY_PROCESSED",

    // Business rule violations (409)
    INSUFFICIENT_STOCK = "INSUFFICIENT_STOCK",
    QUANTITY_EXCEEDS_MAX = "QUANTITY_EXCEEDS_MAX",
    INVALID_STATE_TRANSITION = "INVALID_STATE_TRANSITION",

    // Server errors (500)
    INTERNAL_ERROR = "INTERNAL_ERROR",
    DEADLOCK = "DEADLOCK",
    CONNECTION_FAILED = "CONNECTION_FAILED",
    CONSTRAINT_VIOLATION = "CONSTRAINT_VIOLATION",
}

// Structured error details for frontend.
export interface DbErrorDetail {
    code: DbErrorCode;
    field?: string;
    message: string;
    retryable?: boolean;
}

// Map Prisma error codes to our structured codes.
function mapPrismaError(
    error: Prisma.PrismaClientKnownRequestError,
): DbErrorDetail | null {
    switch (error.code) {
        case "P2002": {
            // Unique constraint violation
            const target = (error.meta?.target as string[]) || [];
            const field = target[0] || "unknown";
            return {
                code: DbErrorCode.DUPLICATE_RECORD,
                field,
                message: `A record with this ${field} already exists`,
            };
        }
        case "P2003": {
            // Foreign key constraint violation
            const field = (error.meta?.field_name as string) || "unknown";
            return {
                code: DbErrorCode.CONSTRAINT_VIOLATION,
                field,
                message: `Referenced ${field} does not exist`,
            };
        }
        case "P2025": {
            // Record not found for update/delete
            return {
                code: DbErrorCode.NOT_FOUND,
                message: "Record not found",
            };
        }
        case "P2034": {
            // Transaction failed due to a write conflict / deadlock
            return {
                code: DbErrorCode.DEADLOCK,
                message: "Database conflict, please retry",
                retryable: true,
            };
        }
        default:
            return null;
    }
}

// Check if an error is a known Prisma error we can map.
export function isPrismaError(
    error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError;
}

// Convert any error to a structured HttpError with DbErrorCode.
export function toHttpError(
    error: unknown,
    defaultMessage = "Internal server error",
): HttpError {
    if (error instanceof HttpError) return error;

    if (isPrismaError(error)) {
        const detail = `${error.message} ${String(error.meta?.database_error ?? "")}`;
        if (detail.includes("CISTRS_REFERENCE_DISABLED"))
            return new HttpError(
                409,
                "This reference value is disabled. Choose an enabled value.",
            );
        if (detail.includes("CISTRS_LOCATION_IN_USE"))
            return new HttpError(
                409,
                "This location still has stock or pending requests",
            );
        const mapped = mapPrismaError(error);
        if (mapped) {
            return new HttpError(
                mapped.retryable ? 503 : 409,
                mapped.message,
                mapped,
            );
        }
    }

    // Multer upload errors
    if (error instanceof Error && "code" in error) {
        const multerError = error as { code: string; field?: string };
        if (multerError.code === "LIMIT_FILE_SIZE") {
            return new HttpError(
                400,
                "The file is too large. Choose a smaller file.",
                {
                    code: DbErrorCode.VALIDATION_FAILED,
                    field: multerError.field,
                },
            );
        }
        if (multerError.code === "LIMIT_UNEXPECTED_FILE") {
            return new HttpError(400, "Unexpected file field.", {
                code: DbErrorCode.VALIDATION_FAILED,
            });
        }
    }

    // Malformed JSON
    if (
        error instanceof SyntaxError &&
        "status" in error &&
        error.status === 400 &&
        "body" in error
    ) {
        return new HttpError(400, "Invalid JSON payload", {
            code: DbErrorCode.INVALID_JSON,
        });
    }

    // Unknown error - log and return generic 500
    console.error(error);
    return new HttpError(500, defaultMessage, {
        code: DbErrorCode.INTERNAL_ERROR,
    });
}

// -----------------------------------------------------------------------------
// Optimistic Locking Helper (BE-38)
// -----------------------------------------------------------------------------

// Result of an optimistic update attempt.
export interface OptimisticUpdateResult {
    success: boolean;
    retry?: boolean;
}

// Execute an update with optimistic locking.
// Returns { success: true } if update succeeded, { success: false, retry: true } if stale.
// Throws HttpError for other failures.
export async function optimisticUpdate<T>(
    updateFn: () => Promise<T>,
    options: {
        maxRetries?: number;
        retryDelayMs?: number;
        errorMessage?: string;
    } = {},
): Promise<T> {
    const {
        maxRetries = 3,
        retryDelayMs = 50,
        errorMessage = "Data was modified by another user. Please retry.",
    } = options;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await updateFn();
        } catch (error) {
            lastError = error as Error;

            // Check if it's a Prisma deadlock/serialization error (retryable)
            if (isPrismaError(error) && error.code === "P2034") {
                if (attempt < maxRetries) {
                    await new Promise((resolve) =>
                        setTimeout(resolve, retryDelayMs * (attempt + 1)),
                    );
                    continue;
                }
            }

            // Check if it's our own optimistic lock failure (updateMany count === 0)
            if (error instanceof HttpError && error.details) {
                const details = error.details as DbErrorDetail;
                if (details.code === DbErrorCode.OPTIMISTIC_LOCK_FAILED) {
                    if (attempt < maxRetries) {
                        await new Promise((resolve) =>
                            setTimeout(resolve, retryDelayMs * (attempt + 1)),
                        );
                        continue;
                    }
                    throw new HttpError(409, errorMessage, {
                        code: DbErrorCode.STALE_DATA,
                        retryable: true,
                    });
                }
            }

            // Non-retryable error
            throw error;
        }
    }

    // Exhausted retries
    throw (
        lastError ||
        new HttpError(500, "Optimistic update failed after retries")
    );
}

// Helper to create an optimistic lock check for updateMany operations.
// Throws if zero rows were updated (stale data).
export function assertOptimisticLock(
    result: { count: number },
    field = "record",
): asserts result is { count: 1 } {
    if (result.count === 0) {
        throw new HttpError(
            409,
            `${field} was changed by someone else. Please retry.`,
            {
                code: DbErrorCode.OPTIMISTIC_LOCK_FAILED,
                retryable: true,
            },
        );
    }
}

// -----------------------------------------------------------------------------
// Transaction Wrapper with Retry (BE-38)
// -----------------------------------------------------------------------------

// Execute a Prisma transaction with automatic retry on deadlock.
export async function transactionWithRetry<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options: { maxRetries?: number; retryDelayMs?: number } = {},
): Promise<T> {
    const { maxRetries = 3, retryDelayMs = 50 } = options;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await prisma.$transaction(fn);
        } catch (error) {
            if (isPrismaError(error) && error.code === "P2034") {
                if (attempt < maxRetries) {
                    await new Promise((resolve) =>
                        setTimeout(resolve, retryDelayMs * (attempt + 1)),
                    );
                    continue;
                }
            }
            throw error;
        }
    }

    throw new HttpError(503, "Transaction failed after retries", {
        code: DbErrorCode.DEADLOCK,
        retryable: true,
    });
}
