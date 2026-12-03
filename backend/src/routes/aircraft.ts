import { Router } from "express";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import {
    imageUpload,
    resolveImagePath,
    verifyImageToken,
} from "../lib/imageUpload.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    deleteAircraftPhoto,
    getAircraftPhoto,
    saveAircraftPhoto,
} from "../services/aircraft_photo.service.js";
import {
    getAircraftStatus,
    listAircraftStatuses,
    listAircraftWithStatus,
    recordAircraftStatus,
    recordAircraftStatusSchema,
    updateAircraftStatus,
    updateAircraftStatusSchema,
} from "../services/aircraft.service.js";

// Mounted in server.ts behind requireAuth + requireFeature(FEATURE.Aircraft).
export const aircraftRouter = Router();

// Mounted in server.ts BEFORE requireAuth (see the comment there).
export const aircraftPhotoFileRouter = Router();

// GET /api/aircraft/photos/file/:filename?token=...
// The signed token comes from the photo URL, so <img> tags work without the
// Authorization header.
aircraftPhotoFileRouter.get("/file/:filename", (req, res, next) => {
    if (!verifyImageToken(req.query.token, "aircraft", req.params.filename)) {
        res.status(401).json({ message: "Authentication required" });
        return;
    }
    let filePath: string;
    try {
        filePath = resolveImagePath("aircraft", req.params.filename);
    } catch {
        res.status(404).json({ message: "File not found" });
        return;
    }
    res.sendFile(filePath, (error) => {
        if (!error) return;
        if (!res.headersSent) {
            res.status(404).json({ message: "File not found" });
            return;
        }
        next(error);
    });
});

const photo_upload = imageUpload("aircraft");

// -----------------------------------------------------------------------------
// BE-13: retrieve

// GET /api/aircraft/statuses  -> the allowed status values (for dropdowns and validation)
aircraftRouter.get("/statuses", async (_req, res) => {
    res.json(await listAircraftStatuses());
});

// GET /api/aircraft  -> every aircraft with its current status and hours
aircraftRouter.get("/", async (_req, res) => {
    res.json(await listAircraftWithStatus());
});

// GET /api/aircraft/:aircraft_UUID/status  -> one aircraft (404 if it does not exist)
aircraftRouter.get("/:aircraft_UUID/status", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await getAircraftStatus(aircraft_UUID));
});

// -----------------------------------------------------------------------------
// Aircraft photo

// GET /api/aircraft/:aircraft_UUID/photo -> the photo (404 when the aircraft has none)
aircraftRouter.get("/:aircraft_UUID/photo", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await getAircraftPhoto(aircraft_UUID));
});

// PUT /api/aircraft/:aircraft_UUID/photo (multipart/form-data, field "photo")
// Uploads the photo or replaces the existing one.
aircraftRouter.put(
    "/:aircraft_UUID/photo",
    photo_upload.single("photo"),
    async (req, res) => {
        const aircraft_UUID = parseUuid(
            req.params.aircraft_UUID,
            "aircraft ID",
        );
        const photo = await saveAircraftPhoto(
            aircraft_UUID,
            req.file,
            req.user!.emp_UUID,
        );
        await recordAuditEvent(req.user!, {
            record_type: "Aircraft",
            record_id: aircraft_UUID,
            action: "UPDATE",
            summary: `Updated photo for aircraft ${aircraft_UUID}`,
        });
        res.status(201).json(photo);
    },
);

// DELETE /api/aircraft/:aircraft_UUID/photo
aircraftRouter.delete("/:aircraft_UUID/photo", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const result = await deleteAircraftPhoto(aircraft_UUID);
    await recordAuditEvent(req.user!, {
        record_type: "Aircraft",
        record_id: aircraft_UUID,
        action: "DELETE",
        summary: `Removed photo for aircraft ${aircraft_UUID}`,
    });
    res.json(result);
});

// -----------------------------------------------------------------------------
// BE-12: record

// POST /api/aircraft/:aircraft_UUID/status
// body: { aircraft_status_UUID, current_hours? }
aircraftRouter.post("/:aircraft_UUID/status", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const input = parseOrThrow(recordAircraftStatusSchema, req.body);
    const aircraft = await recordAircraftStatus(aircraft_UUID, input);
    await recordAuditEvent(req.user!, {
        record_type: "Aircraft",
        record_id: aircraft_UUID,
        action: "STATUS_CHANGE",
        summary: `Recorded aircraft status and hours for ${aircraft_UUID}`,
    });
    res.status(201).json(aircraft);
});

// -----------------------------------------------------------------------------
// BE-14: update

// PATCH /api/aircraft/:aircraft_UUID/status
// body: any subset of { aircraft_status_UUID, current_hours }
aircraftRouter.patch("/:aircraft_UUID/status", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const input = parseOrThrow(updateAircraftStatusSchema, req.body);
    const aircraft = await updateAircraftStatus(aircraft_UUID, input);
    await recordAuditEvent(req.user!, {
        record_type: "Aircraft",
        record_id: aircraft_UUID,
        action: "STATUS_CHANGE",
        summary: `Updated aircraft status and hours for ${aircraft_UUID}`,
    });
    res.json(aircraft);
});
