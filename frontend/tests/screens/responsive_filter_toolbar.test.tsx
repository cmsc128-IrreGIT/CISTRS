import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ResponsiveFilterToolbar from "../../src/shared/components/forms/responsive_filter_toolbar";

it("toggles secondary filters without discarding the current selection", () => {
    const { container } = render(
        <ResponsiveFilterToolbar active_count={1}>
            <div className="filter-toolbar-search">
                <input aria-label="Search records" />
            </div>
            <label className="filter-toolbar-field">
                Status
                <select defaultValue="active">
                    <option value="active">Active</option>
                </select>
            </label>
        </ResponsiveFilterToolbar>,
    );
    const toggle = screen.getByRole("button", { name: "Filters (1 applied)" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelector("[data-compact-filters]")).toHaveAttribute(
        "data-compact-filters",
        "expanded",
    );
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByLabelText("Status")).toHaveValue("active");
});

it("offers a reset only for an active filter or search", () => {
    const clear = vi.fn();
    const { rerender } = render(
        <ResponsiveFilterToolbar active_count={0} on_clear={clear}>
            <div>Search</div>
            <div className="filter-toolbar-field">Status</div>
        </ResponsiveFilterToolbar>,
    );
    expect(
        screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
    rerender(
        <ResponsiveFilterToolbar active_count={2} on_clear={clear}>
            <div>Search</div>
            <div className="filter-toolbar-field">Status</div>
        </ResponsiveFilterToolbar>,
    );
    expect(
        screen.getByRole("button", { name: "Filters (2 applied)" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(clear).toHaveBeenCalledTimes(1);
});
