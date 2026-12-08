import { choose_option } from "../fixtures/select_option";
import userEvent from "@testing-library/user-event";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import InventoryChangesPage from "../../src/features/inventory/pages/inventory_changes_page";
import { get_inventory_changes } from "../../src/features/inventory/services/inventory_services";

vi.mock("../../src/features/inventory/services/inventory_services", () => ({
    get_inventory_changes: vi.fn(),
}));

const get_inventory_changes_mock = vi.mocked(get_inventory_changes);

const activity_page = {
    total: 1,
    records: [
        {
            change_UUID: "part:private-event-id",
            created_at: "2026-03-19T12:00:00.000Z",
            source: "part" as const,
            action: "UPDATE" as const,
            part_name: "Oil filter",
            part_number: "PN-1",
            location_name: null,
            aircraft_registration: null,
            quantity_change: null,
            summary: "Updated inventory part PN-1: description",
            actor_name: "System Admin",
            actor_username: "admin",
        },
    ],
};

function choose_range_day(calendar: HTMLElement, value: string) {
    const custom = within(calendar).queryByRole("button", {
        name: "Custom range",
    });
    if (custom) fireEvent.click(custom);
    const target_month = value.slice(0, 7);
    const month_button = within(calendar).getByRole("button", {
        name: "Calendar month",
    });
    for (
        let i = 0;
        i < 120 && month_button.getAttribute("data-month") !== target_month;
        i++
    ) {
        const current = month_button.getAttribute("data-month")!;
        fireEvent.click(
            within(calendar).getByRole("button", {
                name:
                    current > target_month
                        ? "Previous range month"
                        : "Next range month",
            }),
        );
    }
    const day = calendar.querySelector<HTMLButtonElement>(
        `[data-date="${value}"]`,
    );
    expect(day).toBeEnabled();
    fireEvent.click(day!);
}

function render_page() {
    return render(
        <MemoryRouter>
            <InventoryChangesPage />
        </MemoryRouter>,
    );
}

