import {
    listManagedReferenceStatus,
    setManagedReferenceStatus,
} from "../services/admin/reference-status.service.js";
import {
    listManagedBases,
    setBaseEnabled,
} from "../services/admin/base-status.service.js";
import { listLocations } from "../services/inventory/locations.service.js";
import {
    listLicenseTypes,
    listRenewalStatuses,
    listTrainingTypes,
    listTrainingProviders,
} from "../services/personnel/lookup.service.js";
import { createExistingCatalog } from "../services/admin/reference_catalogs.service.js";
import { createReferenceOption } from "../services/reference_options.service.js";
import { Router } from "express";
import { imageUpload } from "../lib/imageUpload.js";
import { parseOrThrow } from "../lib/validate.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    createAircraft,
    createAircraftSchema,
} from "../services/aircraft.service.js";
import {
    createDelayCategory,
    createDelayCategorySchema,
    createFlightStatus,
    createFlightStatusSchema,
    createFlightType,
    createFlightTypeSchema,
    createLocation,
    createLocationSchema,
    createManufacturer,
    createOrganizationSchema,
    createPersonnelCategory,
    createPersonnelCategorySchema,
    createSupplier,
} from "../services/admin/create.service.js";

// Mounted in server.ts behind requireAuth + requireFeature(FEATURE.UserAccounts).
// Every route here adds a new entry to a dropdown. The lists themselves are read
// through GET /api/lookups, GET /api/lookups/aircraft and GET /api/inventory/locations.
export const adminRouter = Router();

const aircraft_photo_upload = imageUpload("aircraft");

// multipart/form-data sends every field as a string, so convert the numeric
// aircraft field back to a number before validation. JSON bodies are untouched.
function normalizeAircraftBody(body: unknown) {
    if (!body || typeof body !== "object") return body;
    const values = { ...(body as Record<string, unknown>) };
    if (typeof values.current_hours === "string") {
        const raw = values.current_hours.trim();
        if (raw === "") delete values.current_hours;
        else values.current_hours = Number(raw);
    }
    return values;
}

// POST /api/admin/aircraft
// body: { registration, aircraft_type_UUID, aircraft_status_UUID, current_hours? }
// Also accepts multipart/form-data with the same fields plus an optional
// "photo" image, so the Add Aircraft form can upload the photo in one request.
// -> the aircraft status object (same shape as GET /api/aircraft)
adminRouter.post(
    "/aircraft",
    aircraft_photo_upload.single("photo"),
    async (req, res) => {
        const input = parseOrThrow(
            createAircraftSchema,
            normalizeAircraftBody(req.body),
        );
        const aircraft = await createAircraft(
            input,
            req.file,
            req.user!.emp_UUID,
        );
        await recordAuditEvent(req.user!, {
            record_type: "Aircraft",
            record_id: aircraft.aircraft_UUID,
            action: "CREATE",
            summary: `Created aircraft ${aircraft.registration}`,
        });
        res.status(201).json(aircraft);
    },
);

// POST /api/admin/flight-statuses   body: { status_name, description? }
adminRouter.post("/flight-statuses", async (req, res) => {
    const input = parseOrThrow(createFlightStatusSchema, req.body);
    const status = await createFlightStatus(input);
    await recordAuditEvent(req.user!, {
        record_type: "FlightStatus",
        record_id: status.flight_status_UUID,
        action: "CREATE",
        summary: `Created flight status ${status.status_name}`,
    });
    res.status(201).json(status);
});

// POST /api/admin/flight-types   body: { type_name, description? }
adminRouter.post("/flight-types", async (req, res) => {
    const input = parseOrThrow(createFlightTypeSchema, req.body);
    const type = await createFlightType(input);
    await recordAuditEvent(req.user!, {
        record_type: "FlightType",
        record_id: type.flight_type_UUID,
        action: "CREATE",
        summary: `Created flight type ${type.type_name}`,
    });
    res.status(201).json(type);
});

