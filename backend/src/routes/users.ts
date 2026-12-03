import { Router } from "express";
import { parseOrThrow } from "../lib/validate.js";
import { recordAuditEvent } from "../services/audit.service.js";
import {
    createUserAccount,
    createUserSchema,
    changeEmployeePosition,
    changePositionFeaturesSchema,
    changePositionSchema,
    deactivateUserAccount,
    listAccountManagementAccess,
    listEligibleEmployees,
    listUsers,
    replacePositionFeatures,
    updateUserAccount,
    updateUserSchema,
} from "../services/user.service.js";

// Mounted in server.ts behind requireAuth + requireFeature(FEATURE.UserAccounts).
export const usersRouter = Router();

// GET /api/users
usersRouter.get("/", async (_req, res, next) => {
    try {
        res.json(await listUsers());
    } catch (error) {
        next(error);
    }
});

// Positions and active system features for account-management forms.
usersRouter.get("/access", async (_req, res, next) => {
    try {
        res.json(await listAccountManagementAccess());
    } catch (error) {
        next(error);
    }
});

// GET /api/users/eligible-employees
// Active employees with an active position and no account yet.
// Keep this above any /:id route added later, or "eligible-employees" would be read as an id.
usersRouter.get("/eligible-employees", async (_req, res, next) => {
    try {
        res.json(await listEligibleEmployees());
    } catch (error) {
        next(error);
    }
});

// POST /api/users
// Body: { emp_UUID, username, password }
usersRouter.post("/", async (req, res, next) => {
    try {
        const input = parseOrThrow(createUserSchema, req.body);
        const account = await createUserAccount(input);
        await recordAuditEvent(req.user!, {
            record_type: "UserAccount",
            record_id: account.account_UUID,
            action: "CREATE",
            summary: `Created user account ${account.username}`,
        });
        res.status(201).json(account);
    } catch (error) {
        next(error);
    }
});

// PATCH /api/users/:account_UUID
// Body may contain username and/or account_status.
usersRouter.patch("/:account_UUID", async (req, res, next) => {
    try {
        const input = parseOrThrow(updateUserSchema, req.body);
        if (
            req.user?.account_UUID === req.params.account_UUID &&
            input.account_status &&
            input.account_status !== "Active"
        ) {
            res.status(400).json({
                message: "You cannot deactivate or lock your own account",
            });
            return;
        }
        const account = await updateUserAccount(req.params.account_UUID, input);
        if (
            input.username !== undefined ||
            input.account_status !== undefined
        ) {
            await recordAuditEvent(req.user!, {
                record_type: "UserAccount",
                record_id: req.params.account_UUID,
                action:
                    input.account_status === "Inactive"
                        ? "DEACTIVATE"
                        : input.account_status === "Active"
                          ? "REACTIVATE"
                          : "UPDATE",
                summary:
                    input.account_status === "Inactive"
                        ? `Deactivated user account ${account.username}`
                        : `Updated user account ${account.username}`,
            });
        }
        if (input.position_UUID !== undefined) {
            await recordAuditEvent(req.user!, {
                record_type: "Employee",
                record_id: account.employee.emp_UUID,
                action: "UPDATE",
                summary: `Changed position for ${account.username}`,
            });
        }
        if (input.feature_UUIDs !== undefined) {
            await recordAuditEvent(req.user!, {
                record_type: "PositionFeatureAccess",
                record_id: account.employee.position.position_UUID,
                action: "UPDATE",
                summary: `Updated feature permissions for position ${account.employee.position.position_name}`,
            });
        }
        res.json(account);
    } catch (error) {
        next(error);
    }
});

