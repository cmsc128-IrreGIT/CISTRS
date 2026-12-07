import type { ErrorRequestHandler } from "express";
import { HttpError } from "../lib/httpError.js";
import { DbErrorCode, isPrismaError, toHttpError } from "../lib/dbErrors.js";

// Register this LAST, after every route.
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    // Already structured HttpError - pass through
    if (error instanceof HttpError) {
        res.status(error.status).json({
            message: error.message,
            ...(error.details ? { details: error.details } : {}),
        });
        return;
    }

    // Convert known errors to structured HttpError
    const httpError = toHttpError(error);
    res.status(httpError.status).json({
        message: httpError.message,
        ...(httpError.details ? { details: httpError.details } : {}),
    });
};

// Export for testing / direct use
export { DbErrorCode, isPrismaError, toHttpError };
