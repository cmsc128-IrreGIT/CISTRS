import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import InventoryRequestsPage from "../../src/features/inventory/pages/inventory_requests_page";
import type { InventoryRequestPreview } from "../../src/features/inventory/types/inventory_types";
import { choose_option } from "../fixtures/select_option";

const state = vi.hoisted(() => ({
    rows: [] as InventoryRequestPreview[],
    error: null as string | null,
    is_loading: false,
    reload: vi.fn(),
    refresh: vi.fn(),
}));
vi.mock("../../src/features/inventory/hooks/use_inventory_query", () => ({
    default: () => state,
}));
vi.mock("../../src/features/inventory/hooks/use_active_inventory", () => ({
    default: () => ({
        items: [],
        is_loading: false,
        error: null,
        reload: vi.fn(),
    }),
}));
afterEach(() => {
    cleanup();
    state.rows = [];
    state.error = null;
    state.is_loading = false;
});
const record: InventoryRequestPreview = {
    request_UUID: "request-1",
    kind: "RESTOCK",
    status: "PENDING",
    part: {
        part_UUID: "part-1",
        part_name: "Brake pad set",
        part_number: "PN-001",
        unit_of_measure: "pcs",
    },
    location: { location_name: "Main store", storage_area: "Shelf A" },
    quantity: 5,
    recorded_quantity: null,
    needed_by: null,
    reason: "Scheduled maintenance",
    reference: null,
    requester: "Demo Staff",
    reviewer: null,
    review_note: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
};
function show() {
    render(
        <MemoryRouter initialEntries={["/inventory/requests"]}>
            <InventoryRequestsPage />
        </MemoryRouter>,
    );
}
it("retains the toolbar and genuine empty state without requests", () => {
    show();
    expect(
        screen.getByRole("searchbox", { name: "Search restock requests" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("combobox", { name: "Status" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("combobox", { name: "Date requested" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No restock requests yet")).toBeInTheDocument();
});
it("combines status, date and search filters, then clears a no-match result", async () => {
    state.rows = [
        record,
        {
            ...record,
            request_UUID: "request-2",
            status: "APPROVED",
            part: {
                ...record.part,
                part_name: "Oil filter",
                part_number: "PN-002",
            },
            created_at: new Date(Date.now() - 40 * 86400000).toISOString(),
        },
    ];
    show();
    const user = userEvent.setup();
    const search = screen.getByRole("searchbox", {
        name: "Search restock requests",
    });
    const table = () =>
        within(screen.getByRole("table", { name: "Restock requests" }));
    expect(table().getByText("Oil filter")).toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Status" }),
        "PENDING",
    );
    expect(table().queryByText("Oil filter")).not.toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Status" }),
        "",
    );
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Date requested" }),
        "7",
    );
    expect(table().queryByText("Oil filter")).not.toBeInTheDocument();
    await user.type(search, "pn-001");
    expect(table().getByText("Brake pad set")).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "missing");
    expect(
        screen.getByText("No matching restock requests"),
    ).toBeInTheDocument();
    await user.click(
        screen.getByRole("button", { name: "Clear search and filters" }),
    );
    expect(search).toHaveValue("");
    expect(table().getByText("Oil filter")).toBeInTheDocument();
});
