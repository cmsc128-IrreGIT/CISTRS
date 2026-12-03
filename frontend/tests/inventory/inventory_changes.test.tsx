import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
            await screen.findByText(
                "Updated inventory part PN-1: description",
            ),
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
        fireEvent.change(screen.getByLabelText("Action"), {
            target: { value: "UPDATE" },
        });
        fireEvent.change(screen.getByLabelText("From"), {
            target: { value: "2026-03-01" },
        });
        fireEvent.change(screen.getByLabelText("To"), {
            target: { value: "2026-03-31" },
        });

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
});
