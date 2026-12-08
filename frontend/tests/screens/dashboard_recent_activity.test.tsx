import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it } from "vitest";
import RecentActivityTable, {
    type Activity,
    type ActivityView,
} from "../../src/features/dashboard/components/recent_activity_table";

const views: ActivityView[] = [
    { source: "Inventory", history_to: "/inventory/history" },
    { source: "Maintenance", history_to: "/maintenance" },
];
const rows: Activity[] = [
    {
        id: "old",
        source: "Maintenance",
        date: "2026-11-01",
        activity: "Old work",
        reference: "M1",
    },
    ...[1, 2, 3, 4, 5, 6].map((id): Activity => ({
        id: String(id),
        source: "Inventory",
        date: `2026-12-0${id}`,
        activity: `Stock ${id}`,
        reference: "P1",
    })),
    {
        id: "denied",
        source: "Logbook",
        date: "2026-12-09",
        activity: "Hidden flight",
        reference: "F1",
    },
];
it("filters authorized feeds without truncating rows and updates history links", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <RecentActivityTable
                rows={rows}
                views={views}
                history_to="/audit"
                history_label="View activity log"
            />
        </MemoryRouter>,
    );
    const table = within(
        screen.getByRole("table", { name: "Recent activity" }),
    );
    expect(table.getAllByRole("row")).toHaveLength(8);
    expect(
        screen.getByRole("region", { name: "Recent activity list" }),
    ).toHaveClass("dashboard-scroll");
    expect(table.getAllByRole("row")[1]).toHaveTextContent("Stock 6");
    expect(table.queryByText("Hidden flight")).not.toBeInTheDocument();
    expect(table.getByText("Old work")).toBeInTheDocument();
    expect(table.getByText("Stock 1")).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "View activity log" }),
    ).toHaveAttribute("href", "/audit");
    await user.click(screen.getByRole("button", { name: "Recent activity" }));
    const menu = within(
        screen.getByRole("group", { name: "Recent activity views" }),
    );
    expect(
        menu.queryByRole("button", { name: "Logbook activity" }),
    ).not.toBeInTheDocument();
    await user.click(
        menu.getByRole("button", { name: "Maintenance activity" }),
    );
    expect(screen.getByText("Old work")).toBeInTheDocument();
    expect(screen.queryByText("Stock 6")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View history" })).toHaveAttribute(
        "href",
        "/maintenance",
    );
    await user.click(
        screen.getByRole("button", { name: "Maintenance activity" }),
    );
    await user.click(
        within(
            screen.getByRole("group", { name: "Recent activity views" }),
        ).getByRole("button", { name: "All activity" }),
    );
    expect(screen.getByText("Stock 6")).toBeInTheDocument();
});

it("includes system-management and staff changes in All activity and filters them independently", async () => {
    const user = userEvent.setup();
    const extra: Activity[] = [
        {
            id: "system",
            source: "System Management",
            date: "2026-12-09",
            activity: "Created user account",
            reference: "—",
        },
        {
            id: "personnel",
            source: "Personnel",
            date: "2026-12-08",
            activity: "License updated",
            reference: "—",
        },
        {
            id: "availability",
            source: "Availability",
            date: "2026-12-07",
            activity: "Availability record added",
            reference: "—",
        },
    ];
    render(
        <MemoryRouter>
            <RecentActivityTable
                rows={[...rows, ...extra]}
                views={[
                    ...views,
                    ...extra.map(({ source }) => ({
                        source,
                        history_to: "/audit",
                    })),
                ]}
                history_to="/audit"
            />
        </MemoryRouter>,
    );
    expect(screen.getByText("Created user account")).toBeInTheDocument();
    expect(screen.getByText("License updated")).toBeInTheDocument();
    expect(screen.getByText("Availability record added")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Recent activity" }));
    await user.click(
        screen.getByRole("button", { name: "System Management activity" }),
    );
    expect(screen.getByText("Created user account")).toBeInTheDocument();
    expect(screen.queryByText("License updated")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View history" })).toHaveAttribute(
        "href",
        "/audit",
    );
});
