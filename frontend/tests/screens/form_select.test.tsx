import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { useState } from "react";
import FormSelect from "../../src/shared/components/ui/form_select";
import { choose_option } from "../fixtures/select_option";

it("keeps native FormData and change bubbling with the styled popup", async () => {
    const changed = vi.fn();
    const saved = vi.fn();
    function Example() {
        const [value, setValue] = useState("");
        return (
            <form
                onChange={(event) =>
                    changed((event.target as HTMLSelectElement).value)
                }
                onSubmit={(event) => {
                    event.preventDefault();
                    saved(new FormData(event.currentTarget).get("status"));
                }}
            >
                <label htmlFor="status">Status</label>
                <FormSelect
                    id="status"
                    name="status"
                    required
                    value={value}
                    onChange={(event) => setValue(event.currentTarget.value)}
                >
                    <option value="" disabled>
                        Select status
                    </option>
                    <option value="active">Operational</option>
                    <option value="maintenance">Maintenance</option>
                </FormSelect>
                <button type="submit">Save</button>
            </form>
        );
    }
    const user = userEvent.setup();
    const view = render(<Example />);
    const control = screen.getByRole("combobox", { name: "Status" });
    expect(view.container.querySelector("select")).toBeInvalid();
    await user.click(control);
    expect(
        within(screen.getByRole("listbox")).getByRole("option", {
            name: "Select status",
        }),
    ).toBeDisabled();
    await user.keyboard("{End}{Enter}");
    expect(control).toHaveAttribute("data-value", "maintenance");
    expect(changed).toHaveBeenCalledExactlyOnceWith("maintenance");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saved).toHaveBeenCalledExactlyOnceWith("maintenance");
    expect(view.container.querySelector("select")).toBeValid();
});
it("preserves an uncontrolled selection, its form value and Escape dismissal", async () => {
    const user = userEvent.setup();
    const view = render(
        <form aria-label="Example">
            <label htmlFor="aircraft">Aircraft</label>
            <FormSelect id="aircraft" name="aircraft" defaultValue="a">
                <option value="a">RP-A</option>
                <option value="b">RP-B</option>
            </FormSelect>
        </form>,
    );
    const control = screen.getByRole("combobox", { name: "Aircraft" });
    await choose_option(user, control, "b");
    expect(control).toHaveAttribute("data-value", "b");
    expect(
        new FormData(view.container.querySelector("form")!).get("aircraft"),
    ).toBe("b");
    await user.click(control);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(control).toHaveFocus();
});
