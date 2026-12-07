import { Router } from "express";
import {
    canAccessStaffAvailability,
    canManageStaffAvailability,
} from "../config/permissions.js";
import { HttpError } from "../lib/httpError.js";
import { parseOrThrow } from "../lib/validate.js";
import {
    listStaffDirectory,
    listStaffDirectoryQuerySchema,
    listStaffLookup,
} from "../services/staff-directory.service.js";

// Staff directory: basic work details for every authenticated employee.
// No private profiles, contacts, licenses, documents or write operations.
// Mounted in server.ts after authentication, before the private Personnel router.
export const staffDirectoryRouter = Router();

// GET /api/personnel/directory?category=Pilot&q=
// -> active employees (basic work details), ordered by last then first name.
staffDirectoryRouter.get("/", async (req, res) => {
    const query = parseOrThrow(listStaffDirectoryQuerySchema, req.query);
    res.set("Cache-Control", "private, no-store");
    res.json(await listStaffDirectory(query));
});

// GET /api/personnel/staff-lookup?category=Pilot&q=
// Operational selectors retain only the employee identity and role fields they need.
// The server mounts this router behind the features that use staff selection.
export const staffLookupRouter = Router();
staffLookupRouter.get("/", async (req, res) => {
    const query = parseOrThrow(listStaffDirectoryQuerySchema, req.query);
    res.set("Cache-Control", "private, no-store");
    res.json(await listStaffLookup(query));
});

// GET /api/personnel/recordable-staff
// Only pilots and designated administrators can access the personal roster.
// Pilots receive only their own identity; administrators may select staff.
export const recordableStaffRouter = Router();
recordableStaffRouter.get("/", async (req, res) => {
    const actor = req.user!;
    if (
        !canAccessStaffAvailability(
            actor.features,
            actor.position.position_name,
        )
    ) {
        throw new HttpError(
            403,
            "Availability is only available to pilots and designated administrators",
        );
    }
    const canManage = canManageStaffAvailability(actor.features);
    // Derive scope from the authenticated session, never from a caller-supplied ID.
    res.set("Cache-Control", "private, no-store");
    res.json(await listStaffLookup({}, canManage ? undefined : actor.emp_UUID));
});
