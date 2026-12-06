import {
    Router,
    type NextFunction,
    type Request,
    type Response,
} from "express";
import {
    discardUploadedImage,
    createImageFileRouter,
    imageUpload,
} from "../lib/imageUpload.js";
import { HttpError } from "../lib/httpError.js";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    inventoryActivityQuerySchema,
    listInventoryActivity,
} from "../services/inventory/activity.service.js";
import {
    assignPartToAircraft,
    assignToAircraftSchema,
    listAircraftForPart,
    listPartsForAircraft,
    returnFromAircraftSchema,
    returnPartFromAircraft,
} from "../services/inventory/aircraft-links.service.js";
import {
    getHistoryRecord,
    historyQuerySchema,
    listHistory,
    listPartHistory,
} from "../services/inventory/history.service.js";
import { listLocations } from "../services/inventory/locations.service.js";
import {
    createPart,
    createPartSchema,
    decommissionPart,
    decommissionPartSchema,
    deletePartPhoto,
    getPart,
    listParts,
    listPartsQuerySchema,
    listPartsWithQuery,
    reactivatePart,
    savePartPhoto,
    updatePart,
    updatePartSchema,
    type CreatePartInput,
    type UpdatePartInput,
} from "../services/inventory/parts.service.js";
import {
    getStock,
    receiveStock,
    receiveStockSchema,
    setStock,
    setStockSchema,
} from "../services/inventory/stock.service.js";
import {
    canReviewRestockRequests,
    createRestockRequest,
    createRestockRequestSchema,
    decideRestockRequest,
    decideRestockRequestSchema,
    getRestockRequest,
    listRestockRequests,
    restockRequestListSchema,
} from "../services/inventory/restock-requests.service.js";

// Mounted in server.ts behind requireAuth + requireFeature(FEATURE.Inventory).
export const inventoryRouter = Router();
export const partPhotoFileRouter = createImageFileRouter("parts");

const part_photo_upload = imageUpload("parts");

function normalizePartBody(body: unknown) {
    if (!body || typeof body !== "object") return body;
    const values = { ...(body as Record<string, unknown>) };
    for (const field of ["category", "expiry_date", "serial_number"]) {
        const value = values[field];
        if (typeof value === "string" && !value.trim()) {
            values[field] = null;
        }
    }
    for (const field of ["supplier_UUIDs", "manufacturer_UUIDs"]) {
        if (typeof values[field] !== "string") continue;
        const raw = values[field].trim();
        if (!raw) {
            values[field] = [];
            continue;
        }
        try {
            const parsed: unknown = JSON.parse(raw);
            values[field] = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
            values[field] = raw.split(",").map((value) => value.trim());
        }
    }
    if (typeof values.min_stock_level === "string") {
        const raw = values.min_stock_level.trim();
        if (raw !== "") values.min_stock_level = Number(raw);
    }
    if (typeof values.initial_stock === "string") {
        try {
            values.initial_stock = JSON.parse(values.initial_stock);
        } catch {
            throw new HttpError(400, "Initial stock must be valid JSON");
        }
    }
    return values;
}

function requireInventoryManager(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const position = req.user?.position.position_name ?? "";
    const administrator =
        /\b(admin|administrator|accountable manager|president|ceo)\b/i.test(
            position,
        );
    const mechanic = /\b(mechanic|maintenance)\b/i.test(position);
    if (mechanic && !administrator) {
        discardUploadedImage(req.file);
        res.status(403).json({
            message: "You do not have permission to manage inventory",
        });
        return;
    }
    next();
}

function requireInventoryPhotoManager(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    if (!req.file) {
        next();
        return;
    }
    requireInventoryManager(req, res, next);
}

function requireRestockReviewer(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    if (!canReviewRestockRequests(req.user?.position.position_name ?? "")) {
        res.status(403).json({
            message: "You do not have permission to review restock requests",
        });
        return;
    }
    next();
}

// -----------------------------------------------------------------------------
// Locations (picker data for initial_stock, set stock, assign / return)

// GET /api/inventory/locations
// -> every location { location_UUID, location_name, storage_area }, ordered by
//    location_name then storage_area. A plain path, so it cannot collide with
//    /parts/:part_UUID.
inventoryRouter.get("/locations", async (_req, res) => {
    res.json(await listLocations());
});

// -----------------------------------------------------------------------------
// Restock request processing

