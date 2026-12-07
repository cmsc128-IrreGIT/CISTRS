import { Router } from "express";
import { aircraftDocumentsRouter } from "./aircraft_documents.js";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import { createImageFileRouter, imageUpload } from "../lib/imageUpload.js";
import { recordAuditEvent } from "../services/audit.service.js";
import { requireFeature } from "../middleware/auth.js";
import { FEATURE } from "../config/permissions.js";
import {
    deleteAircraftPhoto,
    getAircraftPhoto,
    saveAircraftPhoto,
} from "../services/aircraft_photo.service.js";
import {
    getAircraftStatus,
    listAircraftStatuses,
    listAircraftStatusHistory,
    listRecentAircraftStatusHistory,
    listAircraftWithStatus,
    listAircraftWithQuery,
    listAircraftQuerySchema,
    recordAircraftStatus,
    recordAircraftStatusSchema,
    updateAircraftStatus,
    updateAircraftStatusSchema,
} from "../services/aircraft.service.js";
import { formatPagedResponse, setTotalCountHeader } from "../lib/query.js";
import {
    listAircraftCompliance,
    listRecentAircraftComplianceActivity,
    createAircraftCompliance,
    updateAircraftCompliance,
    createComplianceSchema,
    updateComplianceSchema,
} from "../services/aircraft_compliance.service.js";

// Mounted in server.ts behind requireAuth + requireFeature(FEATURE.Aircraft).
export const aircraftRouter = Router();

aircraftRouter.use(aircraftDocumentsRouter);

// Mounted in server.ts BEFORE requireAuth (see the comment there).
export const aircraftPhotoFileRouter = createImageFileRouter("aircraft");

const photo_upload = imageUpload("aircraft");

// -----------------------------------------------------------------------------
// BE-13: retrieve

// GET /api/aircraft/statuses  -> the allowed status values (for dropdowns and validation)
aircraftRouter.get("/statuses", async (_req, res) => {
    res.json(await listAircraftStatuses());
});

// GET /api/aircraft  -> every aircraft with its current status and hours
// Backward-compatible: no paging params -> returns array; with paging params -> returns envelope + X-Total-Count
aircraftRouter.get("/", async (req, res) => {
    const hasPagingParams =
        req.query.limit ||
        req.query.offset ||
        req.query.sort_by ||
        req.query.search;
    if (hasPagingParams) {
        const query = parseOrThrow(listAircraftQuerySchema, req.query);
        const result = await listAircraftWithQuery(query);
        setTotalCountHeader(res, result.total);
        return res.json(formatPagedResponse(result));
    }
    res.json(await listAircraftWithStatus());
});

// GET /api/aircraft/:aircraft_UUID/status  -> one aircraft (404 if it does not exist)
aircraftRouter.get("/:aircraft_UUID/status", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await getAircraftStatus(aircraft_UUID));
});

// AIR-03: GET /api/aircraft/:aircraft_UUID/status-history
// The existing Aircraft feature permission also protects this route.
aircraftRouter.get("/status-history", async (_req, res) => {
    res.json(await listRecentAircraftStatusHistory());
});

aircraftRouter.get("/:aircraft_UUID/status-history", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await listAircraftStatusHistory(aircraft_UUID));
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
    const aircraft = await recordAircraftStatus(
        aircraft_UUID,
        input,
        req.user!,
    );
    res.status(201).json(aircraft);
});

// -----------------------------------------------------------------------------
// BE-14: update

// PATCH /api/aircraft/:aircraft_UUID/status
// body: any subset of { aircraft_status_UUID, current_hours }
aircraftRouter.patch("/:aircraft_UUID/status", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    const input = parseOrThrow(updateAircraftStatusSchema, req.body);
    const aircraft = await updateAircraftStatus(
        aircraft_UUID,
        input,
        req.user!,
    );
    res.json(aircraft);
});

// -----------------------------------------------------------------------------
// AIR-04: Aircraft compliance

// GET /api/aircraft/:aircraft_UUID/compliance
// GET /api/aircraft/compliance/activity (Aircraft access only)
aircraftRouter.get("/compliance/activity", async (_req, res) => {
    res.json(await listRecentAircraftComplianceActivity());
});

aircraftRouter.get("/:aircraft_UUID/compliance", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");

    res.json(await listAircraftCompliance(aircraft_UUID));
});

// POST /api/aircraft/:aircraft_UUID/compliance
aircraftRouter.post(
    "/:aircraft_UUID/compliance",
    requireFeature(FEATURE.AircraftComplianceManagement),
    async (req, res) => {
        const aircraft_UUID = parseUuid(
            req.params.aircraft_UUID,
            "aircraft ID",
        );
        const input = parseOrThrow(createComplianceSchema, req.body);

        const record = await createAircraftCompliance(
            aircraft_UUID,
            input,
            req.user!,
        );

        res.status(201).json(record);
    },
);

// PATCH /api/aircraft/:aircraft_UUID/compliance/:compliance_UUID
aircraftRouter.patch(
    "/:aircraft_UUID/compliance/:compliance_UUID",
    requireFeature(FEATURE.AircraftComplianceManagement),
    async (req, res) => {
        const aircraft_UUID = parseUuid(
            req.params.aircraft_UUID,
            "aircraft ID",
        );
        const compliance_UUID = parseUuid(
            req.params.compliance_UUID,
            "compliance record ID",
        );
        const input = parseOrThrow(updateComplianceSchema, req.body);

        const record = await updateAircraftCompliance(
            aircraft_UUID,
            compliance_UUID,
            input,
            req.user!,
        );

        res.json(record);
    },
);
