import type {
    LogbookFormValues,
    LogbookFuelDraft,
    LogbookSectorInput,
} from "../types/logbook_types";

const flight_events = [
    "std",
    "sta",
    "off_block",
    "airborne",
    "touchdown",
    "on_block",
] as const;
export type FlightEvent = (typeof flight_events)[number];
export type FieldName =
    | keyof LogbookFormValues
    | `${FlightEvent}_${"date" | "time"}`
    | `fuel_${number}_${keyof LogbookFuelDraft}`;
export type FieldErrors = Partial<Record<FieldName, string>>;

type ReadField = (name: FieldName) => string;

const flight_date_format = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
});

function format_flight_date(date: string) {
    const value = new Date(`${date}T00:00:00`);
    return Number.isNaN(value.getTime())
        ? date
        : flight_date_format.format(value);
}

export const crew_fields = [
    "pic_emp_UUID",
    "sic_emp_UUID",
    "observer_emp_UUID",
] as const;

export function validate_general_fields(
    flight_date: string,
    read: ReadField,
    today: string,
    next_errors: FieldErrors,
) {
    if (!flight_date) {
        next_errors.flight_date = "Enter a flight date.";
    } else if (flight_date > today) {
        next_errors.flight_date = "Flight date cannot be in the future.";
    }
    if (!read("route")) next_errors.route = "Enter a route.";
    const crew = crew_fields.map(read);
    crew_fields.forEach((name, index) => {
        if (crew[index] && crew.indexOf(crew[index]) !== index) {
            next_errors[name] =
                "Choose a different employee for this crew role.";
        }
    });
}

export function validate_event_dates(
    read: ReadField,
    today: string,
    next_errors: FieldErrors,
) {
    const flight_date = read("flight_date");
    const timestamps: Partial<Record<FlightEvent, string | null>> = {};
    for (const name of flight_events) {
        const date = read(`${name}_date`);
        const time = read(`${name}_time`);
        if (date > today) {
            next_errors[`${name}_date`] = "Choose today or an earlier date.";
        } else if (!date && time) {
            next_errors[`${name}_date`] =
                "Choose a date for this flight event.";
        } else if (date && flight_date && date !== flight_date) {
            next_errors[`${name}_date`] =
                `Flight event date must match the flight date (${format_flight_date(flight_date)}).`;
        }
        if (date && !time) {
            next_errors[`${name}_time`] ??=
                "Enter a time for this flight event.";
        }
        const timestamp =
            date && time ? new Date(`${date}T${time}:00.000Z`) : null;
        if (timestamp && !Number.isFinite(timestamp.getTime())) {
            next_errors[`${name}_date`] ??= "Enter a valid date and time.";
        } else if (
            !next_errors[`${name}_date`] &&
            !next_errors[`${name}_time`]
        ) {
            timestamps[name] = timestamp?.toISOString() ?? null;
        }
    }
    const has_event_errors = flight_events.some(
        (name) => next_errors[`${name}_date`] || next_errors[`${name}_time`],
    );
    return { timestamps, has_event_errors };
}

export function validate_event_order(
    timestamps: Partial<Record<FlightEvent, string | null>>,
    next_errors: FieldErrors,
) {
    const { std, sta } = timestamps;
    if (std && sta && sta < std) {
        next_errors.sta_time =
            "Scheduled arrival cannot be before scheduled departure.";
    }
    const event_labels = {
        off_block: "Off-block",
        airborne: "Airborne",
        touchdown: "Touchdown",
        on_block: "On-block",
    } as const;
    type OrderedEvent = keyof typeof event_labels;
    let previous_event: OrderedEvent | null = null;
    let previous_time: string | null = null;
    for (const name of [
        "off_block",
        "airborne",
        "touchdown",
        "on_block",
    ] as const) {
        const time = timestamps[name];
        if (!time) continue;
        if (previous_time && previous_event && time < previous_time) {
            next_errors[`${name}_time`] =
                `${event_labels[name]} time cannot be earlier than ${event_labels[previous_event].toLowerCase()} time.`;
        }
        previous_time = time;
        previous_event = name;
    }
}

export function validate_fuel_fields(
    loogbook_data: Pick<
        LogbookSectorInput,
        "fuel_departure" | "fuel_arrival" | "fuel_used" | "fuel_unit"
    >,
    fuel_drafts: Record<number, LogbookFuelDraft>,
    fuel_rows: number[],
    today: string,
    next_errors: FieldErrors,
) {
    const { fuel_departure, fuel_arrival, fuel_used, fuel_unit } =
        loogbook_data;
    if (
        (fuel_departure !== null ||
            fuel_arrival !== null ||
            fuel_used !== null) &&
        !fuel_unit
    ) {
        next_errors.fuel_unit =
            "Select a fuel unit when fuel quantities are recorded.";
    }
    if (
        fuel_departure != null &&
        fuel_arrival != null &&
        fuel_arrival > fuel_departure
    ) {
        next_errors.fuel_arrival =
            "Fuel at arrival cannot exceed fuel at departure.";
    } else if (
        fuel_departure != null &&
        fuel_arrival != null &&
        fuel_used != null &&
        Math.abs(fuel_departure - fuel_arrival - fuel_used) > 0.01
    ) {
        next_errors.fuel_used =
            fuel_used > fuel_departure - fuel_arrival
                ? "Fuel used must not exceed the difference between fuel at departure and arrival."
                : "Fuel used must not be less than the difference between fuel at departure and arrival.";
    }
    for (const index of fuel_rows) {
        const row = fuel_drafts[index];
        if (!row.issued_to)
            next_errors[`fuel_${index}_issued_to`] = "Select an employee.";
        if (!row.transaction_date || row.transaction_date > today) {
            next_errors[`fuel_${index}_transaction_date`] =
                "Choose today or an earlier date.";
        }
        if (!row.transaction_type.trim()) {
            next_errors[`fuel_${index}_transaction_type`] =
                "Enter a transaction type.";
        }
        const quantity = Number(row.quantity_gal);
        if (!Number.isFinite(quantity) || quantity < 0.01) {
            next_errors[`fuel_${index}_quantity_gal`] ??=
                "Enter a quantity of at least 0.01 gallons.";
        }
    }
}
