import { choose_option } from "../fixtures/select_option";
import { maintenance_store } from "../../src/features/maintenance/data/maintenance_store";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router";
import MaintenancePage from "../../src/features/maintenance/pages/maintenance_page";
import { fleet, mockMaintenance, task } from "../fixtures/maintenance_live";
vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    default: () =>
        fleet.map((row) => ({
            ...row,
            current_aircraft_hours: String(row.current_hours),
        })),
}));
import RelatedMaintenance from "../../src/features/maintenance/components/related_maintenance";
import AircraftStatusBadge from "../../src/features/aircraft/components/aircraft_status_badge";
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});
it("shows maintenance only for the selected aircraft and supports an empty selection", async () => {
    mockMaintenance();
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/maintenance?aircraft=RP-C8333"]}>
            <MaintenancePage />
        </MemoryRouter>,
    );
    expect(await screen.findByText("100-hour inspection")).toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Aircraft" }),
        "RP-C1738",
    );
    expect(
        await screen.findByText("No maintenance records found"),
    ).toBeInTheDocument();
    expect(screen.queryByText("100-hour inspection")).not.toBeInTheDocument();
});
it("identifies the aircraft, condition, date, and notes in the live maintenance details dialog", async () => {
    mockMaintenance([
        task({
            aircraft: fleet[1],
            task_reference: "Routine inspection",
            remarks: "Inspect corrosion",
        }),
    ]);
    render(
        <MemoryRouter initialEntries={["/maintenance/task-1"]}>
            <Routes>
                <Route
                    path="/maintenance/:maintenance_id"
                    element={<MaintenancePage />}
                />
            </Routes>
        </MemoryRouter>,
    );
    const details = within(
        await screen.findByRole("dialog", { name: "View CPCP task" }),
    );
    expect(details.getByText("RP-C1738")).toBeInTheDocument();
    expect(details.getByText("Current")).toBeInTheDocument();
    expect(details.getByText("1 Jan 2027")).toBeInTheDocument();
    expect(details.getByText("Inspect corrosion")).toBeInTheDocument();
    expect(details.getByText("Routine inspection")).toBeInTheDocument();
});
it("shows a not-found message when the routed maintenance record is unavailable", async () => {
    mockMaintenance([]);
    render(
        <MemoryRouter initialEntries={["/maintenance/missing-task"]}>
            <Routes>
                <Route
                    path="/maintenance/:maintenance_id"
                    element={<MaintenancePage />}
                />
            </Routes>
        </MemoryRouter>,
    );
    expect(
        await screen.findByText(/This maintenance record was not found/),
    ).toBeInTheDocument();
});
it("does not show unrelated aircraft maintenance as a part history", () => {
    render(
        <MemoryRouter>
            <RelatedMaintenance part_number="UNRELATED-001" />
        </MemoryRouter>,
    );
    expect(
        screen.getByText("No related maintenance records"),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Routine inspection" }),
    ).not.toBeInTheDocument();
});
it("does not invent a status when it is missing", () => {
    render(<AircraftStatusBadge status="" />);
    expect(screen.getByText("Status unavailable")).toBeInTheDocument();
});
it("preserves a supplied status instead of guessing a replacement", () => {
    render(<AircraftStatusBadge status="Awaiting review" />);
    expect(screen.getByText("Awaiting review")).toBeInTheDocument();
});

it("matches maintenance by the selected part number", () => {
    const original = maintenance_store.get_snapshot()[0];
    try {
        maintenance_store.save(
            { ...original, part_number: "MATCH-001" },
            original.id,
        );
        render(
            <MemoryRouter>
                <RelatedMaintenance part_number="MATCH-001" />
            </MemoryRouter>,
        );
        expect(
            screen.getByRole("link", { name: "Routine inspection" }),
        ).toHaveAttribute("href", "/maintenance/maintenance-demo-1");
    } finally {
        cleanup();
        maintenance_store.save(original, original.id);
    }
});

it.each(["overdue", "soon", "month"] as const)(
    "shows the requested dashboard maintenance view (%s) and can remove it",
    async (view) => {
        const now = new Date();
        const today = now.toISOString().slice(0, 10);
        const local_today = [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0"),
        ].join("-");
        mockMaintenance([
            task({
                cpcp_UUID: "overdue",
                task_reference: "Late inspection",
                overdue: true,
                due_status: "Overdue",
                due_date: "2000-01-01",
            }),
            task({
                cpcp_UUID: "soon-date",
                task_reference: "Calendar deadline",
                due_date: today,
            }),
            task({
                cpcp_UUID: "soon-hours",
                task_reference: "Flight hours deadline",
                due_date: null,
                due_hours: 110,
                hours_until_due: 10,
            }),
            task({
                cpcp_UUID: "month",
                task_reference: "Monthly accomplishment",
                due_date: "2099-01-01",
                last_accomplished_date: local_today,
            }),
            task({
                cpcp_UUID: "old",
                task_reference: "Historical accomplishment",
                due_date: "2099-01-01",
                last_accomplished_date: "2000-01-01",
            }),
        ]);
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={[`/maintenance?view=${view}`]}>
                <MaintenancePage />
            </MemoryRouter>,
        );
        const wanted =
            view === "overdue"
                ? ["Late inspection"]
                : view === "soon"
                  ? ["Calendar deadline", "Flight hours deadline"]
                  : ["Monthly accomplishment"];
        for (const name of wanted)
            expect(await screen.findByText(name)).toBeInTheDocument();
        for (const name of [
            "Late inspection",
            "Calendar deadline",
            "Flight hours deadline",
            "Monthly accomplishment",
            "Historical accomplishment",
        ].filter((name) => !wanted.includes(name))) {
            expect(screen.queryByText(name)).not.toBeInTheDocument();
        }
        await user.click(
            screen.getByRole("button", { name: "Remove view filter" }),
        );
        expect(
            await screen.findByText("Historical accomplishment"),
        ).toBeInTheDocument();
    },
);
