import { choose_option } from "../fixtures/select_option";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import InventoryStockWorkflowDialog from "../../src/features/inventory/components/inventory_stock_workflow_dialog";
import type { InventoryItem } from "../../src/features/inventory/types/inventory_types";

const locations = vi.hoisted(() => [
    { location_UUID: "loc-a", location_name: "Main store", storage_area: "A" },
    {
        location_UUID: "loc-b",
        location_name: "Hangar store",
        storage_area: "B",
    },
]);
vi.mock("../../src/features/inventory/hooks/use_inventory_locations", () => ({
    default: () => ({
        locations,
        is_loading: false,
        error: null,
        reload: vi.fn(),
    }),
}));
vi.mock("../../src/features/inventory/hooks/use_inventory_lookups", () => ({
    default: () => ({ suppliers: [] }),
}));
vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    useAircraftData: () => ({
        aircraft: [{ id: "aircraft-a", registration: "RP-C8333" }],
        loading: false,
        error: "",
        reload: vi.fn(),
    }),
}));
const item: InventoryItem = {
    part_UUID: "part-1",
    part_number: "PN-001",
    part_name: "Brake assembly",
    photo_url: null,
    unit_of_measure: "pcs",
    min_stock_level: 1,
    description: null,
    decommissioned_at: null,
    decommission_reason: null,
    total_quantity: 8,
    is_low_stock: false,
    locations: locations.map((location, index) => ({
        ...location,
        status_UUID: `stock-${index}`,
        current_quantity: 4,
    })),
    suppliers: [],
    manufacturers: [],
};
beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
        configurable: true,
        value(this: HTMLDialogElement) {
            this.setAttribute("open", "");
        },
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
        configurable: true,
        value(this: HTMLDialogElement) {
            this.removeAttribute("open");
        },
    });
});
afterEach(cleanup);
it.each(["receive", "issue"] as const)(
    "marks invalid fields and permits corrected %s review",
    async (mode) => {
        const user = userEvent.setup();
        render(
            <InventoryStockWorkflowDialog
                mode={mode}
                item={item}
                on_close={vi.fn()}
                on_saved={vi.fn()}
            />,
        );
        const dialog = within(
            screen.getByRole("dialog", {
                name: mode === "issue" ? "Issue stock" : "Receive stock",
            }),
        );
        const location = dialog.getByRole("combobox", { name: /Location/ });
        const quantity = dialog.getByRole("spinbutton", { name: /Quantity/ });
        await user.click(
            dialog.getByRole("button", {
                name: mode === "issue" ? "Review issue" : "Review receipt",
            }),
        );
        expect(location).toHaveAttribute("aria-invalid", "true");
        expect(location).toHaveAccessibleDescription("Select a location.");
        expect(quantity).toHaveAttribute("aria-invalid", "true");
        expect(quantity).toHaveAccessibleDescription(
            "Enter a valid whole quantity.",
        );
        expect(dialog.getByRole("alert")).toHaveTextContent(
            "Check the highlighted fields",
        );
        if (mode === "issue") {
            const aircraft = dialog.getByRole("combobox", { name: /Aircraft/ });
            const purpose = dialog.getByRole("textbox", { name: /Purpose/ });
            expect(aircraft).toHaveAttribute("aria-invalid", "true");
            expect(purpose).toHaveAttribute("aria-invalid", "true");
            await choose_option(user, aircraft, "aircraft-a");
            await user.type(purpose, "Scheduled maintenance");
        }
        await choose_option(user, location, "loc-a");
        await user.type(quantity, "2");
        expect(location).not.toHaveAttribute("aria-invalid", "true");
        expect(quantity).not.toHaveAttribute("aria-invalid", "true");
        await user.click(
            dialog.getByRole("button", {
                name: mode === "issue" ? "Review issue" : "Review receipt",
            }),
        );
        expect(
            screen.getByRole("dialog", {
                name:
                    mode === "issue"
                        ? "Review stock issue"
                        : "Review stock receipt",
            }),
        ).toBeInTheDocument();
    },
);