inventoryRouter.post("/requests", async (req, res) => {
    const input = parseOrThrow(createRestockRequestSchema, req.body);
    const request = await createRestockRequest(input, req.user!.emp_UUID);
    res.status(201).json(request);
});

inventoryRouter.get("/requests", async (req, res) => {
    const filters = parseOrThrow(restockRequestListSchema, req.query);
    const can_review = canReviewRestockRequests(
        req.user!.position.position_name,
    );
    const result = await listRestockRequests(
        filters,
        req.user!.emp_UUID,
        can_review,
    );
    res.set("X-Total-Count", String(result.total)).json(result);
});

inventoryRouter.get("/requests/:request_UUID", async (req, res) => {
    const request_UUID = parseUuid(
        req.params.request_UUID,
        "restock request ID",
    );
    const can_review = canReviewRestockRequests(
        req.user!.position.position_name,
    );
    res.json(
        await getRestockRequest(
            request_UUID,
            req.user!.emp_UUID,
            can_review,
        ),
    );
});

inventoryRouter.post(
    "/requests/:request_UUID/decision",
    requireRestockReviewer,
    async (req, res) => {
        const request_UUID = parseUuid(
            req.params.request_UUID,
            "restock request ID",
        );
        const decision = parseOrThrow(decideRestockRequestSchema, req.body);
        res.json(
            await decideRestockRequest(
                request_UUID,
                req.user!.emp_UUID,
                decision,
            ),
        );
    },
);

// -----------------------------------------------------------------------------
// BE-02: create

// POST /api/inventory/parts
// body: { part_number, part_name, unit_of_measure, min_stock_level?, description?,
//         category?, expiry_date?, serial_number?, supplier_UUIDs?,
//         manufacturer_UUIDs?, initial_stock?: { location_UUID, quantity } }
inventoryRouter.post(
    "/parts",
    part_photo_upload.single("photo"),
    requireInventoryPhotoManager,
    async (req, res) => {
        let input: CreatePartInput;
        try {
            input = parseOrThrow(createPartSchema, normalizePartBody(req.body));
        } catch (error) {
            discardUploadedImage(req.file);
            throw error;
        }
        const part = await createPart(input, req.user!, req.file);
        res.status(201).json(part);
    },
);

// -----------------------------------------------------------------------------
// BE-03: retrieve

// GET /api/inventory/parts?search=&limit=&offset=&sort_by=&sort_order=
// -> paged parts with total stock, locations, suppliers and manufacturers
// Response: { total, records, page, pageSize, totalPages } when paging params provided
// -> array of parts (backward compatible) when only search provided
// Header: X-Total-Count (when paging params provided)
import { setTotalCountHeader } from "../lib/query.js";

inventoryRouter.get("/parts", async (req, res) => {
    const query = parseOrThrow(listPartsQuerySchema, req.query);

    // Check if this is a simple search request (backward compatible)
    const hasPagingParams = req.query.limit !== undefined || req.query.offset !== undefined;
    const hasSortParams = req.query.sort_by !== undefined || req.query.sort_order !== undefined;

    if (!hasPagingParams && !hasSortParams) {
        // Backward compatible: return array directly
        const parts = await listParts(typeof query.search === "string" ? query.search : undefined);
        res.json(parts);
        return;
    }

    // New paged response format
    const result = await listPartsWithQuery(query);
    setTotalCountHeader(res, result.total);
    res.json(result);
});

// GET /api/inventory/parts/:part_UUID  -> one part (404 if it does not exist)
inventoryRouter.get("/parts/:part_UUID", async (req, res) => {
    const part_UUID = parseUuid(req.params.part_UUID, "part ID");
    res.json(await getPart(part_UUID));
});

// -----------------------------------------------------------------------------
// BE-04: update

// PATCH /api/inventory/parts/:part_UUID
// body: any subset of part details; nullable fields can be cleared with null.
inventoryRouter.patch(
    "/parts/:part_UUID",
    part_photo_upload.single("photo"),
    requireInventoryPhotoManager,
    async (req, res) => {
        let part_UUID: string;
        let input: UpdatePartInput;
        try {
            part_UUID = parseUuid(req.params.part_UUID, "part ID");
            input = parseOrThrow(updatePartSchema, normalizePartBody(req.body));
        } catch (error) {
            discardUploadedImage(req.file);
            throw error;
        }
        const { part } = await updatePart(
            part_UUID,
            input,
            req.user!,
            req.file,
        );
        res.json(part);
    },
);

