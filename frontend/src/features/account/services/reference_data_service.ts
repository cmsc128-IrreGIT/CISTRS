import { api } from "../../../shared/api/client";

export const reference_modules = [
    "Logbook",
    "Inventory",
    "Aircraft",
    "Personnel",
    "Maintenance",
    "Qualifications",
    "User Accounts",
] as const;
export type ReferenceModule = (typeof reference_modules)[number];
export type ReferenceCatalog = {
    key: string;
    module: ReferenceModule;
    label: string;
    singular: string;
    read_path: string;
    endpoint?: string;
    id: string;
    name: string;
    detail?: string;
    name_label: string;
    detail_label: string;
    max: number;
    detail_max: number;
    required_detail: boolean;
    note?: string;
};

export const reference_catalogs: readonly ReferenceCatalog[] = [
    {
        key: "flight_types",
        module: "Logbook",
        label: "Flight types",
        singular: "flight type",
        read_path: "/lookups",
        id: "flight_type_UUID",
        name: "type_name",
        name_label: "Type name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        endpoint: "flight-types",
    },
    {
        key: "flight_statuses",
        module: "Logbook",
        label: "Flight statuses",
        singular: "flight status",
        read_path: "/lookups",
        id: "flight_status_UUID",
        name: "status_name",
        name_label: "Status name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        endpoint: "flight-statuses",
        note: "Use only approved flight statuses. New names do not create new workflow behavior.",
    },
    {
        key: "delay_categories",
        module: "Logbook",
        label: "Delay categories",
        singular: "delay category",
        read_path: "/lookups",
        id: "delay_category_UUID",
        name: "category_name",
        name_label: "Category name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        endpoint: "delay-categories",
    },
    {
        key: "suppliers",
        module: "Inventory",
        label: "Suppliers",
        singular: "supplier",
        read_path: "/lookups",
        id: "organization_UUID",
        name: "organization_name",
        name_label: "Organization name",
        detail_label: "Organization location",
        max: 150,
        detail_max: 150,
        required_detail: true,
        detail: "organization_location",
        endpoint: "suppliers",
    },
    {
        key: "manufacturers",
        module: "Inventory",
        label: "Manufacturers",
        singular: "manufacturer",
        read_path: "/lookups",
        id: "organization_UUID",
        name: "organization_name",
        name_label: "Organization name",
        detail_label: "Organization location",
        max: 150,
        detail_max: 150,
        required_detail: true,
        detail: "organization_location",
        endpoint: "manufacturers",
    },
    {
        key: "locations",
        module: "Inventory",
        label: "Locations & storage areas",
        singular: "location",
        read_path: "/admin/reference-lists/locations",
        id: "location_UUID",
        name: "location_name",
        name_label: "Location name",
        detail_label: "Storage area",
        max: 100,
        detail_max: 100,
        required_detail: true,
        detail: "storage_area",
        endpoint: "locations",
    },
    {
        key: "aircraft_types",
        module: "Aircraft",
        label: "Aircraft types",
        singular: "aircraft type",
        read_path: "/lookups",
        id: "aircraft_type_UUID",
        name: "type_name",
        name_label: "Type name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        endpoint: "aircraft-types",
    },
    {
        key: "aircraft_statuses",
        module: "Aircraft",
        label: "Aircraft statuses",
        singular: "aircraft status",
        read_path: "/lookups",
        id: "aircraft_status_UUID",
        name: "status_name",
        name_label: "Status name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        note: "Aircraft statuses are system-controlled because they affect operational availability.",
    },
    {
        key: "personnel_categories",
        module: "Personnel",
        label: "Personnel categories",
        singular: "personnel category",
        read_path: "/lookups",
        id: "personnel_category_UUID",
        name: "category_name",
        name_label: "Category name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        endpoint: "personnel-categories",
        note: "Use approved personnel categories. Some classifications affect personnel and pilot workflows.",
    },
    {
        key: "employment_statuses",
        module: "Personnel",
        label: "Employment statuses",
        singular: "employment status",
        read_path: "/lookups",
        id: "emp_status_UUID",
        name: "status_name",
        name_label: "Status name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        note: "Employment statuses are system-controlled to maintain consistent personnel records and employment classifications.",
    },
    {
        key: "bases",
        module: "Personnel",
        label: "Bases",
        singular: "base",
        read_path: "/admin/reference-lists/bases",
        id: "base_UUID",
        name: "base_name",
        name_label: "Base name",
        detail_label: "Base location",
        max: 100,
        detail_max: 100,
        required_detail: true,
        detail: "base_location",
        note: "Disabled bases remain on existing records but cannot be selected for new assignments.",
        endpoint: "bases",
    },
    {
        key: "license_types",
        module: "Qualifications",
        label: "License types",
        singular: "license type",
        read_path: "/admin/reference-lists/license-types",
        id: "id",
        name: "name",
        name_label: "Name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        endpoint: "license-types",
        detail: "description",
    },
    {
        key: "renewal_statuses",
        module: "Qualifications",
        label: "Renewal statuses",
        singular: "renewal status",
        read_path: "/admin/reference-lists/renewal-statuses",
        id: "id",
        name: "name",
        name_label: "Name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        note: "Renewal statuses are system-controlled to maintain consistent qualification validity and renewal tracking.",
    },
    {
        key: "training_types",
        module: "Qualifications",
        label: "Training types",
        singular: "training type",
        read_path: "/admin/reference-lists/training-types",
        id: "id",
        name: "name",
        name_label: "Name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        endpoint: "training-types",
        detail: "description",
    },
    {
        key: "training_providers",
        module: "Qualifications",
        label: "Training providers",
        singular: "training provider",
        read_path: "/admin/reference-lists/training-providers",
        id: "id",
        name: "name",
        name_label: "Name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        endpoint: "training-providers",
    },
    {
        key: "positions",
        module: "User Accounts",
        label: "Positions",
        singular: "position",
        read_path: "/lookups",
        id: "position_UUID",
        name: "position_name",
        name_label: "Position name",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
        detail: "description",
        note: "Only active positions are shown here. Positions are linked to user roles and permissions; manage feature access in User Accounts.",
    },
    {
        key: "inventory_categories",
        module: "Inventory",
        label: "Categories",
        singular: "category",
        read_path: "/lookups/reference-options/inventory_categories",
        endpoint: "reference-options/inventory_categories",
        id: "id",
        name: "name",
        detail: "description",
        name_label: "Category",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
    },
    {
        key: "inventory_units",
        module: "Inventory",
        label: "Units of measurement",
        singular: "unit",
        read_path: "/lookups/reference-options/inventory_units",
        endpoint: "reference-options/inventory_units",
        id: "id",
        name: "name",
        detail: "description",
        name_label: "Unit",
        detail_label: "Description",
        max: 20,
        detail_max: 500,
        required_detail: false,
    },
    {
        key: "departments",
        module: "Personnel",
        label: "Departments",
        singular: "department",
        read_path: "/lookups/reference-options/departments",
        endpoint: "reference-options/departments",
        id: "id",
        name: "name",
        detail: "description",
        name_label: "Department",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
    },
    {
        key: "maintenance_work_types",
        module: "Maintenance",
        label: "Work types",
        singular: "work type",
        read_path: "/lookups/reference-options/maintenance_work_types",
        endpoint: "reference-options/maintenance_work_types",
        id: "id",
        name: "name",
        detail: "description",
        name_label: "Work type",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
    },
    {
        key: "aircraft_document_types",
        module: "Aircraft",
        label: "Document types",
        singular: "document type",
        read_path: "/lookups/reference-options/aircraft_document_types",
        endpoint: "reference-options/aircraft_document_types",
        id: "id",
        name: "name",
        detail: "description",
        name_label: "Document type",
        detail_label: "Description",
        max: 120,
        detail_max: 500,
        required_detail: false,
    },
    {
        key: "ad_categories",
        module: "Maintenance",
        label: "AD categories",
        singular: "AD category",
        read_path: "/lookups/reference-options/ad_categories",
        endpoint: "reference-options/ad_categories",
        id: "id",
        name: "name",
        detail: "description",
        name_label: "Category",
        detail_label: "Description",
        max: 100,
        detail_max: 500,
        required_detail: false,
    },
];

