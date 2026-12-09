import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import StyledDatePicker from "../../src/shared/components/ui/styled_date_picker";
import StyledSuggestionInput from "../../src/shared/components/ui/styled_suggestion_input";

function Suggestions({ disabled = false }: { disabled?: boolean }) {
    const [value, set_value] = useState("");
    return (
        <form>
            <label htmlFor="kind">Type</label>
            <StyledSuggestionInput
                id="kind"
                name="kind"
                value={value}
                on_change={set_value}
                options={["Uptake", "Defuel"]}
                maxLength={50}
                required
                disabled={disabled}
            />
        </form>
    );
}

it("filters suggestions and preserves arbitrary text and form data", async () => {
    const user = userEvent.setup();
    const { container } = render(<Suggestions />);
    const field = screen.getByRole("combobox", {
        name: "Type",
    }) as HTMLInputElement;
    expect(container.querySelector("datalist")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show suggestions" }));
    await user.click(screen.getByRole("option", { name: "Uptake" }));
    expect(field).toHaveValue("Uptake");
    await user.clear(field);
    await user.type(field, "def");
    expect(
        screen.queryByRole("option", { name: "Uptake" }),
    ).not.toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(field).toHaveValue("Defuel");
    await user.clear(field);
    await user.type(field, "Custom transaction");
    expect(field).toHaveValue("Custom transaction");
    expect(new FormData(field.form!).get("kind")).toBe("Custom transaction");
    expect(field).toBeRequired();
});

it("dismisses suggestions without changing text and respects disabled fields", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Suggestions />);
    const field = screen.getByRole("combobox", { name: "Type" });
    await user.click(field);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field).toHaveValue("");
    rerender(<Suggestions disabled />);
    expect(field).toBeDisabled();
    expect(
        screen.getByRole("button", { name: "Show suggestions" }),
    ).toBeDisabled();
});

it("enforces the earliest and latest dates and permits clearing an optional date", () => {
    const change = vi.fn();
    render(
        <StyledDatePicker
            id="expiry"
            value="2026-12-10"
            min_date="2026-12-05"
            max_date="2026-12-20"
            on_change={change}
        />,
    );
    const trigger = screen.getByRole("button", { name: "10 Dec 2026" });
    fireEvent.click(trigger);
    let panel = within(screen.getByRole("dialog", { name: "Choose date" }));
    expect(panel.getByRole("button", { name: "2026-12-04" })).toBeDisabled();
    expect(panel.getByRole("button", { name: "2026-12-21" })).toBeDisabled();
    fireEvent.click(panel.getByRole("button", { name: "2026-12-05" }));
    expect(change).toHaveBeenLastCalledWith("2026-12-05");
    fireEvent.click(trigger);
    panel = within(screen.getByRole("dialog", { name: "Choose date" }));
    fireEvent.click(panel.getByRole("button", { name: "Clear" }));
    expect(change).toHaveBeenLastCalledWith("");
});
