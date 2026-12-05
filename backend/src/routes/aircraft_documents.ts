import { Router } from "express";
import multer from "multer";
import { HttpError } from "../lib/httpError.js";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import {
    AIRCRAFT_DOCUMENT_MIME_TYPES,
    AIRCRAFT_DOCUMENT_TYPE_MESSAGE,
    MAX_AIRCRAFT_DOCUMENT_BYTES,
    createAircraftDocumentSchema,
    updateAircraftDocumentSchema,
    listAircraftDocuments,
    listRecentAircraftDocumentActivity,
    getAircraftDocument,
    getAircraftDocumentFile,
    createAircraftDocument,
    updateAircraftDocument,
    deleteAircraftDocument,
} from "../services/aircraft_document.service.js";

// Mounted inside aircraftRouter, which already requires authentication and Aircraft access.
export const aircraftDocumentsRouter = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_AIRCRAFT_DOCUMENT_BYTES + 1,
        files: 1,
        fields: 4,
        fieldSize: 4096,
        parts: 6,
    },
    fileFilter: (_req, file, callback) => {
        if (
            (AIRCRAFT_DOCUMENT_MIME_TYPES as readonly string[]).includes(
                file.mimetype,
            )
        ) {
            callback(null, true);
        } else {
            callback(new HttpError(400, AIRCRAFT_DOCUMENT_TYPE_MESSAGE));
        }
    },
});

// GET /api/aircraft/documents/activity (existing Aircraft feature permission).
aircraftDocumentsRouter.get("/documents/activity", async (_req, res) => {
    res.json(await listRecentAircraftDocumentActivity());
});

const documentsPath = "/:aircraft_UUID/documents";
const documentPath = `${documentsPath}/:document_UUID`;

aircraftDocumentsRouter.get(documentsPath, async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await listAircraftDocuments(aircraft_UUID));
});

aircraftDocumentsRouter.get(documentPath, async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const document_UUID = parseUuid(req.params.document_UUID, "document ID");
    res.json(await getAircraftDocument(aircraft_UUID, document_UUID));
});

aircraftDocumentsRouter.get(`${documentPath}/file`, async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const document_UUID = parseUuid(req.params.document_UUID, "document ID");
    const file = await getAircraftDocumentFile(aircraft_UUID, document_UUID);
    res.attachment(file.original_name);
    res.setHeader("Content-Type", file.mime_type);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(Buffer.from(file.file_data));
});

aircraftDocumentsRouter.post(
    documentsPath,
    upload.single("file"),
    async (req, res) => {
        const aircraft_UUID = parseUuid(
            req.params.aircraft_UUID,
            "aircraft ID",
        );
        const input = parseOrThrow(createAircraftDocumentSchema, req.body);
        res.status(201).json(
            await createAircraftDocument(
                aircraft_UUID,
                input,
                req.file,
                req.user!,
            ),
        );
    },
);

aircraftDocumentsRouter.patch(
    documentPath,
    upload.single("file"),
    async (req, res) => {
        const aircraft_UUID = parseUuid(
            req.params.aircraft_UUID,
            "aircraft ID",
        );
        const document_UUID = parseUuid(
            req.params.document_UUID,
            "document ID",
        );
        const input = parseOrThrow(
            updateAircraftDocumentSchema,
            req.body ?? {},
        );
        res.json(
            await updateAircraftDocument(
                aircraft_UUID,
                document_UUID,
                input,
                req.file,
                req.user!,
            ),
        );
    },
);

aircraftDocumentsRouter.delete(documentPath, async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const document_UUID = parseUuid(req.params.document_UUID, "document ID");
    res.json(
        await deleteAircraftDocument(aircraft_UUID, document_UUID, req.user!),
    );
});
