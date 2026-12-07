import { z } from "zod";
import { FEATURE } from "../../config/permissions.js";
import { employeeFullName } from "../../lib/employeeName.js";
import { HttpError } from "../../lib/httpError.js";
import { prisma } from "../../lib/prisma.js";
import { EVENT } from "../notification/shared.js";

const categories = [
    "Personal information",
    "Work information",
    "Contact information",
    "Licenses",
    "Training",
    "Medical",
    "Documents",
    "Flight hours",
    "Other",
] as const;

export const correctionRequestSchema = z
    .object({
        category: z.enum(categories),
        correction: z
            .string()
            .trim()
            .min(1, "Describe the requested correction")
            .max(1000),
    })
    .strict();

export function canReadPersonnelCorrection(features: readonly string[]) {
    return (
        features.includes(FEATURE.Personnel) &&
        features.includes(FEATURE.UserAccounts)
    );
}

export async function sendPersonnelCorrection(
    employeeId: string,
    input: z.infer<typeof correctionRequestSchema>,
) {
    return prisma.$transaction(async (tx) => {
        const sender = await tx.employee.findFirst({
            where: {
                emp_UUID: employeeId,
                record_status: "Active",
                position: { is_active: true },
                user_account: { is: { account_status: "Active" } },
            },
            select: {
                emp_UUID: true,
                emp_number: true,
                f_name: true,
                m_name: true,
                l_name: true,
                suffix: true,
            },
        });
        if (!sender)
            throw new HttpError(403, "An active personnel account is required");
        // Availability is an effective baseline for active positions on this branch.
        // Require both administrative grants AND actual inbox access, never a position name.
        const recipients = await tx.employee.findMany({
            where: {
                emp_UUID: { not: employeeId },
                record_status: "Active",
                user_account: { is: { account_status: "Active" } },
                position: {
                    is_active: true,
                    AND: [
                        FEATURE.Personnel,
                        FEATURE.UserAccounts,
                        FEATURE.Notifications,
                    ].map((feature_name) => ({
                        features: {
                            some: {
                                feature: { feature_name, is_active: true },
                            },
                        },
                    })),
                },
            },
            select: { emp_UUID: true },
        });
        if (!recipients.length)
            throw new HttpError(
                503,
                "No personnel administrator is currently configured to receive requests. Please contact your administrator directly.",
            );
        // Provision the event type on first use. No new model, schema migration or seed reset.
        const type = await tx.notificationType.upsert({
            where: { event_code: EVENT.PER_CORRECTION_REQUESTED },
            create: {
                event_code: EVENT.PER_CORRECTION_REQUESTED,
                category: "Personnel",
                description: "Personnel record correction request",
                default_severity: "Info",
                threshold_days: [],
                notify_subject: false,
                whatsapp_template: null,
            },
            update: {},
            select: { type_UUID: true },
        });
        // Explicit recipients rather than the scheduled notification helper: only current
        // administrators may see these private messages. Never queue WhatsApp delivery.
        const message =
            employeeFullName(sender) +
            " (" +
            sender.emp_number +
            ") requested a correction.\nCategory: " +
            input.category +
            "\nRequested correction: " +
            input.correction;
        const notification = await tx.notification.create({
            data: {
                type_UUID: type.type_UUID,
                severity: "Info",
                title: "Personnel correction request",
                message,
                recipients: {
                    create: recipients.map(({ emp_UUID }) => ({
                        emp_UUID,
                        whatsapp_status: null,
                    })),
                },
            },
            select: { notification_UUID: true },
        });
        return { notification_UUID: notification.notification_UUID };
    });
}
