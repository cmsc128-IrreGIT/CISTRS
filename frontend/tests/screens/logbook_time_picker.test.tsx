import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import StyledTimePicker from "../../src/shared/components/ui/styled_time_picker";

function mount(value = "") {
    const changed = vi.fn();
    render(
        <form>
            <StyledTimePicker
                id="flight-time"
                name="std_time"
                label="Scheduled departure time"
                defaultValue={value}
                className=""
                on_change={changed}
            />
        </form>,
    );
    const input = screen.getByLabelText(
        "Scheduled departure time",
    ) as HTMLInputElement;
    const trigger = screen.getByRole("button", {
        name: "Choose scheduled departure time",
    });
    const read = () => new FormData(input.form!).get("std_time");
    return { changed, input, trigger, read };
}
function popup() {
    return screen.getByRole("dialog", {
        name: "Choose scheduled departure time",
    });
}
function choose(group: string, option: string) {
    fireEvent.click(
        within(
            within(popup()).getByRole("radiogroup", { name: group }),
        ).getByRole("radio", { name: option }),
    );
}
it("keeps existing values and commits a 24-hour time only on Apply", () => {
    const { trigger, read, changed } = mount("14:45");
    fireEvent.click(trigger);
    expect(
        within(
            within(popup()).getByRole("radiogroup", { name: "Hour" }),
        ).getByRole("radio", { name: "02" }),
    ).toHaveAttribute("aria-checked", "true");
    choose("Hour", "12");
    choose("Minute", "07");
    choose("AM / PM", "AM");
    expect(read()).toBe("14:45");
    fireEvent.click(within(popup()).getByRole("button", { name: "Apply" }));
    expect(read()).toBe("00:07");
    expect(changed).toHaveBeenCalledTimes(1);
});
it("supports noon, clear, Escape, keyboard choices and manual time input", () => {
    const { trigger, read, input } = mount("00:00");
    fireEvent.click(trigger);
    choose("AM / PM", "PM");
    const minute = within(
        within(popup()).getByRole("radiogroup", { name: "Minute" }),
    ).getByRole("radio", { name: "00" });
    fireEvent.keyDown(minute, { key: "ArrowDown" });
    fireEvent.click(within(popup()).getByRole("button", { name: "Apply" }));
    expect(read()).toBe("12:01");
    fireEvent.click(trigger);
    choose("Hour", "05");
    fireEvent.keyDown(popup(), { key: "Escape" });
    expect(read()).toBe("12:01");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(trigger);
    fireEvent.click(within(popup()).getByRole("button", { name: "Clear" }));
    expect(read()).toBe("");
    fireEvent.change(input, { target: { value: "23:59" } });
    expect(read()).toBe("23:59");
});
