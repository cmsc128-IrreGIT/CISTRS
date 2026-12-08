import type { AuditEvent } from "../../audit/services/audit_service";
import type {
    Activity,
    ActivitySource,
} from "../components/recent_activity_table";
import type { InventoryRequestPreview } from "../../inventory/types/inventory_types";

const system_records = new Set([
    "UserAccount",
    "PositionFeatureAccess",
    "ReferenceCatalog",
    "ReferenceOption",
    "Base",
    "FlightStatus",
    "FlightType",
    "DelayCategory",
    "PersonnelCategory",
    "InventoryLocation",
    "Manufacturer",
    "Supplier",
]);
const personnel_records = new Set([
    "Employee",
    "EmployeeLicense",
    "PersonalDocument",
    "MedicalCertificate",
    "TrainingRecord",
]);
const actions = new Set([
    "CREATE",
    "UPDATE",
    "DELETE",
    "DEACTIVATE",
    "REACTIVATE",
    "STATUS_CHANGE",
    "ASSIGN",
    "RETURN",
]);
const record_labels: Record<string, string> = {
    Employee: "Personnel record",
    EmployeeLicense: "License",
    PersonalDocument: "Personnel document",
    MedicalCertificate: "Medical certificate",
    TrainingRecord: "Training record",
    EmployeeAvailability: "Availability record",
    FuelTransaction: "Fuel transaction",
    UserAccount: "User account",
    PositionFeatureAccess: "Position permissions",
    ReferenceCatalog: "Reference data",
    ReferenceOption: "Reference data",
};
const action_labels: Record<string, string> = {
    CREATE: "added",
    UPDATE: "updated",
    DELETE: "removed",
    DEACTIVATE: "deactivated",
    REACTIVATE: "reactivated",
    STATUS_CHANGE: "status changed",
    ASSIGN: "assigned",
    RETURN: "returned",
};

export function dashboard_audit_sources(
    features: readonly string[],
): ActivitySource[] {
    if (!features.includes("Audit Trail")) return [];
    const sources: ActivitySource[] = [];
    for (const source of [
        "Inventory",
        "Aircraft",
        "Maintenance",
        "Logbook",
    ] as const) {
        if (features.includes(source)) sources.push(source);
    }
    // Private staff and system-management records need their own permissions, too.
    if (features.includes("Personnel") && features.includes("User Accounts")) {
        sources.push("Personnel", "Availability");
    }
    if (features.includes("User Accounts")) sources.push("System Management");
    return sources;
}

function source_for(row: AuditEvent): ActivitySource | undefined {
    const type = row.record_type;
    if (
        system_records.has(type) ||
        (type === "Employee" && /^Changed position for /i.test(row.summary))
    )
        return "System Management";
    if (personnel_records.has(type)) return "Personnel";
    if (type === "EmployeeAvailability") return "Availability";
    if (type === "Part") return "Inventory";
    if (type === "Aircraft") return "Aircraft";
    if (type === "AdRecord" || type === "CpcpTask") return "Maintenance";
    // Flight creation is represented by the operational flight feed. Stock movements
    // and aircraft document/compliance events likewise have dedicated sources.
    if (type === "FlightSector" && row.action !== "CREATE") return "Logbook";
    if (type === "FuelTransaction") return "Logbook";
    return undefined;
}

export function curated_audit_rows(
    rows: AuditEvent[],
    allowed: readonly ActivitySource[],
): Activity[] {
    return rows.flatMap((row): Activity[] => {
        if (
            !actions.has(row.action) ||
            !Number.isFinite(Date.parse(row.created_at))
        )
            return [];
        const source = source_for(row);
        if (!source || !allowed.includes(source)) return [];
        // Avoid displaying raw record IDs or private details in the compact dashboard.
        // The full audit entry remains available in Activity Log.
        const label = record_labels[row.record_type];
        const private_record =
            source === "Personnel" || source === "Availability";
        const summary = row.summary
            .replace(
                /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
                "",
            )
            .trim();
        const activity =
            private_record || row.record_type === "FuelTransaction"
                ? `${label ?? "Record"} ${action_labels[row.action]}`
                : summary ||
                  `${label ?? row.record_type} ${action_labels[row.action]}`;
        return [
            {
                id: `audit-${row.event_key}`,
                source,
                date: row.created_at,
                activity,
                reference: "—",
                processed_by: row.actor_name || row.actor_username,
            },
        ];
    });
}

export function restock_activity_rows(
    rows: InventoryRequestPreview[],
): Activity[] {
    return rows.flatMap((row): Activity[] => {
        const reference = row.part.part_number;
        const activities: Activity[] = [
            {
                id: `restock-created-${row.request_UUID}`,
                source: "Inventory",
                date: row.created_at,
                activity: `Requested restock: ${row.part.part_name}`,
                reference,
                processed_by: row.requester,
            },
        ];
        if (row.reviewed_at && row.status !== "PENDING")
            activities.push({
                id: `restock-reviewed-${row.request_UUID}`,
                source: "Inventory",
                date: row.reviewed_at,
                activity: `${row.status === "APPROVED" ? "Approved" : "Returned"} restock: ${row.part.part_name}`,
                reference,
                processed_by: row.reviewer ?? undefined,
            });
        return activities;
    });
}
