import { within } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
export async function choose_option(
    user: ReturnType<typeof userEvent.setup>,
    control: HTMLElement,
    value: string,
) {
    if (control instanceof HTMLSelectElement) {
        await user.selectOptions(control, value);
        return;
    }
    if (control.getAttribute("aria-expanded") !== "true")
        await user.click(control);
    const id = control.getAttribute("aria-controls");
    const list = id && document.getElementById(id);
    if (!list) throw Error("Select popup did not open");
    const option = within(list)
        .getAllByRole("option")
        .find((entry) => entry.getAttribute("data-value") === value);
    if (!option) throw Error("Missing option: " + value);
    await user.click(option);
}
