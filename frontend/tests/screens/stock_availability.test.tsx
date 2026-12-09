import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import InventoryPage from "../../src/features/inventory/pages/inventory_page";
import { choose_option } from "../fixtures/select_option";

vi.mock("../../src/features/inventory/hooks/use_inventory", () => ({
    default: () => ({
        items: Array.from({ length: 13 }, (_, i) => ({
            part_UUID: `part-${i}`,
            part_name: `Part ${String(i + 1).padStart(2, "0")}`,
            part_number: `PN-${i}`,
            unit_of_measure: "units",
            min_stock_level: 1,
            total_quantity: i === 1 ? 0 : i === 0 ? 1 : 10,
            is_low_stock: i === 0,
            decommissioned_at: i === 12 ? "2026-01-01" : null,
            category: i === 0 ? "Consumables" : "Tools",
            locations: [
                {
                    status_UUID: `cebu-${i}`,
                    location_UUID: "cebu",
                    location_name: "Cebu Store",
                    storage_area: "A",
                    current_quantity: i === 0 ? 1 : 0,
                },
                {
                    status_UUID: `manila-${i}`,
                    location_UUID: "manila",
                    location_name: "Manila Store",
                    storage_area: "B",
                    current_quantity: i === 0 || i === 1 ? 0 : 10,
                },
            ],
        })),
        is_loading: false,
        error: null,
        reload: vi.fn(),
    }),
}));

afterEach(cleanup);

function mount(path = "/inventory") {
    return render(
        <AuthContext.Provider
            value={{
                user: {
                    account_UUID: "mechanic-account",
                    emp_UUID: "mechanic-employee",
                    username: "mechanic",
                    position: {
                        position_UUID: "mechanic-position",
                        position_name: "Chief Aircraft Mechanic",
                    },
                    features: ["Inventory", "Maintenance"],
                },
                loading: false,
                error: "",
                retry: vi.fn(),
                login: vi.fn(async () => {}),
                logout: vi.fn(async () => {}),
            }}
        >
            <MemoryRouter initialEntries={[path]}>
                <InventoryPage />
            </MemoryRouter>
        </AuthContext.Provider>,
    );
}

it("paginates available active items and never exposes management actions", async () => {
    const user = userEvent.setup();
    mount();
    const table = within(screen.getByRole("table"));
    expect(table.getAllByRole("row")).toHaveLength(6);
    expect(screen.getByRole("status")).toHaveTextContent(
        "Showing 1–5 of 11 items",
    );
    expect(
        screen.queryByRole("link", { name: /Add item|View Part/ }),
    ).not.toBeInTheDocument();
    expect(
        table.queryByRole("columnheader", { name: "Action" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByRole("status")).toHaveTextContent(
        "Showing 6–10 of 11 items",
    );
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Rows per page" }),
        "25",
    );
    expect(table.getAllByRole("row")).toHaveLength(12);
    expect(
        table.queryByRole("row", { name: /Part 02|Part 13/ }),
    ).not.toBeInTheDocument();
});

it("searches all available records before pagination and clears unmatched searches", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    const search = screen.getByRole("searchbox", {
        name: "Search stock availability",
    });
    await user.type(search, "PN-11");
    expect(screen.getByRole("row", { name: /Part 12/ })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 item");
    await user.clear(search);
    await user.type(search, "not a part");
    expect(
        screen.getByRole("heading", { name: "No matching items" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("status")).toHaveTextContent(
        "Showing 1–5 of 11 items",
    );
});

it("combines category, location and stock status without matching zero-stock locations", async () => {
    const user = userEvent.setup();
    mount("/inventory?stock=out_of_stock");
    const status = screen.getByRole("combobox", { name: "Stock status" });
    expect(status).toHaveAttribute("data-value", "");
    await user.click(status);
    expect(
        screen.queryByRole("option", { name: "Out of stock" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Low stock" }));
    expect(screen.getByRole("status")).toHaveTextContent("1 item");
    expect(screen.getByRole("row", { name: /Part 01/ })).toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Category" }),
        "Consumables",
    );
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Location" }),
        "manila",
    );
    expect(
        screen.getByRole("heading", { name: "No matching items" }),
    ).toBeInTheDocument();
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Location" }),
        "cebu",
    );
    const row = within(screen.getByRole("row", { name: /Part 01/ }));
    expect(row.getByText("Cebu Store")).toBeInTheDocument();
    expect(row.queryByText("Manila Store")).not.toBeInTheDocument();
    expect(row.getByText("1 units")).toBeInTheDocument();
});
