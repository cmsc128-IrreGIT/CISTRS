import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import LogbookForm from "../../src/features/logbook/components/logbook_form";

afterEach(() => {
    cleanup();
    localStorage.removeItem("form-draft:anonymous:logbook:new");
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

it("lets users return to an earlier step from the step indicator", () => {
    localStorage.setItem(
        "form-draft:anonymous:logbook:new",
        JSON.stringify({ v: 1, savedAt: Date.now(), data: { step: 2 } }),
    );
    const on_submit = vi.fn();
    render(
        <MemoryRouter>
            <LogbookForm
                aircraft_options={[]}
                flight_status_options={[]}
                flight_type_options={[]}
                delay_category_options={[]}
                on_submit={on_submit}
            />
        </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: "Review" })).toBeNull();
    fireEvent.click(
        screen.getByRole("button", { name: "General Flight Details" }),
    );
    expect(screen.getByRole("heading", { name: /Step 1 of 4/ })).toHaveFocus();
    expect(on_submit).not.toHaveBeenCalled();
});

it("calculates fuel used from both readings and submits it as a read-only value", () => {
    localStorage.setItem(
        "form-draft:anonymous:logbook:new",
        JSON.stringify({
            v: 1,
            savedAt: Date.now(),
            data: { step: 2 },
        }),
    );
    render(
        <MemoryRouter>
            <LogbookForm
                aircraft_options={[]}
                flight_status_options={[]}
                flight_type_options={[]}
                delay_category_options={[]}
                on_submit={vi.fn()}
            />
        </MemoryRouter>,
    );
    const departure = screen.getByRole("spinbutton", {
        name: "Fuel at departure",
    });
    const arrival = screen.getByRole("spinbutton", { name: "Fuel at arrival" });
    const used = screen.getByLabelText("Fuel used");
    expect(used.tagName).toBe("OUTPUT");
    expect(used).not.toHaveAttribute("tabindex");
    fireEvent.change(departure, { target: { value: "12.35" } });
    expect(used).toHaveTextContent("—");
    fireEvent.change(arrival, { target: { value: "2.22" } });
    expect(used).toHaveTextContent("10.13");
    expect(new FormData(used.closest("form")!).get("fuel_used")).toBe("10.13");
    fireEvent.change(arrival, { target: { value: "12.35" } });
    expect(used).toHaveTextContent(/^0$/);
});

it("shows errors on individual required fields and clears the edited field", () => {
    const { container } = render(
        <MemoryRouter>
            <LogbookForm
                aircraft_options={[]}
                flight_status_options={[]}
                flight_type_options={[]}
                delay_category_options={[]}
                on_submit={vi.fn()}
            />
        </MemoryRouter>,
    );
    fireEvent.submit(container.querySelector("form")!);

    const route = screen.getByRole("textbox", { name: /Route/ });
    const flight_date = screen.getByRole("button", { name: "Flight date" });
    expect(route).toHaveAccessibleDescription("Enter a route.");
    expect(flight_date).toHaveAccessibleDescription("Enter a flight date.");

    fireEvent.change(route, { target: { value: "RPLL–RPVM" } });
    expect(route).not.toHaveAttribute("aria-invalid");
    expect(flight_date).toHaveAttribute("aria-invalid", "true");
});

it("mutes adjacent-month dates and prevents selecting flight dates after today", () => {
    vi.stubEnv("TZ", "Asia/Manila");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T16:30:00.000Z"));

    const { container } = render(
        <MemoryRouter>
            <LogbookForm
                aircraft_options={[
                    {
                        aircraft_UUID: "aircraft-1",
                        registration: "RP-C0001",
                        status: "Active",
                        current_hours: 0,
                    },
                ]}
                flight_status_options={[]}
                flight_type_options={[]}
                delay_category_options={[]}
                on_submit={vi.fn().mockResolvedValue(undefined)}
            />
        </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Flight date" }));

    const previous_month_day = container.querySelector<HTMLButtonElement>(
        '[data-date="2026-11-30"]',
    );
    const tomorrow = container.querySelector<HTMLButtonElement>(
        '[data-date="2026-12-02"]',
    );
    const future_day = container.querySelector<HTMLButtonElement>(
        '[data-date="2026-12-03"]',
    );
    expect(previous_month_day).not.toBeNull();
    expect(previous_month_day).toBeEnabled();
    expect(previous_month_day).toHaveClass("text-slate-500");
    expect(tomorrow).toBeDisabled();
    expect(future_day).toBeDisabled();

    fireEvent.click(previous_month_day!);
    expect(
        container.querySelector<HTMLInputElement>('[name="flight_date"]'),
    ).toHaveValue("2026-11-30");
});

it("allows today's local date when UTC is still on the previous day", () => {
    vi.stubEnv("TZ", "Asia/Manila");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T16:30:00.000Z"));

    const { container } = render(
        <MemoryRouter>
            <LogbookForm
                aircraft_options={[
                    {
                        aircraft_UUID: "aircraft-1",
                        registration: "RP-C0001",
                        status: "Active",
                        current_hours: 0,
                    },
                ]}
                flight_status_options={[]}
                flight_type_options={[]}
                delay_category_options={[]}
                on_submit={vi.fn().mockResolvedValue(undefined)}
            />
        </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Flight date" }));
    const today = container.querySelector<HTMLButtonElement>(
        '[data-date="2026-12-01"]',
    );
    expect(today).toBeEnabled();
    fireEvent.click(today!);

    expect(
        container.querySelector<HTMLInputElement>('[name="flight_date"]'),
    ).toHaveValue("2026-12-01");
});