// Status update alias.
usersRouter.patch("/:account_UUID/status", async (req, res, next) => {
    try {
        const input = parseOrThrow(
            updateUserSchema.pick({ account_status: true }),
            req.body,
        );
        if (
            req.user?.account_UUID === req.params.account_UUID &&
            input.account_status &&
            input.account_status !== "Active"
        ) {
            res.status(400).json({
                message: "You cannot deactivate or lock your own account",
            });
            return;
        }
        const account = await updateUserAccount(req.params.account_UUID, input);
        await recordAuditEvent(req.user!, {
            record_type: "UserAccount",
            record_id: req.params.account_UUID,
            action:
                input.account_status === "Inactive"
                    ? "DEACTIVATE"
                    : "REACTIVATE",
            summary:
                input.account_status === "Inactive"
                    ? `Deactivated user account ${account.username}`
                    : `Updated account status for ${account.username}`,
        });
        res.json(account);
    } catch (error) {
        next(error);
    }
});

// PATCH /api/users/:account_UUID/deactivate
usersRouter.patch("/:account_UUID/deactivate", async (req, res, next) => {
    try {
        if (req.user?.account_UUID === req.params.account_UUID) {
            res.status(400).json({
                message: "You cannot deactivate your own account",
            });
            return;
        }
        const account = await deactivateUserAccount(req.params.account_UUID);
        await recordAuditEvent(req.user!, {
            record_type: "UserAccount",
            record_id: req.params.account_UUID,
            action: "DEACTIVATE",
            summary: `Deactivated user account ${account.username}`,
        });
        res.json(account);
    } catch (error) {
        next(error);
    }
});

// PATCH /api/users/:account_UUID/position
// Body: { position_UUID }
usersRouter.patch("/:account_UUID/position", async (req, res, next) => {
    try {
        const input = parseOrThrow(changePositionSchema, req.body);
        const account = await changeEmployeePosition(
            req.params.account_UUID,
            input,
        );
        await recordAuditEvent(req.user!, {
            record_type: "Employee",
            record_id: account.employee.emp_UUID,
            action: "UPDATE",
            summary: `Changed position for user account ${account.username}`,
        });
        res.json(account);
    } catch (error) {
        next(error);
    }
});

// Direct account-position feature update alias.
// Body: { feature_UUIDs: [...] }
usersRouter.patch("/:account_UUID/features", async (req, res, next) => {
    try {
        const input = parseOrThrow(changePositionFeaturesSchema, req.body);
        const account = await updateUserAccount(req.params.account_UUID, {
            feature_UUIDs: input.feature_UUIDs,
        });
        await recordAuditEvent(req.user!, {
            record_type: "PositionFeatureAccess",
            record_id: account.employee.position.position_UUID,
            action: "UPDATE",
            summary: `Updated feature permissions for position ${account.employee.position.position_name}`,
        });
        res.json(account);
    } catch (error) {
        next(error);
    }
});

// PUT /api/users/positions/:position_UUID/features
// Replaces POSITION_FEATURE_ACCESS for the position.
// Body: { feature_UUIDs: [...] }
usersRouter.put(
    "/positions/:position_UUID/features",
    async (req, res, next) => {
        try {
            const input = parseOrThrow(changePositionFeaturesSchema, req.body);
            const position = await replacePositionFeatures(
                req.params.position_UUID,
                input,
            );
            await recordAuditEvent(req.user!, {
                record_type: "PositionFeatureAccess",
                record_id: req.params.position_UUID,
                action: "UPDATE",
                summary: `Updated feature permissions for position ${position.position_name}`,
            });
            res.json(position);
        } catch (error) {
            next(error);
        }
    },
);

// PATCH alias for clients that use patch-style permission updates.
usersRouter.patch(
    "/positions/:position_UUID/features",
    async (req, res, next) => {
        try {
            const input = parseOrThrow(changePositionFeaturesSchema, req.body);
            const position = await replacePositionFeatures(
                req.params.position_UUID,
                input,
            );
            await recordAuditEvent(req.user!, {
                record_type: "PositionFeatureAccess",
                record_id: req.params.position_UUID,
                action: "UPDATE",
                summary: `Updated feature permissions for position ${position.position_name}`,
            });
            res.json(position);
        } catch (error) {
            next(error);
        }
    },
);
