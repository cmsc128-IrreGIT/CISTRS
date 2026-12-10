import { choose_option } from "../fixtures/select_option";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import InventoryForm from "../../src/features/inventory/components/inventory_form";
import type {
    InventoryFormValues,
    InventoryLocation,
} from "../../src/features/inventory/types/inventory_types";

afterEach(cleanup);
const valid_values: InventoryFormValues = {
    part_name: "Test Filter",
    part_number: "TEST-001",
    unit_of_measure: "pcs",
    min_stock_level: 2,
    description: "",
};
const locations: InventoryLocation[] = [
    {
        status_UUID: "status-1",
        location_UUID: "location-1",
        location_name: "Store",
        storage_area: null,
        current_quantity: 0,
    },
];
function render_form(
    initial_values?: InventoryFormValues,
    available_locations = locations,
) {
    const on_submit = vi.fn();
    const on_cancel = vi.fn();
    render(
        <InventoryForm
            initial_values={initial_values}
            locations={available_locations}
            units={["pcs", "box"]}
            categories={["Hydraulic", "Electrical"]}
            on_submit={on_submit}
            on_cancel={on_cancel}
        />,
    );
    return { on_submit, on_cancel, user: userEvent.setup() };
}
async function fill_required(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("Item name *"), " Test Filter ");
    await user.type(screen.getByLabelText("Part number *"), " TEST-001 ");
    await user.click(screen.getByLabelText("Unit *"));
    expect(
        screen.queryByRole("button", { name: "Other…" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "pcs" }));
    await user.clear(screen.getByLabelText("Minimum stock level *"));
    await user.type(screen.getByLabelText("Minimum stock level *"), "2");
}
async function review_and_save(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Review entry" }));
    await user.click(screen.getByRole("button", { name: "Save item" }));
}
describe("Inventory form", () => {
    it("submits trimmed values and opening stock with a location ID", async () => {
        const { user, on_submit } = render_form();
        await fill_required(user);
        await choose_option(user, screen.getByLabelText(/^Location/), "Store");
        await user.clear(screen.getByLabelText("Opening quantity *"));
        await user.type(screen.getByLabelText("Opening quantity *"), "5");
        await review_and_save(user);
        expect(on_submit).toHaveBeenCalledExactlyOnceWith(valid_values, {
            location_UUID: "location-1",
            quantity: 5,
        });
    });
    it("restores an unfinished item with its custom unit and opening stock", async () => {
        const first = render_form();
        await fill_required(first.user);
        await choose_option(
            first.user,
            screen.getByLabelText(/^Location/),
            "Store",
        );
        await first.user.clear(screen.getByLabelText("Opening quantity *"));
        await first.user.type(screen.getByLabelText("Opening quantity *"), "5");
        cleanup();

        const { user, on_submit } = render_form();
        expect(screen.getByLabelText("Item name *")).toHaveValue(
            " Test Filter ",
        );
        expect(screen.getByLabelText("Opening quantity *")).toHaveValue(5);
        expect(screen.getByLabelText(/^Location/)).toHaveAttribute(
            "data-value",
            "Store",
        );
        await review_and_save(user);
        expect(on_submit).toHaveBeenCalledExactlyOnceWith(valid_values, {
            location_UUID: "location-1",
            quantity: 5,
        });
        cleanup();

        render_form();
        expect(screen.getByLabelText("Item name *")).toHaveValue("");
    });
    it("blocks blank required fields", async () => {
        const { user, on_submit } = render_form();
        await user.click(screen.getByRole("button", { name: "Next" }));
        expect(on_submit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Item name *")).toBeInvalid();
        expect(screen.getByLabelText("Item name *")).toHaveFocus();
        expect(
            screen.getByText(
                "Enter an item name. Spaces alone are not accepted.",
            ),
        ).toBeVisible();
    });
    it("rejects whitespace names and allows correction", async () => {
        const { user, on_submit } = render_form({
            ...valid_values,
            part_name: "   ",
        });
        await user.click(screen.getByRole("button", { name: "Save" }));
        expect(on_submit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Item name *")).toBeInvalid();
        await user.clear(screen.getByLabelText("Item name *"));
        await user.type(screen.getByLabelText("Item name *"), "Test Filter");
        await user.click(screen.getByRole("button", { name: "Save" }));
        expect(on_submit).toHaveBeenCalledExactlyOnceWith(
            valid_values,
            undefined,
        );
    });
    it("blocks negative opening quantities", async () => {
        const { user, on_submit } = render_form();
        await fill_required(user);
        await user.clear(screen.getByLabelText("Opening quantity *"));
        await user.type(screen.getByLabelText("Opening quantity *"), "-1");
        await user.click(screen.getByRole("button", { name: "Next" }));
        expect(on_submit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Opening quantity *")).toBeInvalid();
    });
    it("requires a location when opening stock is positive", async () => {
        const { user, on_submit } = render_form();
        await fill_required(user);
        await user.clear(screen.getByLabelText("Opening quantity *"));
        await user.type(screen.getByLabelText("Opening quantity *"), "5");
        await user.click(screen.getByRole("button", { name: "Next" }));
        expect(on_submit).not.toHaveBeenCalled();
        expect(screen.getByLabelText(/^Location/)).toBeInvalid();
        await choose_option(user, screen.getByLabelText(/^Location/), "Store");
        await review_and_save(user);
        expect(on_submit).toHaveBeenCalledOnce();
    });
    it("steps quantities with visible controls without going below zero", async () => {
        const { user, on_submit } = render_form();
        const opening = screen.getByLabelText("Opening quantity *");
        const increase = screen.getByRole("button", {
            name: "Increase opening quantity",
        });
        const decrease = screen.getByRole("button", {
            name: "Decrease opening quantity",
        });
        await user.click(decrease);
        expect(opening).toHaveValue(0);
        await user.click(increase);
        expect(opening).toHaveValue(1);
        await user.click(decrease);
        expect(opening).toHaveValue(0);
        await user.click(
            screen.getByRole("button", {
                name: "Increase minimum stock level",
            }),
        );
        expect(screen.getByLabelText("Minimum stock level *")).toHaveValue(1);
        expect(screen.getByLabelText("Expiry date")).toBeEnabled();
        expect(on_submit).not.toHaveBeenCalled();
    });
    it("filters storage areas by location and sends the selected area's ID", async () => {
        const { user, on_submit } = render_form(undefined, [
            { ...locations[0], storage_area: "Warehouse A" },
            {
                ...locations[0],
                location_UUID: "location-2",
                storage_area: "Warehouse B",
            },
            {
                ...locations[0],
                location_UUID: "location-3",
                location_name: "Hangar",
                storage_area: "Bay 1",
            },
        ]);
        const location = screen.getByLabelText(/^Location/);
        const area = screen.getByLabelText("Storage area");
        expect(area).toBeDisabled();
        await fill_required(user);
        await choose_option(user, location, "Store");
        await user.click(area);
        expect(
            screen.queryByRole("option", { name: "Bay 1" }),
        ).not.toBeInTheDocument();
        await user.keyboard("{Escape}");
        await user.click(
            screen.getByRole("button", { name: "Increase opening quantity" }),
        );
        await user.click(screen.getByRole("button", { name: "Next" }));
        expect(area).toBeInvalid();
        expect(area).toHaveFocus();
        expect(on_submit).not.toHaveBeenCalled();
        await choose_option(user, area, "location-2");
        await choose_option(user, location, "Hangar");
        expect(area).toHaveAttribute("data-value", "location-3");
        await choose_option(user, location, "Store");
        expect(area).toHaveAttribute("data-value", "");
        await choose_option(user, area, "location-2");
        await review_and_save(user);
        expect(on_submit).toHaveBeenCalledExactlyOnceWith(valid_values, {
            location_UUID: "location-2",
            quantity: 1,
        });
    });
    it("does not submit when cancelled", async () => {
        const { user, on_submit, on_cancel } = render_form(valid_values);
        await user.click(screen.getByRole("button", { name: "Cancel" }));
        expect(on_cancel).toHaveBeenCalledOnce();
        expect(on_submit).not.toHaveBeenCalled();
    });
});

it("submits an approved inventory category", async () => {
    const { user, on_submit } = render_form();
    await fill_required(user);
    await choose_option(user, screen.getByLabelText(/^Location/), "Store");
    await choose_option(user, screen.getByLabelText("Category"), "Electrical");
    await review_and_save(user);
    expect(on_submit).toHaveBeenCalledWith(
        { ...valid_values, category: "Electrical" },
        undefined,
    );
});

it("keeps add wizard entries when navigating and submits only after review", async () => {
    const { user, on_submit } = render_form();
    await fill_required(user);
    await choose_option(user, screen.getByLabelText(/^Location/), "Store");
    expect(screen.getByLabelText("Description")).not.toBeVisible();
    await user.click(screen.getByRole("button", { name: "Next" }));
    const description = screen.getByLabelText("Description");
    await user.type(description, "Replacement filter");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Item name *")).toHaveValue(" Test Filter ");
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(description).toHaveValue("Replacement filter");
    await user.click(screen.getByRole("button", { name: "Review entry" }));
    expect(
        screen.getByRole("heading", { name: "Review inventory item" }),
    ).toBeVisible();
    expect(
        screen.getByText("Replacement filter", { selector: "dd" }),
    ).toBeVisible();
    expect(on_submit).not.toHaveBeenCalled();
    expect(
        screen.queryByRole("button", { name: /^Edit /i }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.clear(description);
    await user.type(description, "Updated filter");
    await user.click(screen.getByRole("button", { name: "Review entry" }));
    expect(
        screen.getByText("Updated filter", { selector: "dd" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Save item" }));
    expect(on_submit).toHaveBeenCalledExactlyOnceWith(
        { ...valid_values, description: "Updated filter" },
        undefined,
    );
});
