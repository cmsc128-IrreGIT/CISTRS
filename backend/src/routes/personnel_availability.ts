import { Router } from "express";
import { FEATURE } from "../config/permissions.js";
import { requireFeature } from "../middleware/auth.js";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    createAvailabilityRange,
    createAvailabilityRangeSchema,
    createAvailability,
    createAvailabilitySchema,
    deleteAvailability,
    getAvailability,
    listAvailability,
    listAvailabilityQuerySchema,
    updateAvailability,
    updateAvailabilitySchema,
} from "../services/personnel/availability.service.js";

// Mounted after requireAuth, before the Personnel-only router.
export const personnelAvailabilityRouter = Router();
personnelAvailabilityRouter.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
});

// -----------------------------------------------------------------------------
// Availability (EmployeeAvailability)

// POST /api/personnel/availability
// body: { emp_UUID, date, status, notes? }
personnelAvailabilityRouter.post(
    "/",
    requireFeature(FEATURE.Availability),
    async (req, res) => {
        const input = parseOrThrow(createAvailabilitySchema, req.body);
        const record = await createAvailability(input, req.user!);
        await recordAuditEvent(req.user!, {
            record_type: "EmployeeAvailability",
            record_id: record.availability_UUID,
            action: "CREATE",
            summary: `Created availability record for employee ${record.emp_UUID}`,
        });
        res.status(201).json(record);
    },
);

// GET /api/personnel/availability?emp_UUID=&from=&to=&limit=&offset=
personnelAvailabilityRouter.get("/", async (req, res) => {
    const query = parseOrThrow(listAvailabilityQuerySchema, req.query);
    const { total, records } = await listAvailability(query, req.user!);
    res.set("X-Total-Count", String(total)).json(records);
});

// GET /api/personnel/availability/:availability_UUID
personnelAvailabilityRouter.get("/:availability_UUID", async (req, res) => {
    const availability_UUID = parseUuid(
        req.params.availability_UUID,
        "availability ID",
    );
    res.json(await getAvailability(availability_UUID, req.user!));
});

// PATCH /api/personnel/availability/:availability_UUID
// body: { status?, notes? }
personnelAvailabilityRouter.patch(
    "/:availability_UUID",
    requireFeature(FEATURE.Availability),
    async (req, res) => {
        const availability_UUID = parseUuid(
            req.params.availability_UUID,
            "availability ID",
        );
        const input = parseOrThrow(updateAvailabilitySchema, req.body);
        const record = await updateAvailability(
            availability_UUID,
            input,
            req.user!,
        );
        await recordAuditEvent(req.user!, {
            record_type: "EmployeeAvailability",
            record_id: availability_UUID,
            action: "UPDATE",
            summary: `Updated availability record ${availability_UUID}`,
        });
        res.json(record);
    },
);

// DELETE /api/personnel/availability/:availability_UUID
personnelAvailabilityRouter.delete(
    "/:availability_UUID",
    requireFeature(FEATURE.Availability),
    async (req, res) => {
        const availability_UUID = parseUuid(
            req.params.availability_UUID,
            "availability ID",
        );
        const result = await deleteAvailability(availability_UUID, req.user!);
        await recordAuditEvent(req.user!, {
            record_type: "EmployeeAvailability",
            record_id: availability_UUID,
            action: "DELETE",
            summary: `Deleted availability record ${availability_UUID}`,
        });
        res.json(result);
    },
);

// POST /api/personnel/availability/range -- personal, create-only, inclusive dates.
personnelAvailabilityRouter.post(
    "/range",
    requireFeature(FEATURE.Availability),
    async (req, res) => {
        const input = parseOrThrow(createAvailabilityRangeSchema, req.body);
        const result = await createAvailabilityRange(input, req.user!);
        res.status(201).json(result);
    },
);
