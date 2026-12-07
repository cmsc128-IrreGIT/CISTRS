import { listReferenceOptions } from "../services/reference_options.service.js";
import { Router } from "express";
import {
    listAircraftWithStatus,
    listAircraftWithQuery,
    listAircraftQuerySchema,
} from "../services/aircraft.service.js";
import { listLookups } from "../services/lookups.service.js";
import { parseOrThrow } from "../lib/validate.js";
import { formatPagedResponse, setTotalCountHeader } from "../lib/query.js";

// Any authenticated account can read them, so no requireFeature is applied (see server.ts).
export const lookupsRouter = Router();

// GET /api/lookups
lookupsRouter.get("/", async (_req, res) => {
    res.json(await listLookups());
});

// GET /api/lookups/aircraft  -> every aircraft with its current status and hours
// Same data as the gated GET /api/aircraft, but open to any authenticated account so that
// logbook, maintenance and inventory pickers work without the Aircraft feature.
// Backward-compatible: no paging params -> returns array; with paging params -> returns envelope + X-Total-Count
lookupsRouter.get("/aircraft", async (req, res) => {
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

lookupsRouter.get("/reference-options/:catalog", async (req, res) => {
    res.json(await listReferenceOptions(req.params.catalog));
});
