export type InventoryStorageLocation = {
    location_UUID: string;
    location_name: string;
    storage_area: string | null;
};

export type InventoryLocation = InventoryStorageLocation & {
    status_UUID: string;
    current_quantity: number;
};

export type InventoryItem = {
    part_UUID: string;
    part_number: string;
    part_name: string;
    photo_url: string | null;
    category?: string | null;
    expiry_date?: string | null;
    serial_number?: string | null;
    supplier_UUIDs?: string[];
    manufacturer_UUIDs?: string[];
    unit_of_measure: string;
    min_stock_level: number;
    description: string | null;
    decommissioned_at: string | null;
    decommission_reason: string | null;
    total_quantity: number;
    is_low_stock: boolean;
    locations: InventoryLocation[];
    suppliers: string[];
    manufacturers: string[];
};

export type InventoryFormValues = {
    part_number: string;
    part_name: string;
    unit_of_measure: string;
    min_stock_level: number;
    description?: string | null;
    category?: string | null;
    expiry_date?: string | null;
    serial_number?: string | null;
    supplier_UUIDs?: string[];
    manufacturer_UUIDs?: string[];
};

export type InitialStock = {
    location_UUID: string;
    quantity: number;
};

export type CreateInventoryInput = InventoryFormValues & {
    initial_stock?: InitialStock;
};

export type UpdateInventoryInput = Partial<InventoryFormValues>;

export type InventoryTransaction = {
    transaction_UUID: string;
    transaction_type: string;
    quantity_change: number;
    updated_by?: string;
    created_at: string;
    remarks: string | null;
    reference?: string | null;
    recipient?: string | null;
    supplier_name?: string | null;
    aircraft?: string | null;
    aircraft_UUID?: string | null;
    movement_date?: string | null;
    status: {
        status_UUID: string;
        current_quantity?: number;
        part: {
            part_UUID: string;
            part_number: string;
            part_name: string;
            unit_of_measure?: string;
        };
        location: {
            location_UUID: string;
            location_name: string;
            storage_area: string | null;
        };
    };
    updater: {
        emp_number: string;
        f_name: string;
        m_name?: string | null;
        l_name: string;
        suffix?: string | null;
    };
};

export type InventoryChangeAction =
    | "RECEIPT"
    | "ISSUE"
    | "ADJUSTMENT"
    | "RETURN"
    | "TRANSFER"
    | "CREATE"
    | "UPDATE"
    | "DEACTIVATE"
    | "REACTIVATE";

export type InventoryChange = {
    change_UUID: string;
    created_at: string;
    source: "part" | "stock";
    action: InventoryChangeAction;
    part_name: string | null;
    part_number: string | null;
    location_name: string | null;
    aircraft_registration: string | null;
    quantity_change: number | null;
    summary: string;
    actor_name: string;
    actor_username: string | null;
};

export type InventoryChangePage = {
    total: number;
    records: InventoryChange[];
};

export type InventoryAircraftLink = {
    aircraft_UUID: string;
    registration: string;
    quantity_on_aircraft: number;
};

export type InventoryRequestDecision =
    { status: "APPROVED" } | { status: "RETURNED"; review_note: string };

export type CreateRestockRequest = {
    part_UUID: string;
    location_UUID: string;
    quantity: number;
    needed_by: string;
    reason: string;
};

export type InventoryRequestPreview = {
    request_UUID: string;
    kind: "RESTOCK" | "CORRECTION";
    status: "PENDING" | InventoryRequestDecision["status"];
    part: Pick<
        InventoryItem,
        "part_UUID" | "part_name" | "part_number" | "unit_of_measure"
    >;
    location: Pick<InventoryLocation, "location_name" | "storage_area"> | null;
    quantity: number;
    recorded_quantity: number | null;
    needed_by: string | null;
    reason: string;
    reference: string | null;
    requester: string;
    reviewer: string | null;
    review_note: string | null;
    created_at: string;
    reviewed_at: string | null;
};

export type InventoryLookUps = {
    organizations: {
        organization_UUID: string;
        organization_name: string;
        organization_location: string;
    }[];
    suppliers: { organization_UUID: string; organization_name: string }[];
    manufacturers: { organization_UUID: string; organization_name: string }[];
};

export type LookupItem = { id: string; name: string };
