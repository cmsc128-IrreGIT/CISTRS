import { Router } from "express";
import { parseOrThrow } from "../lib/validate.js";
import {
    auditQuerySchema,
    listAuditEvents,
} from "../services/audit.service.js";

export const auditRouter = Router();

auditRouter.get("/", async (req, res, next) => {
    try {
        const query = parseOrThrow(auditQuerySchema, req.query);
        const result = await listAuditEvents(query);
        res.set("X-Total-Count", String(result.total)).json(result);
    } catch (error) {
        next(error);
    }
});
