import { expect, it } from "vitest";
import {
    validate_event_dates,
    validate_event_order,
    type FieldErrors,
} from "../../src/features/logbook/utils/logbook_field_validation";

it("requires event dates to match the entered flight date", () => {
    const values = new Map<string, string>([
        ["flight_date", "2026-12-01"],
        ["std_date", "2026-11-30"],
        ["std_time", "10:00"],
        ["sta_date", "2026-12-02"],
        ["sta_time", "12:00"],
    ]);
    const errors: FieldErrors = {};

    validate_event_dates(
        (name) => values.get(name) ?? "",
        "2026-12-31",
        errors,
        "2027-01-01",
    );

    expect(errors.std_date).toBe(
        "Flight event date must match the flight date.",
    );
    expect(errors.sta_date).toBe(
        "Flight event date must match the flight date.",
    );
});

it("accepts local tomorrow for every flight event and rejects later dates", () => {
    const events = [
        "std",
        "sta",
        "off_block",
        "airborne",
        "touchdown",
        "on_block",
    ] as const;
    const values = new Map([["flight_date", "2026-12-06"]]);
    for (const event of events) {
        values.set(`${event}_date`, "2026-12-07");
        values.set(`${event}_time`, "06:30");
    }
    const errors: FieldErrors = {};
    const { timestamps } = validate_event_dates(
        (name) => values.get(name) ?? "",
        "2026-12-06",
        errors,
        "2026-12-07",
    );

    expect(errors).toEqual({});
    for (const event of events) {
        expect(timestamps[event]).toBe("2026-12-07T06:30:00.000Z");
    }

    values.set("on_block_date", "2026-12-08");
    validate_event_dates(
        (name) => values.get(name) ?? "",
        "2026-12-06",
        errors,
        "2026-12-07",
    );
    expect(errors.on_block_date).toBe("Choose tomorrow or an earlier date.");
});

it("names the previous flight event when event times are out of order", () => {
    const errors: FieldErrors = {};

    validate_event_order(
        {
            off_block: "10:00",
            airborne: "09:00",
            touchdown: "08:00",
            on_block: "07:00",
        },
        errors,
    );

    expect(errors.airborne_time).toBe(
        "Airborne time cannot be earlier than off-block time.",
    );
    expect(errors.touchdown_time).toBe(
        "Touchdown time cannot be earlier than airborne time.",
    );
    expect(errors.on_block_time).toBe(
        "On-block time cannot be earlier than touchdown time.",
    );
});

it("compares against the previous event that has a time", () => {
    const errors: FieldErrors = {};

    validate_event_order(
        {
            off_block: "10:00",
            airborne: null,
            touchdown: "09:00",
            on_block: null,
        },
        errors,
    );

    expect(errors.touchdown_time).toBe(
        "Touchdown time cannot be earlier than off-block time.",
    );
});