inventoryRouter.put(
    "/parts/:part_UUID/photo",
    requireInventoryManager,
    part_photo_upload.single("photo"),
    async (req, res) => {
        let part_UUID: string;
        try {
            part_UUID = parseUuid(req.params.part_UUID, "part ID");
        } catch (error) {
            discardUploadedImage(req.file);
            throw error;
        }
        const part = await savePartPhoto(part_UUID, req.file, req.user!);
        res.json(part);
    },
);

inventoryRouter.delete(
    "/parts/:part_UUID/photo",
    requireInventoryManager,
    async (req, res) => {
        const part_UUID = parseUuid(req.params.part_UUID, "part ID");
        const result = await deletePartPhoto(part_UUID, req.user!);
        res.json(result);
    },
);

inventoryRouter.post(
    "/parts/:part_UUID/decommission",
    requireInventoryManager,
    async (req, res) => {
        const part_UUID = parseUuid(req.params.part_UUID, "part ID");
        const { reason } = parseOrThrow(decommissionPartSchema, req.body);
        res.json(await decommissionPart(part_UUID, req.user!, reason));
    },
);

inventoryRouter.post(
    "/parts/:part_UUID/reactivate",
    requireInventoryManager,
    async (req, res) => {
        const part_UUID = parseUuid(req.params.part_UUID, "part ID");
        res.json(await reactivatePart(part_UUID, req.user!));
    },
);

// -----------------------------------------------------------------------------
// BE-06: quantity and availability

// GET /api/inventory/parts/:part_UUID/stock
// -> total + per-location quantity, with availability
inventoryRouter.get("/parts/:part_UUID/stock", async (req, res) => {
    const part_UUID = parseUuid(req.params.part_UUID, "part ID");
    res.json(await getStock(part_UUID));
});

// POST /api/inventory/parts/:part_UUID/stock/:location_UUID/receive
// Adds stock and records its receipt date, supplier and delivery reference.
inventoryRouter.post(
    "/parts/:part_UUID/stock/:location_UUID/receive",
    async (req, res) => {
        const part_UUID = parseUuid(req.params.part_UUID, "part ID");
        const location_UUID = parseUuid(
            req.params.location_UUID,
            "location ID",
        );
        const input = parseOrThrow(receiveStockSchema, req.body);
        const stock = await receiveStock(
            part_UUID,
            location_UUID,
            input,
            req.user!.emp_UUID,
        );
        res.status(201).json(stock);
    },
);

// PUT /api/inventory/parts/:part_UUID/stock/:location_UUID
// body: { quantity (whole number, 0 or more), remarks?, reference? }
// Sets the quantity at that location (creates the stock row if needed) and
// records the change and optional reference in the history.
// Availability follows the new quantity.
inventoryRouter.put(
    "/parts/:part_UUID/stock/:location_UUID",
    async (req, res) => {
        const part_UUID = parseUuid(req.params.part_UUID, "part ID");
        const location_UUID = parseUuid(
            req.params.location_UUID,
            "location ID",
        );
        const input = parseOrThrow(setStockSchema, req.body);
        const result = await setStock(
            part_UUID,
            location_UUID,
            input,
            req.user!.emp_UUID,
        );
        if (result.changed) {
            await recordAuditEvent(req.user!, {
                record_type: "InventoryStock",
                record_id: `${part_UUID}:${location_UUID}`,
                action: "UPDATE",
                summary: `Set stock for part ${part_UUID} at location ${location_UUID} to ${input.quantity}`,
            });
        }
        res.json(result.stock);
    },
);

// -----------------------------------------------------------------------------
// BE-05: aircraft <-> inventory

// POST /api/inventory/parts/:part_UUID/aircraft
// body: { aircraft_UUID, location_UUID, quantity (1+), issued_at?,
//         recipient?, reference?, remarks? }
// Assigns stock of the part to an aircraft (400/404 for invalid aircraft).
inventoryRouter.post("/parts/:part_UUID/aircraft", async (req, res) => {
    const part_UUID = parseUuid(req.params.part_UUID, "part ID");
    const input = parseOrThrow(assignToAircraftSchema, req.body);
    const assignment = await assignPartToAircraft(
        part_UUID,
        input,
        req.user!.emp_UUID,
    );
    await recordAuditEvent(req.user!, {
        record_type: "AircraftPartAssignment",
        record_id: `${part_UUID}:${input.aircraft_UUID}`,
        action: "ASSIGN",
        summary: `Assigned ${input.quantity} unit(s) of part ${part_UUID} to aircraft ${input.aircraft_UUID}`,
    });
    res.status(201).json(assignment);
});

