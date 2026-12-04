import { Router } from "express";
import { FEATURE } from "../config/permissions.js";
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
// Availability is independent of Directory access. A regular recorder receives
// only their own identity; explicit availability administrators may select staff.
export const recordableStaffRouter = Router();
recordableStaffRouter.get("/", async (req, res) => {
    const actor = req.user!;
    const canManage =
        actor.features.includes(FEATURE.Availability) &&
        actor.features.includes(FEATURE.UserAccounts);
    // Derive scope from the authenticated session, never from a caller-supplied ID.
    res.set("Cache-Control", "private, no-store");
    res.json(await listStaffLookup({}, canManage ? undefined : actor.emp_UUID));
});
