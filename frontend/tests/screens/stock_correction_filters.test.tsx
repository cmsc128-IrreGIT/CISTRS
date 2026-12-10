import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { choose_option } from "../fixtures/select_option";
import InventoryCorrectionsPage from "../../src/features/inventory/pages/inventory_corrections_page";
import type { InventoryTransaction } from "../../src/features/inventory/types/inventory_types";

const state = vi.hoisted(() => ({
    history: [] as InventoryTransaction[],
    is_loading: false,
    error: null as string | null,
    reload: vi.fn(),
}));
vi.mock("../../src/features/inventory/hooks/use_inventory_history", () => ({
    default: () => state,
}));
afterEach(() => {
    cleanup();
    state.history = [];
    state.is_loading = false;
    state.error = null;
    vi.clearAllMocks();
});
const record: InventoryTransaction = {
    transaction_UUID: "adjustment-1",
    transaction_type: "ADJUSTMENT",
    quantity_change: -2,
    created_at: new Date().toISOString(),
    remarks: "Physical count verified",
    status: {
        status_UUID: "status-1",
        part: {
            part_UUID: "part-1",
            part_name: "Brake pad set",
            part_number: "PN-001",
        },
        location: {
            location_UUID: "location-1",
            location_name: "Main store",
            storage_area: "Shelf A",
        },
    },
    updater: { emp_number: "employee-1", f_name: "Demo", l_name: "Staff" },
};
function show() {
    render(
        <MemoryRouter initialEntries={["/inventory/corrections"]}>
            <InventoryCorrectionsPage />
        </MemoryRouter>,
    );
}
it("keeps filters visible with no recorded corrections", () => {
    show();
    expect(
        screen.getByRole("searchbox", { name: "Search stock corrections" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("combobox", { name: "Location" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("combobox", { name: "Date range" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No changes recorded yet")).toBeInTheDocument();
});
it("combines search, location and date filters without including receipts", async () => {
    const older = new Date();
    older.setDate(older.getDate() - 40);
    state.history = [
        record,
        {
            ...record,
            transaction_UUID: "adjustment-2",
            created_at: older.toISOString(),
            status: {
                ...record.status,
                part: {
                    ...record.status.part,
                    part_name: "Oil filter",
                    part_number: "PN-002",
                },
                location: {
                    ...record.status.location,
                    location_name: "Hangar",
                },
            },
        },
        {
            ...record,
            transaction_UUID: "receipt-1",
            transaction_type: "RECEIVE",
            status: {
                ...record.status,
                part: { ...record.status.part, part_name: "Receipt only" },
            },
        },
    ];
    show();
    const user = userEvent.setup();
    const search = screen.getByRole("searchbox", {
        name: "Search stock corrections",
    });
    const table = () =>
        within(screen.getByRole("table", { name: "Stock movements" }));
    expect(table().getByText("Oil filter")).toBeInTheDocument();
    expect(table().queryByText("Receipt only")).not.toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Location" }),
        "Hangar",
    );
    expect(table().queryByText("Brake pad set")).not.toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Location" }),
        "",
    );
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Date range" }),
        "7",
    );
    expect(table().queryByText("Oil filter")).not.toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Location" }),
        "Main store",
    );
    await user.type(search, "pn-001");
    expect(table().getByText("Brake pad set")).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "missing");
    expect(
        screen.getByText("No history records match these filters."),
    ).toBeInTheDocument();
    await user.click(
        screen.getByRole("button", { name: "Clear search and filters" }),
    );
    expect(search).toHaveValue("");
    expect(table().getByText("Oil filter")).toBeInTheDocument();
});
it("returns to the first page after applying and clearing a search", async () => {
    state.history = Array.from({ length: 25 }, (_, index) => ({
        ...record,
        transaction_UUID: "adjustment-" + index,
        status: {
            ...record.status,
            part: {
                ...record.status.part,
                part_name:
                    index === 0 ? "Unique correction" : "Other correction",
            },
        },
    }));
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    const search = screen.getByRole("searchbox", {
        name: "Search stock corrections",
    });
    await user.type(search, "Unique correction");
    expect(
        screen.getByRole("link", { name: "Unique correction" }),
    ).toBeInTheDocument();
    await user.click(
        screen.getByRole("button", { name: "Clear search and filters" }),
    );
    expect(
        screen.getByRole("button", { name: "Previous page" }),
    ).toBeDisabled();
    expect(
        screen.getByRole("link", { name: "Unique correction" }),
    ).toBeInTheDocument();
});
