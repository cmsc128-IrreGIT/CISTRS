import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import LatestFlightCard from "../../src/features/dashboard/components/latest_flight_card";
import { latest_assigned_flight } from "../../src/features/dashboard/utils/latest_assigned_flight";
import type {
    LogbookEntry,
    LogbookEmployee,
} from "../../src/features/logbook/types/logbook_types";

const person = (id: string): LogbookEmployee => ({
    emp_UUID: id,
    emp_number: id,
    f_name: "Demo",
    l_name: "Pilot",
});
const row = (
    id: string,
    date: string,
    assignments: Partial<
        Pick<LogbookEntry, "pic" | "sic" | "observer" | "entered_by">
    > = {},
): LogbookEntry => ({
    sector_UUID: id,
    aircraft: {
        aircraft_UUID: "aircraft-1",
        registration: "RP-C208",
        status: "Airworthy",
        current_hours: 10,
    },
    flight_date: date,
    route: id,
    flight_status: { flight_status_UUID: "complete", status_name: "Completed" },
    flight_type: { flight_type_UUID: "charter", type_name: "Charter" },
    day_night: null,
    pic: person("other"),
    sic: null,
    observer: null,
    entered_by: person("other"),
    std: null,
    sta: null,
    off_block: null,
    airborne: null,
    touchdown: null,
    on_block: null,
    flight_time: null,
    pax_count: 0,
    fuel_departure: null,
    fuel_arrival: null,
    fuel_used: null,
    fuel_unit: null,
    delay_category: null,
    delay_cause: null,
    qa_check_status: null,
    fuel_transactions: [],
    ...assignments,
});
const records = [
    row("unrelated", "2026-12-09", { entered_by: person("me") }),
    row("CEB-MPH", "2026-12-08", { sic: person("me") }),
    row("older", "2026-12-07", { pic: person("me") }),
];

it("selects the latest assigned flight, not the latest flight entered by the pilot", () => {
    expect(latest_assigned_flight(records, "me")).toEqual({
        record: records[1],
        assignment: "Second in command",
    });
    expect(latest_assigned_flight([...records].reverse(), "me")?.record).toBe(
        records[1],
    );
    expect(latest_assigned_flight(records, "unknown")).toBeUndefined();
    expect(latest_assigned_flight(records, "")).toBeUndefined();
});
it("recognizes PIC and observer assignments", () => {
    expect(latest_assigned_flight([records[2]], "me")?.assignment).toBe(
        "Pilot in command",
    );
    expect(
        latest_assigned_flight(
            [row("observed", "2026-12-09", { observer: person("me") })],
            "me",
        )?.assignment,
    ).toBe("Observer");
});
it("shows the assigned route, status, crew role and record links", () => {
    render(
        <MemoryRouter>
            <LatestFlightCard
                records={records}
                employee_id="me"
                loading={false}
                error={null}
                reload={vi.fn()}
            />
        </MemoryRouter>,
    );
    expect(
        screen.getByRole("heading", { name: "Latest flight" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "CEB-MPH" })).toHaveAttribute(
        "href",
        "/logbook/CEB-MPH",
    );
    expect(screen.getByText("RP-C208")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Charter")).toBeInTheDocument();
    expect(screen.getByText("Second in command")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View logbook" })).toHaveAttribute(
        "href",
        "/logbook",
    );
    expect(screen.queryByText("unrelated")).not.toBeInTheDocument();
});
it("does not show stale flights during loading or errors and supports retry", async () => {
    const reload = vi.fn();
    const view = render(
        <MemoryRouter>
            <LatestFlightCard
                records={records}
                employee_id="me"
                loading
                error={null}
                reload={reload}
            />
        </MemoryRouter>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
        "Loading flight records",
    );
    expect(screen.queryByText("CEB-MPH")).not.toBeInTheDocument();
    view.rerender(
        <MemoryRouter>
            <LatestFlightCard
                records={records}
                employee_id="me"
                loading={false}
                error="network"
                reload={reload}
            />
        </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
        "Could not load flight records",
    );
    await userEvent.click(
        screen.getByRole("button", { name: "Retry logbook" }),
    );
    expect(reload).toHaveBeenCalledOnce();
    view.rerender(
        <MemoryRouter>
            <LatestFlightCard
                records={records}
                employee_id="unknown"
                loading={false}
                error={null}
                reload={reload}
            />
        </MemoryRouter>,
    );
    expect(
        screen.getByText("No assigned flights recorded."),
    ).toBeInTheDocument();
    expect(screen.queryByText("CEB-MPH")).not.toBeInTheDocument();
});
