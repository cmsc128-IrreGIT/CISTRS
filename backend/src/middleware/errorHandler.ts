import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";

// Register this LAST, after every route.
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) {
        res.status(error.status).json({
            message: error.message,
            ...(error.details ? { details: error.details } : {}),
        });
        return;
    }

    // Upload problems from multer (size limit, unexpected field, ...).
    if (error instanceof multer.MulterError) {
        const message =
            error.code === "LIMIT_FILE_SIZE"
                ? "The file is too large. Choose a smaller file."
                : error.code === "LIMIT_UNEXPECTED_FILE"
                  ? "Unexpected file field. Upload the image in the expected field."
                  : "The file could not be uploaded.";
        res.status(400).json({ message });
        return;
    }

    // Malformed JSON request body from express.json().
    if (
        error instanceof SyntaxError &&
        "status" in error &&
        error.status === 400 &&
        "body" in error
    ) {
        res.status(400).json({
            message: "Invalid JSON payload",
        });
        return;
    }

    // Unique constraint violated (for example a duplicate username).
    if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
    ) {
        res.status(409).json({
            message: "A record with these details already exists",
        });
        return;
    }

    console.error(error);
    res.status(500).json({ message: "Internal server error" });
};
