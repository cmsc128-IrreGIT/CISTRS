import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StyledDatePicker from "../../src/shared/components/ui/styled_date_picker";

afterEach(cleanup);

function open_calendar() {
    fireEvent.click(screen.getByLabelText("Date of birth"));
    return within(screen.getByRole("dialog", { name: "Choose date" }));
}

it("opens an empty birth-date calendar at the age cutoff without selecting a date", () => {
    const on_change = vi.fn();
    render(
        <>
            <label htmlFor="birth">Date of birth</label>
            <StyledDatePicker
                id="birth"
                value=""
                required
                max_date="2008-03-15"
                show_today={false}
                on_change={on_change}
            />
        </>,
    );
    const calendar = open_calendar();
    expect(
        calendar.getByRole("button", { name: "Calendar month" }),
    ).toHaveTextContent("March 2008");
    expect(
        calendar.queryByRole("button", { name: "Today", exact: true }),
    ).not.toBeInTheDocument();
    expect(
        calendar.getByRole("button", { name: "2008-03-16", exact: true }),
    ).toBeDisabled();
    expect(
        calendar.getByRole("button", { name: "2008-03-15", exact: true }),
    ).toBeEnabled();
    expect(on_change).not.toHaveBeenCalled();
    fireEvent.click(
        calendar.getByRole("button", { name: "2008-03-15", exact: true }),
    );
    expect(on_change).toHaveBeenCalledWith("2008-03-15");
});

it("opens an existing birth date in its saved month and supports direct year entry", () => {
    const on_change = vi.fn();
    render(
        <>
            <label htmlFor="birth">Date of birth</label>
            <StyledDatePicker
                id="birth"
                value="1995-06-12"
                required
                max_date="2008-03-15"
                show_today={false}
                on_change={on_change}
            />
        </>,
    );
    const calendar = open_calendar();
    expect(
        calendar.getByRole("button", { name: "Calendar month" }),
    ).toHaveTextContent("June 1995");
    expect(
        calendar.getByRole("button", { name: "1995-06-12", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(calendar.getByRole("button", { name: "Calendar month" }));
    const months = within(
        calendar.getByRole("group", { name: "Choose month and year" }),
    );
    fireEvent.change(months.getByLabelText("Calendar year"), {
        target: { value: "1985" },
    });
    fireEvent.click(
        months.getByRole("button", { name: "January", exact: true }),
    );
    expect(
        calendar.getByRole("button", { name: "Calendar month" }),
    ).toHaveTextContent("January 1985");
    expect(on_change).not.toHaveBeenCalled();
});

it("retains the Today shortcut by default for other calendars", () => {
    render(
        <>
            <label htmlFor="hired">Date hired</label>
            <StyledDatePicker
                id="hired"
                value=""
                required
                on_change={vi.fn()}
            />
        </>,
    );
    fireEvent.click(screen.getByLabelText("Date hired"));
    expect(
        within(screen.getByRole("dialog", { name: "Choose date" })).getByRole(
            "button",
            { name: "Today", exact: true },
        ),
    ).toBeEnabled();
});