// POST /api/inventory/parts/:part_UUID/aircraft/:aircraft_UUID/return
// body: { location_UUID, quantity (1+), remarks? }
inventoryRouter.post(
    "/parts/:part_UUID/aircraft/:aircraft_UUID/return",
    async (req, res) => {
        const part_UUID = parseUuid(req.params.part_UUID, "part ID");
        const aircraft_UUID = parseUuid(
            req.params.aircraft_UUID,
            "aircraft ID",
        );
        const input = parseOrThrow(returnFromAircraftSchema, req.body);
        const returned = await returnPartFromAircraft(
            part_UUID,
            aircraft_UUID,
            input,
            req.user!.emp_UUID,
        );
        await recordAuditEvent(req.user!, {
            record_type: "AircraftPartAssignment",
            record_id: `${part_UUID}:${aircraft_UUID}`,
            action: "RETURN",
            summary: `Returned ${input.quantity} unit(s) of part ${part_UUID} from aircraft ${aircraft_UUID}`,
        });
        res.json(returned);
    },
);

// GET /api/inventory/parts/:part_UUID/aircraft  -> aircraft this part is on
inventoryRouter.get("/parts/:part_UUID/aircraft", async (req, res) => {
    const part_UUID = parseUuid(req.params.part_UUID, "part ID");
    res.json(await listAircraftForPart(part_UUID));
});

// GET /api/inventory/aircraft/:aircraft_UUID/parts  -> inventory on an aircraft
inventoryRouter.get("/aircraft/:aircraft_UUID/parts", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await listPartsForAircraft(aircraft_UUID));
});

// -----------------------------------------------------------------------------
// BE-07: change / history records (read-only)

// History is append-only: only GET/HEAD reach the handlers below. Anything
// else (PUT, PATCH, DELETE, POST) is refused for every user.
function historyReadOnly(req: Request, res: Response, next: NextFunction) {
    if (req.method === "GET" || req.method === "HEAD") {
        next();
        return;
    }
    res.set("Allow", "GET, HEAD").status(405).json({
        message: "History records are read-only and cannot be modified",
    });
}
inventoryRouter.use("/transactions", historyReadOnly);
inventoryRouter.use("/parts/:part_UUID/history", historyReadOnly);
inventoryRouter.use("/changes", historyReadOnly);

// GET /api/inventory/changes
// query: q, action, from, to, limit, offset
// -> a merged, newest-first view of part audit events and stock transactions
inventoryRouter.get("/changes", requireInventoryManager, async (req, res) => {
    const filters = parseOrThrow(inventoryActivityQuerySchema, req.query);
    res.json(await listInventoryActivity(filters));
});

// GET /api/inventory/transactions
// query (all optional): part_UUID, status_UUID, location_UUID, aircraft_UUID,
//   transaction_type, from, to, limit (default 50, max 200), offset
// -> newest first; the X-Total-Count header holds the total match count
inventoryRouter.get("/transactions", async (req, res) => {
    const filters = parseOrThrow(historyQuerySchema, req.query);
    const { total, records } = await listHistory(filters);
    res.set("X-Total-Count", String(total)).json(records);
});

// GET /api/inventory/transactions/:transaction_UUID  -> one record (404 if missing)
inventoryRouter.get("/transactions/:transaction_UUID", async (req, res) => {
    const id = parseUuid(req.params.transaction_UUID, "transaction ID");
    res.json(await getHistoryRecord(id));
});

// GET /api/inventory/parts/:part_UUID/history  (same query options as above)
inventoryRouter.get("/parts/:part_UUID/history", async (req, res) => {
    const part_UUID = parseUuid(req.params.part_UUID, "part ID");
    const filters = parseOrThrow(historyQuerySchema, req.query);
    const { total, records } = await listPartHistory(part_UUID, filters);
    res.set("X-Total-Count", String(total)).json(records);
});
