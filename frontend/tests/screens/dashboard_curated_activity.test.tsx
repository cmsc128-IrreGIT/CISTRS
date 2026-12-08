import { expect, it } from "vitest";
import {
    curated_audit_rows,
    dashboard_audit_sources,
    restock_activity_rows,
} from "../../src/features/dashboard/utils/dashboard_recent_activity";
import type { AuditEvent } from "../../src/features/audit/services/audit_service";
import type { InventoryRequestPreview } from "../../src/features/inventory/types/inventory_types";

const admin = [
    "Audit Trail",
    "User Accounts",
    "Personnel",
    "Inventory",
    "Aircraft",
    "Maintenance",
    "Logbook",
];
const event = (
    record_type: string,
    action = "UPDATE",
    summary = "Example update",
    event_key = 1,
): AuditEvent => ({
    event_key,
    record_type,
    action,
    summary,
    created_at: "2026-12-08T10:00:00Z",
    actor_name: "Admin",
    actor_username: "admin",
});

it("classifies meaningful changes and does not repeat dedicated operational sources", () => {
    const rows = curated_audit_rows(
        [
            event("Part", "UPDATE", "Updated part", 1),
            event("Aircraft", "STATUS_CHANGE", "Aircraft status changed", 2),
            event("AdRecord", "UPDATE", "Updated AD", 3),
            event("FlightSector", "UPDATE", "Updated flight", 4),
            event("EmployeeLicense", "UPDATE", "Private detail", 5),
            event("EmployeeAvailability", "CREATE", "Private note", 6),
            event("ReferenceCatalog", "CREATE", "Added reference", 7),
            event("UserAccount", "CREATE", "Created account", 8),
            event("PositionFeatureAccess", "UPDATE", "Updated permissions", 9),
            event(
                "Employee",
                "UPDATE",
                "Changed position for user account example",
                10,
            ),
            event("AircraftDocument", "CREATE", "Document", 11),
            event("AircraftComplianceRecord", "UPDATE", "Compliance", 12),
            event("FlightSector", "CREATE", "Created flight", 13),
            event("InventoryStock", "UPDATE", "Stock adjustment", 14),
            event("AircraftPartAssignment", "ASSIGN", "Assigned stock", 15),
            event("Session", "CREATE", "Login", 16),
        ],
        dashboard_audit_sources(admin),
    );
    expect(rows.map(({ source }) => source)).toEqual([
        "Inventory",
        "Aircraft",
        "Maintenance",
        "Logbook",
        "Personnel",
        "Availability",
        "System Management",
        "System Management",
        "System Management",
        "System Management",
    ]);
    expect(rows[4].activity).toBe("License updated");
    expect(rows[5].activity).toBe("Availability record added");
    expect(rows[0].date).toBe("2026-12-08T10:00:00Z");
});

it("requires the audit permission and the relevant module access", () => {
    expect(
        dashboard_audit_sources(["Inventory", "User Accounts", "Personnel"]),
    ).toEqual([]);
    expect(
        dashboard_audit_sources(["Audit Trail", "Inventory", "Personnel"]),
    ).toEqual(["Inventory"]);
    expect(
        curated_audit_rows(
            [
                event("UserAccount"),
                event("EmployeeAvailability"),
                event("Part"),
            ],
            ["Inventory"],
        ).map((r) => r.source),
    ).toEqual(["Inventory"]);
});

it("uses real restock creation and decision timestamps", () => {
    const request = {
        request_UUID: "r1",
        part: { part_name: "Oil filter", part_number: "P1" },
        created_at: "2026-12-01T10:00:00Z",
        reviewed_at: "2026-12-02T10:00:00Z",
        status: "APPROVED",
        requester: "Requester",
        reviewer: "Reviewer",
    } as InventoryRequestPreview;
    const rows = restock_activity_rows([request]);
    expect(rows.map((r) => r.activity)).toEqual([
        "Requested restock: Oil filter",
        "Approved restock: Oil filter",
    ]);
    expect(rows[1].processed_by).toBe("Reviewer");
});