// POST /api/admin/delay-categories   body: { category_name, description? }
adminRouter.post("/delay-categories", async (req, res) => {
    const input = parseOrThrow(createDelayCategorySchema, req.body);
    const category = await createDelayCategory(input);
    await recordAuditEvent(req.user!, {
        record_type: "DelayCategory",
        record_id: category.delay_category_UUID,
        action: "CREATE",
        summary: `Created delay category ${category.category_name}`,
    });
    res.status(201).json(category);
});

// POST /api/admin/personnel-categories   body: { category_name, description? }
adminRouter.post("/personnel-categories", async (req, res) => {
    const input = parseOrThrow(createPersonnelCategorySchema, req.body);
    const category = await createPersonnelCategory(input);
    await recordAuditEvent(req.user!, {
        record_type: "PersonnelCategory",
        record_id: category.personnel_category_UUID,
        action: "CREATE",
        summary: `Created personnel category ${category.category_name}`,
    });
    res.status(201).json(category);
});

// POST /api/admin/locations   body: { location_name, storage_area }
adminRouter.post("/locations", async (req, res) => {
    const input = parseOrThrow(createLocationSchema, req.body);
    const location = await createLocation(input);
    await recordAuditEvent(req.user!, {
        record_type: "InventoryLocation",
        record_id: location.location_UUID,
        action: "CREATE",
        summary: `Created inventory location ${location.location_name}`,
    });
    res.status(201).json(location);
});

// POST /api/admin/manufacturers   body: { organization_name, organization_location }
adminRouter.post("/manufacturers", async (req, res) => {
    const input = parseOrThrow(createOrganizationSchema, req.body);
    const manufacturer = await createManufacturer(input);
    await recordAuditEvent(req.user!, {
        record_type: "Manufacturer",
        record_id: manufacturer.organization_UUID,
        action: "CREATE",
        summary: `Added manufacturer ${manufacturer.organization_name}`,
    });
    res.status(201).json(manufacturer);
});

// POST /api/admin/suppliers   body: { organization_name, organization_location }
adminRouter.post("/suppliers", async (req, res) => {
    const input = parseOrThrow(createOrganizationSchema, req.body);
    const supplier = await createSupplier(input);
    await recordAuditEvent(req.user!, {
        record_type: "Supplier",
        record_id: supplier.organization_UUID,
        action: "CREATE",
        summary: `Added supplier ${supplier.organization_name}`,
    });
    res.status(201).json(supplier);
});

adminRouter.post("/reference-options/:catalog", async (req, res) => {
    res.status(201).json(
        await createReferenceOption(req.params.catalog, req.body, req.user!),
    );
});

// Reuse the existing relational catalogs, not reference_option copies.
for (const catalog of [
    "aircraft-types",
    "bases",
    "license-types",
    "training-types",
    "training-providers",
]) {
    adminRouter.post(`/${catalog}`, async (req, res) => {
        res.status(201).json(
            await createExistingCatalog(catalog, req.body, req.user!),
        );
    });
}

// Settings administrators need catalog access without a second module permission.
// Operational routes keep their original guards.
adminRouter.get("/reference-lists/locations", async (_req, res) => {
    res.json(await listLocations());
});
adminRouter.get("/reference-lists/license-types", async (_req, res) => {
    res.json(await listLicenseTypes());
});
adminRouter.get("/reference-lists/renewal-statuses", async (_req, res) => {
    res.json(await listRenewalStatuses());
});
adminRouter.get("/reference-lists/training-types", async (_req, res) => {
    res.json(await listTrainingTypes());
});
adminRouter.get("/reference-lists/training-providers", async (_req, res) => {
    res.json(await listTrainingProviders());
});

adminRouter.get("/reference-lists/bases", async (_req, res) => {
    res.json(await listManagedBases());
});
adminRouter.patch("/reference-lists/bases/:id/status", async (req, res) => {
    res.json(await setBaseEnabled(req.params.id, req.body, req.user!));
});

// Status management is admin-only; operational lookup endpoints return enabled rows.
adminRouter.get("/reference-status/:catalog", async (req, res) => {
    res.json(await listManagedReferenceStatus(req.params.catalog));
});
adminRouter.patch("/reference-status/:catalog/:id", async (req, res) => {
    res.json(
        await setManagedReferenceStatus(
            req.params.catalog,
            req.params.id,
            req.body,
            req.user!,
        ),
    );
});