export type ReferenceRow = {
    id: string;
    name: string;
    detail: string;
    enabled?: boolean;
    can_disable?: boolean;
    disabled_reason?: string;
};

export function manages_reference_status(catalog: ReferenceCatalog) {
    return Boolean(catalog.endpoint);
}
export function reference_list_path(catalog: ReferenceCatalog) {
    return manages_reference_status(catalog) && catalog.key !== "bases"
        ? `/admin/reference-status/${catalog.key}`
        : catalog.read_path;
}

export async function load_reference_data(
    catalog: ReferenceCatalog,
    signal?: AbortSignal,
): Promise<ReferenceRow[]> {
    const data = await api<unknown>(reference_list_path(catalog), { signal });
    if (manages_reference_status(catalog) && catalog.key !== "bases") {
        if (!Array.isArray(data))
            throw new Error(
                "Invalid reference status list returned by the server.",
            );
        return data.map((row: unknown) => {
            if (!row || typeof row !== "object")
                throw new Error(
                    "Invalid reference record returned by the server.",
                );
            const value = row as Record<string, unknown>;
            if (
                typeof value.id !== "string" ||
                typeof value.name !== "string" ||
                typeof value.enabled !== "boolean"
            )
                throw new Error(
                    "Invalid reference status record returned by the server.",
                );
            return {
                id: value.id,
                name: value.name,
                detail: typeof value.detail === "string" ? value.detail : "",
                enabled: value.enabled,
                ...(typeof value.can_disable === "boolean"
                    ? { can_disable: value.can_disable }
                    : {}),
                ...(typeof value.disabled_reason === "string"
                    ? { disabled_reason: value.disabled_reason }
                    : {}),
            };
        });
    }
    const rows =
        catalog.read_path === "/lookups" && data && typeof data === "object"
            ? (data as Record<string, unknown>)[catalog.key]
            : data;
    if (!Array.isArray(rows))
        throw new Error(
            `The server did not return ${catalog.label.toLowerCase()}.`,
        );
    return rows.map((row: unknown) => {
        if (!row || typeof row !== "object")
            throw new Error("Invalid reference record returned by the server.");
        const values = row as Record<string, unknown>;
        const id = values[catalog.id];
        const name = values[catalog.name];
        const detail = catalog.detail ? values[catalog.detail] : undefined;
        if (typeof id !== "string" || typeof name !== "string")
            throw new Error("Invalid reference record returned by the server.");
        if (
            catalog.key === "bases" &&
            values.base_status !== "Active" &&
            values.base_status !== "Inactive"
        )
            throw new Error("Invalid base status returned by the server.");
        return {
            id,
            name,
            detail: typeof detail === "string" ? detail : "",
            ...(catalog.key === "bases"
                ? { enabled: values.base_status === "Active" }
                : {}),
        };
    });
}

export async function add_reference_value(
    catalog: ReferenceCatalog,
    name: string,
    detail: string,
) {
    if (!catalog.endpoint)
        throw new Error("This reference catalog is view only.");
    await api<unknown>(`/admin/${catalog.endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            [catalog.name]: name.trim(),
            ...(catalog.detail ? { [catalog.detail]: detail.trim() } : {}),
        }),
    });
}

export async function set_reference_enabled(
    catalog: ReferenceCatalog,
    id: string,
    enabled: boolean,
) {
    if (!manages_reference_status(catalog))
        throw new Error("This reference catalog is view only.");
    const path =
        catalog.key === "bases"
            ? `/admin/reference-lists/bases/${encodeURIComponent(id)}/status`
            : `/admin/reference-status/${catalog.key}/${encodeURIComponent(id)}`;
    await api<unknown>(path, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
    });
}
