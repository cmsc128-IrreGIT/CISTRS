import { Router } from "express";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    createAdRecord,
    createAdSchema,
    getAdRecord,
    listAdRecords,
    listAdRecordsWithQuery,
    listAdRecordsQuerySchema,
    updateAdRecord,
    updateAdSchema,
} from "../services/maintenance/ad-records.service.js";
import { getAircraftMaintenance } from "../services/maintenance/aircraft-maintenance.service.js";
import {
    createCpcpSchema,
    createCpcpTask,
    getCpcpTask,
    listCpcpTasks,
    listCpcpTasksWithQuery,
    listCpcpTasksQuerySchema,
    updateCpcpSchema,
    updateCpcpTask,
} from "../services/maintenance/cpcp-tasks.service.js";
import { listQuerySchema } from "../services/maintenance/shared.js";
import { formatPagedResponse, setTotalCountHeader } from "../lib/query.js";

// Mounted in server.ts behind requireAuth + requireFeature(FEATURE.Maintenance).
export const maintenanceRouter = Router();

// =============================================================================
// AD records (Airworthiness Directives)

// BE-09  POST /api/maintenance/ad-records
// body: { aircraft_UUID, mechanic_emp_UUID, faa_ad_number, subject, ad_category,
//         effective_date, compliance_method, mechanic_license_number,
//         amendment_number?, frequency?, date_of_compliance?, next_due_date?,
//         next_due_hours?, remarks?, pdf_link? }   (dates are YYYY-MM-DD)
maintenanceRouter.post("/ad-records", async (req, res) => {
    const input = parseOrThrow(createAdSchema, req.body);
    const record = await createAdRecord(input);
    await recordAuditEvent(req.user!, {
        record_type: "AdRecord",
        record_id: record.ad_UUID,
        action: "CREATE",
        summary: `Created AD record ${record.faa_ad_number}`,
    });
    res.status(201).json(record);
});

// BE-10  GET /api/maintenance/ad-records?aircraft_UUID=&limit=&offset=
// -> newest effective date first; X-Total-Count holds the total match count
// Backward-compatible: no paging params -> returns array; with paging params -> returns envelope + X-Total-Count
maintenanceRouter.get("/ad-records", async (req, res) => {
    const hasPagingParams =
        req.query.limit ||
        req.query.offset ||
        req.query.sort_by ||
        req.query.search;
    if (hasPagingParams) {
        const query = parseOrThrow(listAdRecordsQuerySchema, req.query);
        const result = await listAdRecordsWithQuery(query);
        setTotalCountHeader(res, result.total);
        return res.json(formatPagedResponse(result));
    }
    const filters = parseOrThrow(listQuerySchema, req.query);
    const { total, records } = await listAdRecords(filters);
    res.set("X-Total-Count", String(total)).json(records);
});

// BE-10  GET /api/maintenance/ad-records/:ad_UUID  (404 if it does not exist)
maintenanceRouter.get("/ad-records/:ad_UUID", async (req, res) => {
    const ad_UUID = parseUuid(req.params.ad_UUID, "AD record ID");
    res.json(await getAdRecord(ad_UUID));
});

// BE-11  PATCH /api/maintenance/ad-records/:ad_UUID
// body: any subset of the editable fields (null clears an optional field)
maintenanceRouter.patch("/ad-records/:ad_UUID", async (req, res) => {
    const ad_UUID = parseUuid(req.params.ad_UUID, "AD record ID");
    const input = parseOrThrow(updateAdSchema, req.body);
    const record = await updateAdRecord(ad_UUID, input);
    await recordAuditEvent(req.user!, {
        record_type: "AdRecord",
        record_id: ad_UUID,
        action: "UPDATE",
        summary: `Updated AD record ${record.faa_ad_number}`,
    });
    res.json(record);
});

// =============================================================================
// CPCP tasks (Corrosion Prevention and Control Program)

// BE-09  POST /api/maintenance/cpcp-tasks
// body: { aircraft_UUID, assigned_to, task_reference, description?, due_hours?,
//         due_date?, last_accomplished_date?, remarks? }
maintenanceRouter.post("/cpcp-tasks", async (req, res) => {
    const input = parseOrThrow(createCpcpSchema, req.body);
    const task = await createCpcpTask(input);
    await recordAuditEvent(req.user!, {
        record_type: "CpcpTask",
        record_id: task.cpcp_UUID,
        action: "CREATE",
        summary: `Created CPCP task ${task.task_reference}`,
    });
    res.status(201).json(task);
});

// BE-10  GET /api/maintenance/cpcp-tasks?aircraft_UUID=&limit=&offset=
// Backward-compatible: no paging params -> returns array; with paging params -> returns envelope + X-Total-Count
maintenanceRouter.get("/cpcp-tasks", async (req, res) => {
    const hasPagingParams =
        req.query.limit ||
        req.query.offset ||
        req.query.sort_by ||
        req.query.search;
    if (hasPagingParams) {
        const query = parseOrThrow(listCpcpTasksQuerySchema, req.query);
        const result = await listCpcpTasksWithQuery(query);
        setTotalCountHeader(res, result.total);
        return res.json(formatPagedResponse(result));
    }
    const filters = parseOrThrow(listQuerySchema, req.query);
    const { total, records } = await listCpcpTasks(filters);
    res.set("X-Total-Count", String(total)).json(records);
});

// BE-10  GET /api/maintenance/cpcp-tasks/:cpcp_UUID
maintenanceRouter.get("/cpcp-tasks/:cpcp_UUID", async (req, res) => {
    const cpcp_UUID = parseUuid(req.params.cpcp_UUID, "CPCP task ID");
    res.json(await getCpcpTask(cpcp_UUID));
});

// BE-11  PATCH /api/maintenance/cpcp-tasks/:cpcp_UUID
maintenanceRouter.patch("/cpcp-tasks/:cpcp_UUID", async (req, res) => {
    const cpcp_UUID = parseUuid(req.params.cpcp_UUID, "CPCP task ID");
    const input = parseOrThrow(updateCpcpSchema, req.body);
    const task = await updateCpcpTask(cpcp_UUID, input);
    await recordAuditEvent(req.user!, {
        record_type: "CpcpTask",
        record_id: cpcp_UUID,
        action: "UPDATE",
        summary: `Updated CPCP task ${task.task_reference}`,
    });
    res.json(task);
});

// =============================================================================
// One aircraft: status + every maintenance record + overdue count

// BE-10  GET /api/maintenance/aircraft/:aircraft_UUID
maintenanceRouter.get("/aircraft/:aircraft_UUID", async (req, res) => {
    const aircraft_UUID = parseUuid(req.params.aircraft_UUID, "aircraft ID");
    res.json(await getAircraftMaintenance(aircraft_UUID));
});
