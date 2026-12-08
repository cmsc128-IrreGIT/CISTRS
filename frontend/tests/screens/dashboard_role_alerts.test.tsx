import { afterEach, describe, expect, it, vi } from "vitest";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { api } from "../../src/shared/api/client";
import { get_dashboard_config } from "../../src/features/dashboard/config/dashboard_config";
import {
    personal_qualification_alerts,
    restock_monitor_rows,
} from "../../src/features/dashboard/utils/dashboard_role_alerts";
import usePilotReminders from "../../src/features/dashboard/hooks/use_pilot_reminders";
import RestockMonitorCard from "../../src/features/dashboard/components/restock_monitor_card";
import type { InventoryRequestPreview } from "../../src/features/inventory/types/inventory_types";
import type { PersonnelEmployeeResponse } from "../../src/features/personnel/types/personnel_types";

vi.mock("../../src/shared/api/client", () => ({ api: vi.fn() }));
afterEach(() => {
    vi.resetAllMocks();
});

const employee: PersonnelEmployeeResponse = {
    emp_UUID: "pilot-1",
    emp_number: "P-1",
    f_name: "Pilot",
    l_name: "One",
    licenses: [
        {
            emp_license_UUID: "l1",
            license_number: "1",
            expiry_date: "2026-12-08T00:00:00.000Z",
            license_type: { license_type_name: "Pilot licence" },
        },
        {
            emp_license_UUID: "l2",
            license_number: "2",
            expiry_date: "2027-01-08",
            license_type: { license_type_name: "Due on boundary" },
        },
        {
            emp_license_UUID: "l3",
            license_number: "3",
            expiry_date: "2027-01-09",
            license_type: { license_type_name: "Outside window" },
        },
    ],
    medical_records: [
        {
            medical_UUID: "m1",
            medical_class: "Class 1",
            date_issued: "2026-01-01",
            expiry_date: "2026-12-09",
            clinical_hospital: "Test hospital",
        },
    ],
    training_records: [
        {
            training_UUID: "t1",
            certificate_number: "T1",
            date_completed: "2026-01-01",
            expiry_date: null,
            training_type: { training_name: "Training" },
            training_provider: { provider_name: "Provider" },
        },
    ],
};

function request(
    id: string,
    status: InventoryRequestPreview["status"],
    needed_by: string,
): InventoryRequestPreview {
    return {
        request_UUID: id,
        kind: "RESTOCK",
        status,
        part: {
            part_UUID: id,
            part_name: id,
            part_number: id,
            unit_of_measure: "pcs",
        },
        location: null,
        quantity: 2,
        recorded_quantity: null,
        needed_by,
        reason: "test",
        reference: null,
        requester: "Test",
        reviewer: null,
        review_note: null,
        created_at: "2026-12-09T00:00:00Z",
        reviewed_at: null,
    };
}

describe("role-specific dashboard monitoring", () => {
    it("keeps role layouts and permission gates distinct", () => {
        expect(
            get_dashboard_config("inventory", ["Inventory"], true).panels,
        ).toEqual(["stock", "requests"]);
        expect(
            get_dashboard_config("inventory", ["Inventory"], false).panels,
        ).toEqual(["stock"]);
        expect(
            get_dashboard_config("mechanic", ["Maintenance", "Aircraft"], false)
                .panels,
        ).toEqual(["work", "aircraft", "maintenance"]);
        expect(
            get_dashboard_config(
                "inventory_mechanic",
                ["Inventory", "Maintenance", "Aircraft"],
                true,
            ).panels,
        ).toEqual(["stock", "aircraft", "maintenance"]);
        expect(
            get_dashboard_config("pilot", ["Logbook", "Availability"], false)
                .panels,
        ).toEqual(["availability"]);
        expect(
            get_dashboard_config(
                "default",
                ["Personnel", "Notifications"],
                false,
            ).panels,
        ).toContain("qualification_alerts");
        expect(
            get_dashboard_config("default", ["Personnel"], false).panels,
        ).not.toContain("qualification_alerts");
        expect(
            get_dashboard_config(
                "administrator",
                ["Personnel", "User Accounts", "Notifications"],
                false,
            ).panels,
        ).not.toContain("qualification_alerts");
    });
    it("classifies expired, same-day and 30-day expiry dates without exposing other fields", () => {
        const rows = personal_qualification_alerts(
            employee,
            new Date(2026, 11, 9),
        );
        expect(
            rows.map(({ id, days, expired }) => [id, days, expired]),
        ).toEqual([
            ["l1", -1, true],
            ["m1", 0, false],
            ["l2", 30, false],
        ]);
        expect(rows.some((row) => "clinical_hospital" in row)).toBe(false);
    });
    it("prioritizes pending requests and excludes unrelated corrections", () => {
        const rows = [
            request("late", "PENDING", "2026-12-21"),
            request("urgent", "PENDING", "2026-12-10"),
            request("approved", "APPROVED", "2026-12-09"),
            {
                ...request("correction", "PENDING", "2026-12-09"),
                kind: "CORRECTION" as const,
            },
        ];
        expect(
            restock_monitor_rows(rows, "all").map((r) => r.request_UUID),
        ).toEqual(["urgent", "late"]);
        expect(
            restock_monitor_rows(rows, "APPROVED").map((r) => r.request_UUID),
        ).toEqual(["approved"]);
    });
    it("uses the owner record endpoint and clears previous account data", async () => {
        vi.mocked(api)
            .mockResolvedValueOnce(employee)
            .mockResolvedValueOnce({
                ...employee,
                emp_UUID: "pilot-2",
                licenses: [],
            });
        const { result, rerender } = renderHook(
            ({ id }) => usePilotReminders(id, id),
            { initialProps: { id: "pilot-1" } },
        );
        await waitFor(() =>
            expect(result.current.record?.emp_UUID).toBe("pilot-1"),
        );
        expect(api).toHaveBeenCalledWith("/personnel/record-view/pilot-1", {
            signal: expect.any(AbortSignal),
        });
        rerender({ id: "pilot-2" });
        expect(result.current.record).toBeNull();
        await waitFor(() =>
            expect(result.current.record?.emp_UUID).toBe("pilot-2"),
        );
    });
    it("loads the selected restock status independently of the activity feed", async () => {
        vi.mocked(api)
            .mockResolvedValueOnce({
                records: [request("Urgent part", "PENDING", "2026-12-10")],
            })
            .mockResolvedValueOnce({
                records: [request("Approved part", "APPROVED", "2026-12-10")],
            });
        render(
            <MemoryRouter>
                <RestockMonitorCard account_id="inventory-user" />
            </MemoryRouter>,
        );
        expect(await screen.findByText("Urgent part")).toBeInTheDocument();
        expect(api).toHaveBeenCalledWith(
            "/inventory/requests?status=PENDING&limit=100&offset=0",
            { signal: expect.any(AbortSignal) },
        );
        await userEvent
            .setup()
            .click(screen.getByRole("button", { name: "Restock requests" }));
        await userEvent
            .setup()
            .click(screen.getByRole("button", { name: "Approved requests" }));
        expect(await screen.findByText("Approved part")).toBeInTheDocument();
        expect(screen.queryByText("Urgent part")).not.toBeInTheDocument();
        expect(api).toHaveBeenCalledWith(
            "/inventory/requests?status=APPROVED&limit=100&offset=0",
            { signal: expect.any(AbortSignal) },
        );
    });
});
