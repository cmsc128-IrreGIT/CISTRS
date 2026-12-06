import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import InventoryLifecycleDialog from "../../src/features/inventory/components/inventory_lifecycle_dialog";
import type { InventoryItem } from "../../src/features/inventory/types/inventory_types";

const item: InventoryItem = {
    part_UUID: "part-1",
    part_number: "PN-1",
    part_name: "Oil filter",
    photo_url: null,
    unit_of_measure: "pcs",
    min_stock_level: 1,
    description: null,
    decommissioned_at: null,
    decommission_reason: null,
    total_quantity: 4,
    is_low_stock: false,
    locations: [],
    suppliers: [],
    manufacturers: [],
};

beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
        configurable: true,
        value(this: HTMLDialogElement) {
            this.open = true;
        },
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
        configurable: true,
        value(this: HTMLDialogElement) {
            this.open = false;
        },
    });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it("requires a reason and submits the trimmed decommission reason", async () => {
    const user = userEvent.setup();
    const on_saved = vi.fn().mockResolvedValue(undefined);
    const on_close = vi.fn();

    render(
        <InventoryLifecycleDialog
            item={item}
            on_close={on_close}
            on_saved={on_saved}
        />,
    );

    const confirm = screen.getByRole("button", { name: "Decommission" });
    expect(confirm).toBeDisabled();
    await user.type(
        screen.getByRole("textbox", {
            name: /Reason for decommissioning/,
        }),
        "  No longer approved for use  ",
    );
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    await waitFor(() =>
        expect(on_saved).toHaveBeenCalledWith("No longer approved for use"),
    );
    expect(on_close).toHaveBeenCalledOnce();
});

it("shows lifecycle API errors and keeps the dialog open", async () => {
    const user = userEvent.setup();
    const on_saved = vi
        .fn()
        .mockRejectedValue(new Error("Part is already decommissioned"));
    const on_close = vi.fn();

    render(
        <InventoryLifecycleDialog
            item={item}
            on_close={on_close}
            on_saved={on_saved}
        />,
    );

    await user.type(
        screen.getByRole("textbox", {
            name: /Reason for decommissioning/,
        }),
        "Obsolete",
    );
    await user.click(screen.getByRole("button", { name: "Decommission" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
        "Part is already decommissioned",
    );
    expect(on_close).not.toHaveBeenCalled();
});
