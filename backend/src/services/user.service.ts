import bcrypt from "bcryptjs";
import { z } from "zod";
import { env } from "../config/env.js";
import { HttpError } from "../lib/httpError.js";
import { prisma } from "../lib/prisma.js";
import {
    staffDirectorySelect,
    toStaffDirectoryEntry,
} from "./staff-directory.service.js";

// Rules for the request body of POST /api/users.
export const createUserSchema = z.object({
    emp_UUID: z.string().uuid("emp_UUID must be a valid UUID"),
    username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, "Username must be at least 3 characters")
        .max(50, "Username must be at most 50 characters")
        .regex(
            /^[a-z0-9._-]+$/,
            "Username may only contain letters, numbers, dots, underscores, and hyphens",
        ),
    password: z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(72, "Password must be at most 72 characters") // bcrypt ignores anything past 72 bytes
        .regex(/[A-Za-z]/, "Password must contain a letter")
        .regex(/[0-9]/, "Password must contain a number"),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
    .object({
        username: z
            .string()
            .trim()
            .toLowerCase()
            .min(3)
            .max(50)
            .regex(/^[a-z0-9._-]+$/)
            .optional(),
        account_status: z.enum(["Active", "Inactive", "Locked"]).optional(),
        position_UUID: z
            .string()
            .uuid("position_UUID must be a valid UUID")
            .optional(),
        feature_UUIDs: z
            .array(z.string().uuid("Each feature_UUID must be a valid UUID"))
            .optional(),
    })
    .refine(
        (input) =>
            input.username !== undefined ||
            input.account_status !== undefined ||
            input.position_UUID !== undefined ||
            input.feature_UUIDs !== undefined,
        { message: "At least one account field must be provided" },
    );

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const changePositionSchema = z.object({
    position_UUID: z.string().uuid("position_UUID must be a valid UUID"),
});

export type ChangePositionInput = z.infer<typeof changePositionSchema>;

export const changePositionFeaturesSchema = z.object({
    feature_UUIDs: z.array(
        z.string().uuid("Each feature_UUID must be a valid UUID"),
    ),
});

export type ChangePositionFeaturesInput = z.infer<
    typeof changePositionFeaturesSchema
>;

// Create an account for an existing employee.
export async function createUserAccount(input: CreateUserInput) {
    // 1. The employee must exist, be active, and not have an account yet.
    const employee = await prisma.employee.findUnique({
        where: { emp_UUID: input.emp_UUID },
        select: {
            record_status: true,
            user_account: {
                select: { account_UUID: true },
            },
            position: {
                select: { is_active: true },
            },
        },
    });

    if (!employee) throw new HttpError(404, "Employee not found");

    if (employee.record_status !== "Active") {
        throw new HttpError(
            400,
            "Cannot create an account for an inactive employee",
        );
    }

    // The employee's position must be active.
    if (!employee.position.is_active) {
        throw new HttpError(
            400,
            "Cannot create an account for an employee with an inactive position",
        );
    }

    if (employee.user_account) {
        throw new HttpError(409, "This employee already has a user account");
    }

    // 2. The username must be free.
    const usernameTaken = await prisma.userAccount.findUnique({
        where: { username: input.username },
        select: { account_UUID: true },
    });
    if (usernameTaken) throw new HttpError(409, "Username is already taken");

    // 3. Create the account.
    // The employee's existing position determines their system access.
    const password_hash = await bcrypt.hash(input.password, env.bcryptRounds);

    const account = await prisma.userAccount.create({
        data: {
            emp_UUID: input.emp_UUID,
            username: input.username,
            password_hash,
            account_status: "Active",
        },
        select: {
            account_UUID: true,
            emp_UUID: true,
            username: true,
            account_status: true,
            created_at: true,
            employee: {
                select: {
                    emp_number: true,
                    position: {
                        select: {
                            position_UUID: true,
                            position_name: true,
                            features: {
                                where: { feature: { is_active: true } },
                                select: {
                                    feature: {
                                        select: {
                                            feature_UUID: true,
                                            feature_name: true,
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
    });

    // Never return password_hash.
    return account;
}

// Active positions available for account-management display.
export function listPositions() {
    return prisma.position.findMany({
        where: { is_active: true },
        orderBy: { position_name: "asc" },
        select: {
            position_UUID: true,
            position_name: true,
            description: true,
        },
    });
}

// Employees an account can be created for right now. Same checks as
// createUserAccount: active employee, active position, no account yet.
// Returns the same fields as the staff directory, ordered by last then first name.
export async function listEligibleEmployees() {
    const employees = await prisma.employee.findMany({
        where: {
            record_status: "Active",
            user_account: { is: null },
            position: { is_active: true },
        },
        orderBy: [{ l_name: "asc" }, { f_name: "asc" }],
        select: staffDirectorySelect,
    });

    return employees.map(toStaffDirectoryEntry);
}

const accountSummary = {
    account_UUID: true,
    username: true,
    account_status: true,
    last_login_at: true,
    employee: {
        select: {
            emp_UUID: true,
            emp_number: true,
            f_name: true,
            m_name: true,
            l_name: true,
            suffix: true,
            position: {
                select: {
                    position_UUID: true,
                    position_name: true,
                    features: {
                        where: { feature: { is_active: true } },
                        select: {
                            feature: {
                                select: {
                                    feature_UUID: true,
                                    feature_name: true,
                                },
                            },
                        },
                    },
                },
            },
        },
    },
} as const;

// List all accounts with their employee and position information.
// password_hash is never selected.
export async function listUsers() {
    return prisma.userAccount.findMany({
        orderBy: { username: "asc" },
        select: accountSummary,
    });
}

export async function updateUserAccount(
    account_UUID: string,
    input: UpdateUserInput,
) {
    const currentAccount = await prisma.userAccount.findUnique({
        where: { account_UUID },
        select: {
            username: true,
            account_status: true,
            employee: { select: { position_UUID: true } },
        },
    });
    if (!currentAccount) throw new HttpError(404, "User account not found");

    const usernameChanged =
        input.username !== undefined &&
        input.username !== currentAccount.username;
    const statusChanged =
        input.account_status !== undefined &&
        input.account_status !== currentAccount.account_status;

    if (usernameChanged) {
        const usernameTaken = await prisma.userAccount.findFirst({
            where: {
                username: input.username,
                NOT: { account_UUID },
            },
            select: { account_UUID: true },
        });
        if (usernameTaken)
            throw new HttpError(409, "Username is already taken");
    }

    const positionResult =
        input.position_UUID !== undefined
            ? await changeEmployeePosition(account_UUID, {
                  position_UUID: input.position_UUID,
              })
            : { changed: false };

    const targetPositionUUID =
        input.position_UUID ?? currentAccount.employee.position_UUID;
    const featureResult =
        input.feature_UUIDs !== undefined
            ? await replacePositionFeatures(targetPositionUUID, {
                  feature_UUIDs: input.feature_UUIDs,
              })
            : { changed: false };

    const account =
        usernameChanged || statusChanged
            ? await prisma.userAccount.update({
                  where: { account_UUID },
                  data: {
                      ...(usernameChanged ? { username: input.username } : {}),
                      ...(statusChanged
                          ? { account_status: input.account_status }
                          : {}),
                  },
                  select: accountSummary,
              })
            : await prisma.userAccount.findUniqueOrThrow({
                  where: { account_UUID },
                  select: accountSummary,
              });

    return {
        account,
        changes: {
            username: usernameChanged,
            account_status: statusChanged,
            position: positionResult.changed,
            feature_access: featureResult.changed,
        },
    };
}

export async function deactivateUserAccount(account_UUID: string) {
    return updateUserAccount(account_UUID, { account_status: "Inactive" });
}

export async function changeEmployeePosition(
    account_UUID: string,
    input: ChangePositionInput,
) {
    const account = await prisma.userAccount.findUnique({
        where: { account_UUID },
        select: {
            emp_UUID: true,
            employee: { select: { position_UUID: true } },
        },
    });
    if (!account) throw new HttpError(404, "User account not found");

    const position = await prisma.position.findUnique({
        where: { position_UUID: input.position_UUID },
        select: { position_UUID: true, is_active: true },
    });
    if (!position) throw new HttpError(404, "Position not found");
    if (!position.is_active) {
        throw new HttpError(400, "Cannot assign an inactive position");
    }

    const changed =
        account.employee.position_UUID !== position.position_UUID;
    if (changed) {
        await prisma.employee.update({
            where: { emp_UUID: account.emp_UUID },
            data: { position_UUID: position.position_UUID },
        });
    }

    return {
        account: await prisma.userAccount.findUniqueOrThrow({
            where: { account_UUID },
            select: accountSummary,
        }),
        changed,
    };
}

export async function listAccountManagementAccess() {
    const [positions, features] = await Promise.all([
        prisma.position.findMany({
            where: { is_active: true },
            orderBy: { position_name: "asc" },
            select: {
                position_UUID: true,
                position_name: true,
                features: {
                    select: {
                        feature_UUID: true,
                    },
                },
            },
        }),
        prisma.systemFeature.findMany({
            where: { is_active: true },
            orderBy: { feature_name: "asc" },
            select: {
                feature_UUID: true,
                feature_name: true,
                description: true,
            },
        }),
    ]);

    return { positions, features };
}

export async function replacePositionFeatures(
    position_UUID: string,
    input: ChangePositionFeaturesInput,
) {
    const position = await prisma.position.findUnique({
        where: { position_UUID },
        select: { position_UUID: true, is_active: true },
    });
    if (!position) throw new HttpError(404, "Position not found");
    if (!position.is_active) {
        throw new HttpError(
            400,
            "Cannot change features for an inactive position",
        );
    }

    const uniqueFeatureUUIDs = [...new Set(input.feature_UUIDs)];
    if (uniqueFeatureUUIDs.length === 0) {
        throw new HttpError(400, "A position must have at least one feature");
    }

    const features = await prisma.systemFeature.findMany({
        where: {
            feature_UUID: { in: uniqueFeatureUUIDs },
            is_active: true,
        },
        select: { feature_UUID: true },
    });
    if (features.length !== uniqueFeatureUUIDs.length) {
        throw new HttpError(400, "One or more feature permissions are invalid");
    }

    const currentFeatures = await prisma.positionFeatureAccess.findMany({
        where: { position_UUID },
        select: { feature_UUID: true },
    });
    const currentFeatureUUIDs = new Set(
        currentFeatures.map(({ feature_UUID }) => feature_UUID),
    );
    const nextFeatureUUIDs = new Set(uniqueFeatureUUIDs);
    const changed =
        currentFeatureUUIDs.size !== nextFeatureUUIDs.size ||
        [...currentFeatureUUIDs].some(
            (feature_UUID) => !nextFeatureUUIDs.has(feature_UUID),
        );

    if (changed) {
        await prisma.$transaction([
            prisma.positionFeatureAccess.deleteMany({
                where: { position_UUID },
            }),
            prisma.positionFeatureAccess.createMany({
                data: uniqueFeatureUUIDs.map((feature_UUID) => ({
                    position_UUID,
                    feature_UUID,
                })),
            }),
        ]);
    }

    return {
        position: await prisma.position.findUniqueOrThrow({
            where: { position_UUID },
            select: {
                position_UUID: true,
                position_name: true,
                features: {
                    where: { feature: { is_active: true } },
                    select: {
                        feature: {
                            select: {
                                feature_UUID: true,
                                feature_name: true,
                                description: true,
                            },
                        },
                    },
                },
            },
        }),
        changed,
    };
}
