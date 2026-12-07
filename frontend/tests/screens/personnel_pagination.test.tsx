import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import Pagination from "../../src/shared/components/ui/pagination";

it("uses the styled Personnel page-size selector and retains page navigation", async () => {
    const user = userEvent.setup();
    const on_page_change = vi.fn();
    const on_page_size_change = vi.fn();
    const props = {
        page: 1,
        page_size: 5,
        default_page_size: 5,
        total_items: 9,
        on_page_change,
        on_page_size_change,
        item_label: "person",
        plural_label: "people",
        personnel_layout: true,
    };
    const { rerender } = render(<Pagination {...props} />);
    const selector = screen.getByRole("combobox", { name: "Rows per page" });
    expect(selector).toHaveTextContent("5");
    expect(screen.getByRole("status")).toHaveTextContent(
        "Showing 1–5 of 9 people",
    );
    expect(
        screen.getByRole("button", { name: "Previous page" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(on_page_change).toHaveBeenCalledWith(2);
    await user.click(selector);
    await user.click(screen.getByRole("option", { name: "10" }));
    expect(on_page_size_change).toHaveBeenCalledWith(10);
    rerender(<Pagination {...props} page_size={10} />);
    expect(
        screen.getByRole("combobox", { name: "Rows per page" }),
    ).toHaveTextContent("10");
    expect(
        screen.queryByRole("button", { name: "Next page" }),
    ).not.toBeInTheDocument();
});

it("uses the shared styled pagination control for other modules", async () => {
    const user = userEvent.setup();
    const on_page_size_change = vi.fn();
    render(
        <Pagination
            page={1}
            page_size={5}
            default_page_size={5}
            total_items={9}
            on_page_change={vi.fn()}
            on_page_size_change={on_page_size_change}
        />,
    );
    const selector = screen.getByRole("combobox", { name: "Rows per page" });
    expect(selector).toHaveTextContent("5");
    await user.click(selector);
    await user.click(screen.getByRole("option", { name: "10" }));
    expect(on_page_size_change).toHaveBeenCalledWith(10);
});
