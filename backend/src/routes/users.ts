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
        const result = await updateUserAccount(
            req.params.account_UUID,
            input,
        );
        const { account, changes } = result;
        if (changes.username || changes.account_status) {
            const statusChanged = changes.account_status;
            await recordAuditEvent(req.user!, {
                record_type: "UserAccount",
                record_id: req.params.account_UUID,
                action:
                    statusChanged && input.account_status === "Inactive"
                        ? "DEACTIVATE"
                        : statusChanged && input.account_status === "Active"
                          ? "REACTIVATE"
                          : "UPDATE",
                summary:
                    statusChanged && input.account_status === "Inactive"
                        ? `Deactivated user account ${account.username}`
                        : statusChanged && input.account_status === "Active"
                          ? `Reactivated user account ${account.username}`
                          : statusChanged &&
                              input.account_status === "Locked"
                            ? `Locked user account ${account.username}`
                            : `Updated user account ${account.username}`,
            });
        }
        if (changes.position) {
            await recordAuditEvent(req.user!, {
                record_type: "Employee",
                record_id: account.employee.emp_UUID,
                action: "UPDATE",
                summary: `Changed position for ${account.username}`,
            });
        }
        if (changes.feature_access) {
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
        const result = await updateUserAccount(
            req.params.account_UUID,
            input,
        );
        if (result.changes.account_status) {
            const status = input.account_status;
            await recordAuditEvent(req.user!, {
                record_type: "UserAccount",
                record_id: req.params.account_UUID,
                action:
                    status === "Inactive"
                        ? "DEACTIVATE"
                        : status === "Active"
                          ? "REACTIVATE"
                          : "UPDATE",
                summary:
                    status === "Inactive"
                        ? `Deactivated user account ${result.account.username}`
                        : status === "Active"
                          ? `Reactivated user account ${result.account.username}`
                          : `Locked user account ${result.account.username}`,
            });
        }
        res.json(result.account);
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
        const result = await deactivateUserAccount(req.params.account_UUID);
        if (result.changes.account_status) {
            await recordAuditEvent(req.user!, {
                record_type: "UserAccount",
                record_id: req.params.account_UUID,
                action: "DEACTIVATE",
                summary: `Deactivated user account ${result.account.username}`,
            });
        }
        res.json(result.account);
    } catch (error) {
        next(error);
    }
});

// PATCH /api/users/:account_UUID/position
// Body: { position_UUID }
usersRouter.patch("/:account_UUID/position", async (req, res, next) => {
    try {
        const input = parseOrThrow(changePositionSchema, req.body);
        const result = await changeEmployeePosition(
            req.params.account_UUID,
            input,
        );
        if (result.changed) {
            await recordAuditEvent(req.user!, {
                record_type: "Employee",
                record_id: result.account.employee.emp_UUID,
                action: "UPDATE",
                summary: `Changed position for user account ${result.account.username}`,
            });
        }
        res.json(result.account);
    } catch (error) {
        next(error);
    }
});

// Direct account-position feature update alias.
// Body: { feature_UUIDs: [...] }
usersRouter.patch("/:account_UUID/features", async (req, res, next) => {
    try {
        const input = parseOrThrow(changePositionFeaturesSchema, req.body);
        const result = await updateUserAccount(req.params.account_UUID, {
            feature_UUIDs: input.feature_UUIDs,
        });
        if (result.changes.feature_access) {
            await recordAuditEvent(req.user!, {
                record_type: "PositionFeatureAccess",
                record_id: result.account.employee.position.position_UUID,
                action: "UPDATE",
                summary: `Updated feature permissions for position ${result.account.employee.position.position_name}`,
            });
        }
        res.json(result.account);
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
            const result = await replacePositionFeatures(
                req.params.position_UUID,
                input,
            );
            if (result.changed) {
                await recordAuditEvent(req.user!, {
                    record_type: "PositionFeatureAccess",
                    record_id: req.params.position_UUID,
                    action: "UPDATE",
                    summary: `Updated feature permissions for position ${result.position.position_name}`,
                });
            }
            res.json(result.position);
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
            const result = await replacePositionFeatures(
                req.params.position_UUID,
                input,
            );
            if (result.changed) {
                await recordAuditEvent(req.user!, {
                    record_type: "PositionFeatureAccess",
                    record_id: req.params.position_UUID,
                    action: "UPDATE",
                    summary: `Updated feature permissions for position ${result.position.position_name}`,
                });
            }
            res.json(result.position);
        } catch (error) {
            next(error);
        }
    },
);
