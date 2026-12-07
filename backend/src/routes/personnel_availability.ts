import { Router } from "express";
import { FEATURE } from "../config/permissions.js";
import { HttpError } from "../lib/httpError.js";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import type { AuthUser } from "../middleware/auth.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    createAvailability,
    createAvailabilitySchema,
    deleteAvailability,
    getAvailability,
    listAvailability,
    listAvailabilityQuerySchema,
    updateAvailability,
    updateAvailabilitySchema,
} from "../services/personnel/availability.service.js";

export const personnelAvailabilityRouter = Router();

function isPilot(actor: AuthUser) {
    return /\b(pilot|captain)\b/i.test(actor.position.position_name);
}

function isDesignatedAdmin(actor: AuthUser) {
    return (
        actor.features.includes(FEATURE.Personnel) &&
        actor.features.includes(FEATURE.UserAccounts)
    );
}

function assertAvailabilityAccess(actor: AuthUser) {
    if (!isPilot(actor) && !isDesignatedAdmin(actor)) {
        throw new HttpError(
            403,
            "Availability is only available to pilots and designated administrators",
        );
    }
}

function assertRecordAccess(actor: AuthUser, emp_UUID: string) {
    if (
        !isDesignatedAdmin(actor) &&
        actor.emp_UUID !== emp_UUID
    ) {
        throw new HttpError(
            403,
            "You can only manage your own availability",
        );
    }
}

personnelAvailabilityRouter.use((req, _res, next) => {
    if (!req.user) {
        next(new HttpError(401, "Authentication required"));
        return;
    }
    try {
        assertAvailabilityAccess(req.user);
        next();
    } catch (error) {
        next(error);
    }
});

personnelAvailabilityRouter.post("/", async (req, res) => {
    const actor = req.user!;
    const input = parseOrThrow(createAvailabilitySchema, req.body);
    assertRecordAccess(actor, input.emp_UUID);
    const record = await createAvailability(input, actor.emp_UUID);
    await recordAuditEvent(actor, {
        record_type: "EmployeeAvailability",
        record_id: record.availability_UUID,
        action: "CREATE",
        summary: `Created availability record for employee ${record.emp_UUID}`,
    });
    res.status(201).json(record);
});

personnelAvailabilityRouter.get("/", async (req, res) => {
    const actor = req.user!;
    const query = parseOrThrow(listAvailabilityQuerySchema, req.query);
    if (!isDesignatedAdmin(actor)) {
        if (query.emp_UUID && query.emp_UUID !== actor.emp_UUID) {
            throw new HttpError(
                403,
                "You can only view your own availability",
            );
        }
        query.emp_UUID = actor.emp_UUID;
    }
    const { total, records } = await listAvailability(query);
    res.set("X-Total-Count", String(total)).json(records);
});

personnelAvailabilityRouter.get("/:availability_UUID", async (req, res) => {
    const availability_UUID = parseUuid(
        req.params.availability_UUID,
        "availability ID",
    );
    const record = await getAvailability(availability_UUID);
    assertRecordAccess(req.user!, record.emp_UUID);
    res.json(record);
});

personnelAvailabilityRouter.patch(
    "/:availability_UUID",
    async (req, res) => {
        const availability_UUID = parseUuid(
            req.params.availability_UUID,
            "availability ID",
        );
        const actor = req.user!;
        const existing = await getAvailability(availability_UUID);
        assertRecordAccess(actor, existing.emp_UUID);
        const input = parseOrThrow(updateAvailabilitySchema, req.body);
        const record = await updateAvailability(
            availability_UUID,
            input,
            actor.emp_UUID,
        );
        await recordAuditEvent(actor, {
            record_type: "EmployeeAvailability",
            record_id: availability_UUID,
            action: "UPDATE",
            summary: `Updated availability record ${availability_UUID}`,
        });
        res.json(record);
    },
);

personnelAvailabilityRouter.delete(
    "/:availability_UUID",
    async (req, res) => {
        const availability_UUID = parseUuid(
            req.params.availability_UUID,
            "availability ID",
        );
        const actor = req.user!;
        const existing = await getAvailability(availability_UUID);
        assertRecordAccess(actor, existing.emp_UUID);
        const result = await deleteAvailability(
            availability_UUID,
            actor.emp_UUID,
        );
        await recordAuditEvent(actor, {
            record_type: "EmployeeAvailability",
            record_id: availability_UUID,
            action: "DELETE",
            summary: `Deleted availability record ${availability_UUID}`,
        });
        res.json(result);
    },
);
