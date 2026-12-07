import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { parseOrThrow } from "../../lib/validate.js";
import { HttpError } from "../../lib/httpError.js";
import { isPrismaError } from "../../lib/dbErrors.js";
import { recordAuditEvent, type AuditActor } from "../audit.service.js";

const nameField = z
    .string()
    .trim()
    .transform((value) => value.replace(/\s+/g, " "))
    .pipe(z.string().min(1).max(100));
const description = z.string().trim().max(500).default("");

export async function createExistingCatalog(
    kind: string,
    body: unknown,
    actor: AuditActor,
) {
    try {
        return await prisma.$transaction(async (tx) => {
            let result: { id: string; name: string };
            switch (kind) {
                case "aircraft-types": {
                    const input = parseOrThrow(
                        z
                            .object({
                                type_name: nameField,
                                description: description,
                            })
                            .strict(),
                        body,
                    );
                    const row = await tx.aircraftType.create({
                        data: {
                            type_name: input.type_name,
                            description: input.description,
                        },
                    });
                    result = {
                        id: row.aircraft_type_UUID,
                        name: row.type_name,
                    };
                    break;
                }
                case "bases": {
                    const input = parseOrThrow(
                        z
                            .object({
                                base_name: nameField,
                                base_location: nameField,
                            })
                            .strict(),
                        body,
                    );
                    const row = await tx.base.create({
                        data: {
                            base_name: input.base_name,
                            base_location: input.base_location,
                        },
                    });
                    result = { id: row.base_UUID, name: row.base_name };
                    break;
                }
                case "license-types": {
                    const input = parseOrThrow(
                        z
                            .object({
                                name: nameField,
                                description: description,
                            })
                            .strict(),
                        body,
                    );
                    const row = await tx.licenseType.create({
                        data: {
                            license_type_name: input.name,
                            description: input.description,
                        },
                    });
                    result = {
                        id: row.license_type_UUID,
                        name: row.license_type_name,
                    };
                    break;
                }
                case "training-types": {
                    const input = parseOrThrow(
                        z
                            .object({
                                name: nameField,
                                description: description,
                            })
                            .strict(),
                        body,
                    );
                    const row = await tx.trainingType.create({
                        data: {
                            training_name: input.name,
                            description: input.description,
                        },
                    });
                    result = {
                        id: row.training_type_UUID,
                        name: row.training_name,
                    };
                    break;
                }
                case "training-providers": {
                    const input = parseOrThrow(
                        z.object({ name: nameField }).strict(),
                        body,
                    );
                    const row = await tx.trainingProvider.create({
                        data: { provider_name: input.name },
                    });
                    result = {
                        id: row.training_provider_UUID,
                        name: row.provider_name,
                    };
                    break;
                }
                default:
                    throw new HttpError(404, "Unknown reference catalog");
            }
            await recordAuditEvent(
                actor,
                {
                    record_type: "ReferenceCatalog",
                    record_id: result.id,
                    action: "CREATE",
                    summary: `Added ${result.name} to ${kind}`,
                    updated_values: { catalog: kind, ...result },
                },
                tx,
            );
            return result;
        });
    } catch (error) {
        if (isPrismaError(error) && error.code === "P2002")
            throw new HttpError(409, "This reference value already exists");
        throw error;
    }
}