describe("inventory change history", () => {
    beforeEach(() => {
        get_inventory_changes_mock.mockReset();
    });

    it("renders readable activity and keeps internal event IDs out of the table", async () => {
        get_inventory_changes_mock.mockResolvedValue(activity_page);

        render_page();

        expect(
            await screen.findByText("Updated inventory part PN-1", {
                exact: true,
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("description", { exact: true }),
        ).toBeInTheDocument();
        expect(screen.getByText("Oil filter (PN-1)")).toBeInTheDocument();
        expect(screen.getByText("System Admin")).toBeInTheDocument();
        expect(
            screen.queryByText("part:private-event-id"),
        ).not.toBeInTheDocument();
    });

    it("sends search, action, and date filters to the activity API", async () => {
        get_inventory_changes_mock.mockResolvedValue(activity_page);

        render_page();

        fireEvent.change(
            screen.getByRole("searchbox", {
                name: "Search inventory changes",
            }),
            { target: { value: "oil filter" } },
        );
        await choose_option(
            userEvent.setup(),
            screen.getByLabelText("Action"),
            "UPDATE",
        );
        fireEvent.click(screen.getByRole("button", { name: "Date range" }));
        const calendar = screen.getByRole("dialog", {
            name: "Choose date range",
        });
        choose_range_day(calendar, "2026-03-01");
        choose_range_day(calendar, "2026-03-31");

        await waitFor(() => {
            expect(get_inventory_changes_mock).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    q: "oil filter",
                    action: "UPDATE",
                    from: "2026-03-01",
                    to: "2026-03-31",
                }),
                expect.any(AbortSignal),
            );
        });
    });

    it("applies a complete range only, sorts endpoints and clears the filter", async () => {
        get_inventory_changes_mock.mockResolvedValue(activity_page);
        render_page();
        await screen.findByText("Oil filter (PN-1)");
        const calls = get_inventory_changes_mock.mock.calls.length;
        fireEvent.click(screen.getByRole("button", { name: "Date range" }));
        const calendar = screen.getByRole("dialog", {
            name: "Choose date range",
        });
        choose_range_day(calendar, "2026-03-15");
        expect(get_inventory_changes_mock).toHaveBeenCalledTimes(calls);
        choose_range_day(calendar, "2026-03-14");
        await waitFor(() =>
            expect(get_inventory_changes_mock).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    from: "2026-03-14",
                    to: "2026-03-15",
                }),
                expect.any(AbortSignal),
            ),
        );
        expect(
            screen.queryByRole("dialog", { name: "Choose date range" }),
        ).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Date range" }));
        fireEvent.click(screen.getByRole("button", { name: "All dates" }));
        await waitFor(() =>
            expect(get_inventory_changes_mock).toHaveBeenLastCalledWith(
                expect.objectContaining({ from: undefined, to: undefined }),
                expect.any(AbortSignal),
            ),
        );
        expect(
            screen.queryByRole("button", { name: "Retry" }),
        ).not.toBeInTheDocument();
    });

    it("keeps the active filters when a custom selection is cancelled and allows a single day", async () => {
        get_inventory_changes_mock.mockResolvedValue(activity_page);
        render_page();
        await screen.findByText("Oil filter (PN-1)");
        const calls = get_inventory_changes_mock.mock.calls.length;
        fireEvent.click(screen.getByRole("button", { name: "Date range" }));
        let calendar = screen.getByRole("dialog", {
            name: "Choose date range",
        });
        choose_range_day(calendar, "2026-03-15");
        fireEvent.keyDown(calendar, { key: "Escape" });
        expect(get_inventory_changes_mock).toHaveBeenCalledTimes(calls);
        fireEvent.click(screen.getByRole("button", { name: "Date range" }));
        calendar = screen.getByRole("dialog", { name: "Choose date range" });
        choose_range_day(calendar, "2026-03-15");
        choose_range_day(calendar, "2026-03-15");
        await waitFor(() =>
            expect(get_inventory_changes_mock).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    from: "2026-03-15",
                    to: "2026-03-15",
                }),
                expect.any(AbortSignal),
            ),
        );
    });

    it("shows only quick ranges until custom is requested, then returns without changing the filter", async () => {
        get_inventory_changes_mock.mockResolvedValue(activity_page);
        render_page();
        await screen.findByText("Oil filter (PN-1)");
        const calls = get_inventory_changes_mock.mock.calls.length;
        fireEvent.click(screen.getByRole("button", { name: "Date range" }));
        const popup = screen.getByRole("dialog", { name: "Choose date range" });
        expect(
            within(popup).getByRole("button", { name: "All dates" }),
        ).toHaveAttribute("aria-pressed", "true");
        expect(
            within(popup).queryByRole("button", { name: "Calendar month" }),
        ).not.toBeInTheDocument();
        fireEvent.click(
            within(popup).getByRole("button", { name: "Custom range" }),
        );
        expect(
            within(popup).getByRole("button", { name: "Calendar month" }),
        ).toBeInTheDocument();
        expect(
            within(popup).queryByRole("button", { name: "Last 7 days" }),
        ).not.toBeInTheDocument();
        fireEvent.click(
            within(popup).getByRole("button", { name: "Back to date ranges" }),
        );
        expect(
            within(popup).getByRole("button", { name: "Last 7 days" }),
        ).toBeInTheDocument();
        expect(get_inventory_changes_mock).toHaveBeenCalledTimes(calls);
        fireEvent.click(within(popup).getByRole("button", { name: "Today" }));
        await waitFor(() =>
            expect(get_inventory_changes_mock).toHaveBeenCalledTimes(calls + 1),
        );
        expect(
            screen.queryByRole("dialog", { name: "Choose date range" }),
        ).not.toBeInTheDocument();
        const last_query = get_inventory_changes_mock.mock.calls.at(-1)?.[0];
        expect(last_query?.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(last_query?.to).toBe(last_query?.from);
    });
});
