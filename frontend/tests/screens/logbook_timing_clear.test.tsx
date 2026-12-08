import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import LogbookForm from "../../src/features/logbook/components/logbook_form";
import { sector } from "../fixtures/logbook_sectors";

const events = [
    ["std", "Scheduled departure"],
    ["sta", "Scheduled arrival"],
    ["off_block", "Off-block"],
    ["airborne", "Airborne"],
    ["touchdown", "Touchdown"],
    ["on_block", "On-block"],
] as const;

vi.mock("../../src/shared/api/client", async (original) => ({
    ...(await original<typeof import("../../src/shared/api/client")>()),
    api: vi.fn(async () => []),
}));

function mount(edit: boolean) {
    localStorage.setItem(
        `form-draft:anonymous:logbook:${edit ? sector.sector_UUID : "new"}`,
        JSON.stringify({ v: 1, savedAt: Date.now(), data: { step: 1 } }),
    );
    const initial = edit
        ? {
              ...sector,
              std: "2026-10-08T08:00:00Z",
              sta: "2026-10-08T09:00:00Z",
              off_block: "2026-10-08T07:55:00Z",
              airborne: "2026-10-08T08:05:00Z",
              touchdown: "2026-10-08T08:55:00Z",
              on_block: "2026-10-08T09:00:00Z",
          }
        : undefined;
    const { container } = render(
        <MemoryRouter>
            <LogbookForm
                initial_values={initial}
                aircraft_options={[]}
                flight_status_options={[]}
                flight_type_options={[]}
                delay_category_options={[]}
                on_submit={vi.fn()}
            />
        </MemoryRouter>,
    );
    const form = container.querySelector("form")!;
    return { form, read: (name: string) => new FormData(form).get(name) };
}

function open_date(label: string) {
    fireEvent.click(screen.getByRole("button", { name: `${label} date` }));
    return screen.getByRole("dialog");
}

it("clears each of the six existing event times only when its own date is cleared", () => {
    const { read } = mount(true);
    for (const [index, [name, label]] of events.entries()) {
        expect(read(`${name}_date`)).toBe("2026-10-08");
        expect(read(`${name}_time`)).not.toBe("");
        const other = events[index + 1]?.[0];
        const other_time = other ? read(`${other}_time`) : null;
        fireEvent.click(
            within(open_date(label)).getByRole("button", {
                name: "Clear date",
            }),
        );
        expect(read(`${name}_date`)).toBe("");
        expect(read(`${name}_time`)).toBe("");
        expect(screen.getByLabelText(`${label} time`)).toHaveValue("");
        if (other) expect(read(`${other}_time`)).toBe(other_time);
    }
});

it("preserves a time when choosing another date and clears newly entered times repeatedly", () => {
    const { read } = mount(false);
    const label = "Scheduled departure";
    function choose_date() {
        const calendar = open_date(label);
        const day = calendar.querySelector<HTMLButtonElement>(
            "[data-date]:not([disabled]):not([aria-pressed=true])",
        )!;
        fireEvent.click(day);
    }
    choose_date();
    fireEvent.change(screen.getByLabelText(`${label} time`), {
        target: { value: "12:34" },
    });
    choose_date();
    expect(read("std_time")).toBe("12:34");
    fireEvent.click(
        within(open_date(label)).getByRole("button", { name: "Clear date" }),
    );
    expect(read("std_time")).toBe("");
    choose_date();
    expect(read("std_time")).toBe("");
    fireEvent.click(
        screen.getByRole("button", { name: "Choose scheduled departure time" }),
    );
    const popup = screen.getByRole("dialog", {
        name: "Choose scheduled departure time",
    });
    fireEvent.click(within(popup).getByRole("button", { name: "Apply" }));
    expect(read("std_time")).toBe("00:00");
    fireEvent.click(
        within(open_date(label)).getByRole("button", { name: "Clear date" }),
    );
    expect(read("std_time")).toBe("");
});

it("shows the agreed QA and delay hints without setting a default status", () => {
    mount(false);
    expect(screen.getByPlaceholderText("e.g. Pending review")).toHaveValue("");
    expect(
        screen.getByPlaceholderText(
            "Describe the reason for the delay, if applicable.",
        ),
    ).toHaveValue("");
    expect(
        screen.getByRole("button", { name: "About qa check status" }),
    ).toBeInTheDocument();
});
