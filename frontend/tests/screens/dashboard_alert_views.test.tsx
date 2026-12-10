import { expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import StockAlertsCard from "../../src/features/dashboard/components/out_of_stock_card";
import PendingMaintenanceCard from "../../src/features/dashboard/components/pending_maintenance_card";
import AircraftStatusCard from "../../src/features/dashboard/components/aircraft_status_card";
import {
    expiry_alert,
    maintenance_due_soon,
    aircraft_requires_attention,
} from "../../src/features/dashboard/utils/dashboard_alerts";
import type { InventoryItem } from "../../src/features/inventory/types/inventory_types";
import type { AircraftRecord } from "../../src/features/aircraft/types/aircraft_types";
import type { MaintenanceSummaryRecord } from "../../src/features/maintenance/utils/maintenance_summary";

const part = (id: string, quantity: number): InventoryItem => ({
    part_UUID: id,
    part_number: id,
    part_name: id,
    photo_url: null,
    unit_of_measure: "pcs",
    min_stock_level: 2,
    description: null,
    decommissioned_at: null,
    decommission_reason: null,
    total_quantity: quantity,
    is_low_stock: true,
    locations: [],
    suppliers: [],
    manufacturers: [],
});
const task = (
    id: string,
    overdue: boolean,
    hours_until_due: number,
): MaintenanceSummaryRecord => ({
    id,
    title: id,
    aircraft: "RP-C208",
    due_date: "",
    due_hours: 100,
    hours_until_due,
    status: overdue ? "Overdue" : "Current",
    overdue,
    accomplished_date: "",
    recorded_by: "",
    performed_by: "",
});
const aircraft = (id: string, status: string): AircraftRecord => ({
    id,
    aircraft_UUID: id,
    registration: id,
    model: "Test",
    current_aircraft_hours: "100",
    status,
    aircraft_status_UUID: status,
    status_description: "",
    hours_updated_at: "",
    photo_url: null,
});
it("uses inclusive expiry boundaries and hours-based maintenance deadlines", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    expect(expiry_alert("2026-12-08", now)).toBe("expired");
    expect(expiry_alert("2026-12-09", now)).toBe("expiring");
    expect(expiry_alert("2027-01-08", now)).toBe("expiring");
    expect(expiry_alert("2027-01-09", now)).toBeNull();
    expect(expiry_alert(null, now)).toBeNull();
    expect(maintenance_due_soon(task("due", false, 20))).toBe(true);
    expect(maintenance_due_soon(task("future", false, 21))).toBe(false);
    expect(maintenance_due_soon(task("late", true, -1))).toBe(false);
    expect(aircraft_requires_attention("Airworthy")).toBe(false);
    expect(aircraft_requires_attention("AOG")).toBe(true);
});
it("filters stock items through the heading and retains the footer", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <StockAlertsCard
                items={[part("Brake", 0), part("Oil", 1)]}
                show_count
            />
        </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Stock alerts" }));
    const views = screen.getByRole("group", { name: "Stock alerts views" });
    await user.click(
        within(views).getByRole("button", { name: /Out of stock/ }),
    );
    expect(screen.getByRole("link", { name: "Brake" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Oil" })).not.toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "View inventory" }),
    ).toHaveAttribute("href", "/inventory");
    await user.click(screen.getByRole("button", { name: "Out of stock" }));
    await user.keyboard("{Escape}");
    expect(
        screen.queryByRole("group", { name: "Stock alerts views" }),
    ).not.toBeInTheDocument();
});
it("filters maintenance to due-soon records without overdue records", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <PendingMaintenanceCard
                maintenance={[
                    task("Late task", true, -1),
                    task("Soon task", false, 20),
                    task("Later task", false, 50),
                ]}
            />
        </MemoryRouter>,
    );
    await user.click(
        screen.getByRole("button", { name: "Pending Maintenance" }),
    );
    await user.click(
        within(
            screen.getByRole("group", { name: "Pending Maintenance views" }),
        ).getByRole("button", { name: /Due soon/ }),
    );
    expect(screen.getByRole("link", { name: "Soon task" })).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Late task" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Later task" }),
    ).not.toBeInTheDocument();
});
it("switches the aircraft chart to an affected-record list", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <AircraftStatusCard
                data={[
                    { label: "Airworthy", value: 1, color: "green" },
                    { label: "AOG", value: 1, color: "red" },
                    { label: "In Maintenance", value: 0, color: "orange" },
                ]}
                aircraft={[
                    aircraft("Ready", "Airworthy"),
                    aircraft("Grounded", "AOG"),
                ]}
            />
        </MemoryRouter>,
    );
    const chart = screen.getByRole("figure", {
        name: "Aircraft counts by status",
    });
    expect(chart).toBeInTheDocument();
    expect(within(chart).getByText("Total aircraft")).toBeInTheDocument();
    const statuses = within(chart).getAllByRole("listitem");
    expect(statuses).toHaveLength(3);
    for (const [label, count] of [
        ["Airworthy", "1"],
        ["AOG", "1"],
        ["In Maintenance", "0"],
    ]) {
        const status = statuses.find((item) => within(item).queryByText(label));
        expect(status).toBeDefined();
        expect(within(status!).getByText(count)).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "Aircraft status" }));
    await user.click(
        within(
            screen.getByRole("group", { name: "Aircraft status views" }),
        ).getByRole("button", { name: /Requires attention/ }),
    );
    expect(screen.getByRole("link", { name: "Grounded" })).toHaveAttribute(
        "href",
        "/aircraft/Grounded",
    );
    expect(
        screen.queryByRole("link", { name: "Ready" }),
    ).not.toBeInTheDocument();
});
