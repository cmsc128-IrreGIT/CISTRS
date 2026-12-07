import "dotenv/config";
import cors from "cors";
import express from "express";
import { FEATURE } from "./config/permissions.js";
import { prisma } from "./lib/prisma.js";

// middleware
import { requireAuth, requireFeature } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";

// routes
import { adminRouter } from "./routes/admin.js";
import { aircraftPhotoFileRouter, aircraftRouter } from "./routes/aircraft.js";
import { auditRouter } from "./routes/audit.js";
import { authRouter } from "./routes/auth.js";
import { inventoryRouter, partPhotoFileRouter } from "./routes/inventory.js";
import { logbookRouter } from "./routes/logbook.js";
import { lookupsRouter } from "./routes/lookups.js";
import { maintenanceRouter } from "./routes/maintenance.js";
import { personnelRouter, profilePhotoFileRouter } from "./routes/personnel.js";
import { personnelAvailabilityRouter } from "./routes/personnel_availability.js";
import { personnelRecordViewRouter } from "./routes/personnel_record_view.js";
import {
    recordableStaffRouter,
    staffDirectoryRouter,
    staffLookupRouter,
} from "./routes/staff_directory.js";
import { usersRouter } from "./routes/users.js";
import { notificationsRouter } from "./routes/notifications.js";
import { startNotificationScheduler } from "./services/notification/scheduler.js";

const app = express();
const port = Number(process.env.PORT ?? 5000);

// exposedHeaders lets browser code read the headers the API sets on lists and
// exports (total count, download filename).
app.use(cors({ exposedHeaders: ["X-Total-Count", "Content-Disposition"] }));
app.use(express.json());

// ---------------------------------------------------------------------------
// PUBLIC routes: no token needed
app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", message: "CISTRS backend is running!" });
});

// /api/auth/login is public. /me and /logout check the token themselves.
app.use("/api/auth", authRouter);

// Aircraft photos are shown with <img>, which cannot send the Authorization
// header. The route checks a short-lived signed token from the photo URL
// itself, so it is mounted ahead of requireAuth.
app.use("/api/aircraft/photos", aircraftPhotoFileRouter);
app.use("/api/parts/photos", partPhotoFileRouter);
app.use("/api/profile/photos", profilePhotoFileRouter);

// ---------------------------------------------------------------------------
// PROTECTED routes: everything below this line needs a valid token
app.use("/api", requireAuth);
app.use("/api/lookups", lookupsRouter);

// Each module also needs its own feature (granted through the user's roles).
app.use("/api/users", requireFeature(FEATURE.UserAccounts), usersRouter);
app.use("/api/audit", requireFeature(FEATURE.AuditTrail), auditRouter);
// Adding new dropdown entries is an administration task, so it uses the same feature.
app.use("/api/admin", requireFeature(FEATURE.UserAccounts), adminRouter);
app.use("/api/inventory", requireFeature(FEATURE.Inventory), inventoryRouter);
app.use("/api/aircraft", requireFeature(FEATURE.Aircraft), aircraftRouter);
app.use("/api/logbook", requireFeature(FEATURE.Logbook), logbookRouter);
app.use(
    "/api/maintenance",
    requireFeature(FEATURE.Maintenance),
    maintenanceRouter,
);
// All authenticated employees can browse basic work information.
// Private employee records remain protected by the separate Personnel router.
// Basic staff information is available to any authenticated account.
// Full employee records remain protected by the Personnel feature.
app.use("/api/personnel/directory", staffDirectoryRouter);
// Read-only record views enforce ownership and professional access independently.
app.use("/api/personnel/record-view", personnelRecordViewRouter);
// Operational selectors use a narrower response and their own module permissions.
app.use(
    "/api/personnel/staff-lookup",
    requireFeature(FEATURE.Personnel, FEATURE.Logbook, FEATURE.Maintenance),
    staffLookupRouter,
);
// Personal availability must remain usable without opening the staff directory.
app.use(
    "/api/personnel/recordable-staff",
    requireFeature(FEATURE.Personnel, FEATURE.Availability),
    recordableStaffRouter,
);
// Availability has independent read and write permissions.
app.use(
    "/api/personnel/availability",
    requireFeature(FEATURE.Personnel, FEATURE.Availability),
    personnelAvailabilityRouter,
);
// Staff-wide private records and mutations require both Personnel and User Accounts.
// A Personnel-enabled employee may still retrieve their own profile for My Profile.
app.use(
    "/api/personnel",
    requireFeature(FEATURE.Personnel),
    (req, res, next) => {
        const actor = req.user!;
        const own_profile =
            req.method === "GET" && req.path === `/employees/${actor.emp_UUID}`;
        if (!actor.features.includes(FEATURE.UserAccounts) && !own_profile) {
            res.status(403).json({
                message:
                    "Only administrators can access private personnel records",
            });
            return;
        }
        next();
    },
    personnelRouter,
);
app.use(
    "/api/notifications",
    requireFeature(FEATURE.Notifications),
    notificationsRouter,
);

// Unknown /api paths answer with JSON instead of Express's HTML 404 page.
app.use("/api", (_req, res) => {
    res.status(404).json({ message: "Route not found" });
});

app.use(errorHandler); // Must be the LAST app.use

const server = app.listen(port, () => {
    console.log(`CISTRS backend running on http://localhost:${port}`);
});

startNotificationScheduler();

// Close the server and the database connection on Ctrl+C.
async function shutdown() {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
