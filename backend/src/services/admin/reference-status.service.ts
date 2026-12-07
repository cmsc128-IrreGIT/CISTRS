import { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { parseOrThrow, parseUuid } from "../../lib/validate.js";
import { HttpError } from "../../lib/httpError.js";
import { recordAuditEvent, type AuditActor } from "../audit.service.js";

type CatalogConfig = {
    table: string;
    id: string;
    name: string;
    detail?: string;
    organization?: boolean;
    reference?: boolean;
    required?: boolean;
    protected_names?: readonly string[];
};
const configs: Record<string, CatalogConfig> = {
    flight_types: {
        table: "flight_type",
        id: "flight_type_UUID",
        name: "type_name",
        detail: "description",
        required: true,
    },
    flight_statuses: {
        table: "flight_status",
        id: "flight_status_UUID",
        name: "status_name",
        detail: "description",
        required: true,
        protected_names: [
            "completed",
            "delayed",
            "cancelled",
            "canceled",
            "scheduled",
        ],
    },
    delay_categories: {
        table: "delay_category",
        id: "delay_category_UUID",
        name: "category_name",
        detail: "description",
    },
    suppliers: {
        table: "supplier",
        id: "organization_UUID",
        name: "organization_name",
        detail: "organization_location",
        organization: true,
    },
    manufacturers: {
        table: "manufacturer",
        id: "organization_UUID",
        name: "organization_name",
        detail: "organization_location",
        organization: true,
    },
    locations: {
        table: "inventory_location",
        id: "location_UUID",
        name: "location_name",
        detail: "storage_area",
        required: true,
    },
    aircraft_types: {
        table: "aircraft_type",
        id: "aircraft_type_UUID",
        name: "type_name",
        detail: "description",
        required: true,
    },
    personnel_categories: {
        table: "personnel_category",
        id: "personnel_category_UUID",
        name: "category_name",
        detail: "description",
        required: true,
        protected_names: [
            "pilot",
            "operations personnel",
            "aircraft maintenance technician",
            "inventory personnel",
            "quality / safety personnel",
        ],
    },
    license_types: {
        table: "license_type",
        id: "license_type_UUID",
        name: "license_type_name",
        detail: "description",
        required: true,
    },
    training_types: {
        table: "training_type",
        id: "training_type_UUID",
        name: "training_name",
        detail: "description",
        required: true,
    },
    training_providers: {
        table: "training_provider",
        id: "training_provider_UUID",
        name: "provider_name",
        required: true,
    },
    inventory_categories: {
        table: "reference_option",
        id: "id",
        name: "name",
        detail: "description",
        reference: true,
    },
    inventory_units: {
        table: "reference_option",
        id: "id",
        name: "name",
        detail: "description",
        reference: true,
        required: true,
    },
    departments: {
        table: "reference_option",
        id: "id",
        name: "name",
        detail: "description",
        reference: true,
    },
    maintenance_work_types: {
        table: "reference_option",
        id: "id",
        name: "name",
        detail: "description",
        reference: true,
    },
    aircraft_document_types: {
        table: "reference_option",
        id: "id",
        name: "name",
        detail: "description",
        reference: true,
    },
    ad_categories: {
        table: "reference_option",
        id: "id",
        name: "name",
        detail: "description",
        reference: true,
    },
};

type CatalogRow = {
    id: string;
    name: string;
    detail: string;
    enabled: boolean;
};
type CatalogDb = Pick<Prisma.TransactionClient, "$queryRaw">;
function getConfig(key: unknown): { key: string; config: CatalogConfig } {
    if (
        typeof key !== "string" ||
        !Object.prototype.hasOwnProperty.call(configs, key)
    )
        throw new HttpError(
            404,
            "Reference status management is not available for this catalog",
        );
    return { key, config: configs[key]! };
}
// These identifiers are selected only from the static configuration above.
const ident = (value: string) => Prisma.raw(`"${value}"`);
const scope = (key: string, config: CatalogConfig) =>
    config.reference ? Prisma.sql`r."catalog" = ${key}` : Prisma.sql`TRUE`;

function protection(config: CatalogConfig, row: CatalogRow) {
    return config.protected_names?.includes(
        row.name.trim().replace(/\s+/g, " ").toLowerCase(),
    )
        ? "This built-in value is required by system workflows."
        : undefined;
}

async function rowsFor(
    db: CatalogDb,
    key: string,
    config: CatalogConfig,
    id?: string,
) {
    const name_source = config.organization ? Prisma.raw("o") : Prisma.raw("r");
    const name = Prisma.sql`${name_source}.${ident(config.name)}`;
    const detail = config.detail
        ? Prisma.sql`COALESCE(${name_source}.${ident(config.detail)}, '')`
        : Prisma.sql`''`;
    const join = config.organization
        ? Prisma.sql`JOIN "organization" o ON o."organization_UUID" = r."organization_UUID"`
        : Prisma.empty;
    const one = id
        ? Prisma.sql`AND r.${ident(config.id)} = ${id}::uuid`
        : Prisma.empty;
    const lock = id ? Prisma.sql`FOR UPDATE OF r` : Prisma.empty;
    return db.$queryRaw<CatalogRow[]>(Prisma.sql`
        SELECT r.${ident(config.id)} AS id, ${name} AS name, ${detail} AS detail, r.is_active AS enabled
        FROM ${ident(config.table)} r ${join}
        WHERE ${scope(key, config)} ${one}
        ORDER BY ${name}, r.${ident(config.id)} ${lock}
    `);
}

export async function listManagedReferenceStatus(value: unknown) {
    const { key, config } = getConfig(value);
    const rows = await rowsFor(prisma, key, config);
    return rows.map((row) => {
        const disabled_reason = protection(config, row);
        return { ...row, can_disable: !disabled_reason, disabled_reason };
    });
}

export async function setManagedReferenceStatus(
    value: unknown,
    raw_id: unknown,
    body: unknown,
    actor: AuditActor,
) {
    const { key, config } = getConfig(value);
    const id = parseUuid(raw_id, "reference ID");
    const { enabled } = parseOrThrow(
        z.object({ enabled: z.boolean() }).strict(),
        body,
    );
    return prisma.$transaction(async (tx) => {
        // Serializes last-active checks and catalog creation with other status writes.
        await tx.$executeRaw(
            Prisma.sql`LOCK TABLE ${ident(config.table)} IN SHARE ROW EXCLUSIVE MODE`,
        );
        const [existing] = await rowsFor(tx, key, config, id);
        if (!existing) throw new HttpError(404, "Reference value not found");
        if (existing.enabled === enabled) return existing;
        if (!enabled) {
            const reason = protection(config, existing);
            if (reason) throw new HttpError(409, reason);
            if (config.required) {
                const [count] = await tx.$queryRaw<
                    { total: number }[]
                >(Prisma.sql`
                    SELECT count(*)::int AS total FROM ${ident(config.table)} r
                    WHERE ${scope(key, config)} AND r.is_active
                `);
                if (!count || count.total <= 1)
                    throw new HttpError(
                        409,
                        "At least one value in this catalog must remain enabled",
                    );
            }
            if (key === "locations") {
                const [stock, requests] = await Promise.all([
                    tx.inventoryStatus.count({
                        where: {
                            location_UUID: id,
                            current_quantity: { not: 0 },
                        },
                    }),
                    tx.inventoryRestockRequest.count({
                        where: { location_UUID: id, status: "PENDING" },
                    }),
                ]);
                if (stock || requests)
                    throw new HttpError(
                        409,
                        "This location still has stock or pending requests",
                    );
            }
        }
        await tx.$executeRaw(Prisma.sql`
            UPDATE ${ident(config.table)} r SET is_active = ${enabled}
            WHERE ${scope(key, config)} AND r.${ident(config.id)} = ${id}::uuid
        `);
        await recordAuditEvent(
            actor,
            {
                record_type: "ReferenceCatalog",
                record_id: id,
                action: enabled ? "REACTIVATE" : "DEACTIVATE",
                summary: `${enabled ? "Enabled" : "Disabled"} ${existing.name} in ${key}`,
                previous_values: { catalog: key, enabled: existing.enabled },
                updated_values: { catalog: key, enabled },
            },
            tx,
        );
        return { ...existing, enabled };
    });
}
