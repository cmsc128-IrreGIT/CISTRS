import FormSelect from "../../../shared/components/ui/form_select";
import { usePersistedForm } from "../../../shared/hooks/use_persist_forms";
import { Plus } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import { api } from "../../../shared/api/client";
import DatePicker from "../../../shared/components/forms/date_picker";
import StyledTimePicker from "../../../shared/components/ui/styled_time_picker";
import { date_value, today_local } from "../../../shared/utils/local_date";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import type { DetailEntry } from "../../../shared/components/ui/details_list";
import "./logbook_form.css";
import { INVENTORY_FORM_INPUT } from "../../inventory/constants/inventory_form_constants";
import { button_styles } from "../../../shared/styles/button_styles";
import type { PersonnelEmployeeResponse } from "../../personnel/types/personnel_types";
import type {
    LogbookEntry,
    LogbookEmployee,
    LogbookFormValues,
    LogbookFuelDraft,
    LogbookFuelInput,
    LogbookAircraft,
    LogbookReference,
    LogbookSectorInput,
} from "../types/logbook_types";
import { employee_name } from "../utils/logbook_entries";
import {
    crew_fields,
    validate_event_dates,
    validate_event_order,
    validate_fuel_fields,
    validate_general_fields,
    type FieldErrors,
    type FieldName,
    type FlightEvent,
} from "../utils/logbook_field_validation";

type Props = {
    initial_values?: LogbookEntry;
    aircraft_options: LogbookAircraft[];
    flight_status_options: LogbookReference[];
    flight_type_options: LogbookReference[];
    delay_category_options: LogbookReference[];
    lookup_error?: string;
    on_submit: (values: LogbookSectorInput) => Promise<void>;
    cancel_to?: string;
    discard_ref?: React.Ref<() => void>;
};

function to_input_parts(value: string | null) {
    if (!value) return { date: "", time: "" };
    const utc = new Date(value).toISOString();
    return { date: utc.slice(0, 10), time: utc.slice(11, 16) };
}

function as_number(value: string) {
    return value.trim() ? Number(value) : null;
}

function to_employee(value: PersonnelEmployeeResponse): LogbookEmployee {
    return {
        emp_UUID: value.emp_UUID,
        emp_number: value.emp_number,
        f_name: value.f_name,
        l_name: value.l_name,
    };
}
// CISTRS: responsive logbook wizard layout.
function LogbookReviewList({
    entries,
    columns = 3,
}: {
    entries: DetailEntry[];
    columns?: 2 | 3 | 4;
}) {
    return (
        <dl className={`logbook-review-grid logbook-grid-${columns}`}>
            {entries.map(({ id, label, value }) => (
                <div key={id} className="min-w-0">
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd
                        className={`mt-1 break-words text-sm ${value === "Not recorded" ? "text-slate-500" : "font-medium text-slate-900"}`}
                    >
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function review_date(value: string) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
          });
}

const steps = [
    "General Flight Details",
    "Flight Information",
    "Fuel Details",
    "Review",
];
const time_fields = [
    "std",
    "sta",
    "off_block",
    "airborne",
    "touchdown",
    "on_block",
] as const;

export default function LogbookForm({
    initial_values,
    aircraft_options,
    flight_status_options,
    flight_type_options,
    delay_category_options,
    //lookup_error,
    on_submit,
    discard_ref,
    cancel_to = "/logbook",
}: Props) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const date_tomorrow = date_value(tomorrow);

    const [directory, set_directory] = useState<LogbookEmployee[]>([]);
    const [loading_employees, set_loading_employees] = useState(true);
    const [saving, set_saving] = useState(false);
    const [error, set_error] = useState("");
    const [field_errors, set_field_errors] = useState<FieldErrors>({});
    const [flight_event_dates, set_flight_event_dates] = useState<
        Record<string, string>
    >({});
    // Reset only the time picker whose event date was cleared.
    const [flight_event_time_resets, set_flight_event_time_resets] = useState<
        Partial<Record<FlightEvent, number>>
    >({});
    const save_pending = useRef(false);
    const step_heading = useRef<HTMLHeadingElement>(null);
    const step_body = useRef<HTMLDivElement>(null);
    const flight_date_ref = useRef<HTMLButtonElement>(null);
    const [
        { step, values, fuel_drafts, review_payload },
        set_draft,
        { clear },
    ] = usePersistedForm(`logbook:${initial_values?.sector_UUID ?? "new"}`, {
        step: 0,
        review_payload: null as LogbookSectorInput | null,
        fuel_drafts: {} as Record<number, LogbookFuelDraft>,
        values: {
            aircraft_UUID: "",
            flight_status_UUID: "",
            flight_type_UUID: "",
            pic_emp_UUID: "",
            flight_date: "",
            route: "",
            sic_emp_UUID: "",
            observer_emp_UUID: "",
            delay_category_UUID: "",
            std: "",
            sta: "",
            off_block: "",
            airborne: "",
            touchdown: "",
            on_block: "",
            flight_time: "",
            day_night: "",
            pax_count: "0",
            fuel_departure: "",
            fuel_arrival: "",
            fuel_used: "",
            fuel_unit: "",
            delay_cause: "",
            qa_check_status: "",
            fuel_transactions: [],
            ...(initial_values
                ? {
                      aircraft_UUID: initial_values.aircraft.aircraft_UUID,
                      flight_status_UUID:
                          initial_values.flight_status.flight_status_UUID,
                      flight_type_UUID:
                          initial_values.flight_type.flight_type_UUID,
                      pic_emp_UUID: initial_values.pic.emp_UUID,
                      flight_date: initial_values.flight_date,
                      route: initial_values.route,
                      sic_emp_UUID: initial_values.sic?.emp_UUID ?? "",
                      observer_emp_UUID:
                          initial_values.observer?.emp_UUID ?? "",
                      delay_category_UUID:
                          initial_values.delay_category?.delay_category_UUID ??
                          "",
                      std: initial_values.std ?? "",
                      sta: initial_values.sta ?? "",
                      off_block: initial_values.off_block ?? "",
                      airborne: initial_values.airborne ?? "",
                      touchdown: initial_values.touchdown ?? "",
                      on_block: initial_values.on_block ?? "",
                      flight_time:
                          initial_values.flight_time === null
                              ? ""
                              : String(initial_values.flight_time),
                      day_night: initial_values.day_night ?? "",
                      pax_count: String(initial_values.pax_count),
                      fuel_departure:
                          initial_values.fuel_departure === null
                              ? ""
                              : String(initial_values.fuel_departure),
                      fuel_arrival:
                          initial_values.fuel_arrival === null
                              ? ""
                              : String(initial_values.fuel_arrival),
                      fuel_used:
                          initial_values.fuel_used === null
                              ? ""
                              : String(initial_values.fuel_used),
                      fuel_unit: initial_values.fuel_unit ?? "",
                      delay_cause: initial_values.delay_cause ?? "",
                      qa_check_status: initial_values.qa_check_status ?? "",
                  }
                : {}),
        } satisfies LogbookFormValues,
    });
    useImperativeHandle(discard_ref, () => clear);
    const fuel_rows = Object.keys(fuel_drafts).map(Number);

    function set_step(step: number) {
        set_field_errors({});
        set_draft((current) => ({ ...current, step }));
    }

    useEffect(() => {
        let active = true;
        api<PersonnelEmployeeResponse[]>("/personnel/staff-lookup")
            .then((rows) => {
                if (active) set_directory(rows.map(to_employee));
            })
            .catch((cause: unknown) => {
                if (active)
                    set_error(
                        cause instanceof Error
                            ? cause.message
                            : "Could not load active crew members.",
                    );
            })
            .finally(() => {
                if (active) set_loading_employees(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const current_crew = initial_values
        ? [
              initial_values.pic,
              initial_values.sic,
              initial_values.observer,
          ].filter((row): row is LogbookEmployee => Boolean(row))
        : [];
    const employees = [
        ...directory,
        ...current_crew.filter(
            (row) =>
                !directory.some(
                    (candidate) => candidate.emp_UUID === row.emp_UUID,
                ),
        ),
    ];
    useEffect(() => {
        if (step_body.current) step_body.current.scrollTop = 0;
        const dialog = step_heading.current?.closest("dialog");
        if (dialog) dialog.scrollTop = 0;
        step_heading.current?.focus({ preventScroll: true });
    }, [step]);

    function clear_field_error(name: FieldName) {
        set_field_errors((current) => {
            if (!current[name]) return current;
            const next = { ...current };
            delete next[name];
            return next;
        });
    }

    function set_value(key: keyof LogbookFormValues, value: string) {
        clear_field_error(key);
        const calculate_fuel =
            key === "fuel_departure" || key === "fuel_arrival";
        if (calculate_fuel) clear_field_error("fuel_used");

        set_draft((current) => {
            const next_values = { ...current.values, [key]: value };
            if (calculate_fuel) {
                const departure = as_number(next_values.fuel_departure);
                const arrival = as_number(next_values.fuel_arrival);
                next_values.fuel_used =
                    departure !== null &&
                    arrival !== null &&
                    Number.isFinite(departure) &&
                    Number.isFinite(arrival) &&
                    arrival >= 0 &&
                    departure >= arrival
                        ? String(Number((departure - arrival).toFixed(2)))
                        : "";
            }
            return { ...current, values: next_values, review_payload: null };
        });
    }

    function add_fuel_entry() {
        const next = fuel_rows.length ? Math.max(...fuel_rows) + 1 : 0;
        set_draft((current) => ({
            ...current,
            fuel_drafts: {
                ...current.fuel_drafts,
                [next]: {
                    issued_to: "",
                    transaction_date: values.flight_date,
                    transaction_type: "",
                    quantity_gal: "",
                    remarks: "",
                },
            },
        }));
    }

    function change_fuel(
        index: number,
        key: keyof LogbookFuelDraft,
        value: string,
    ) {
        clear_field_error(`fuel_${index}_${key}`);
        set_draft((current) => ({
            ...current,
            fuel_drafts: {
                ...current.fuel_drafts,
                [index]: { ...current.fuel_drafts[index], [key]: value },
            },
        }));
    }

    function handle_submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (save_pending.current) return;
        if (step === 3) {
            void confirm_save();
            return;
        }
        set_error("");
        const next_errors: FieldErrors = {};
        const today = today_local();
        const active_fields = event.currentTarget.querySelectorAll<
            HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >(
            `[data-logbook-step="${step}"] input, [data-logbook-step="${step}"] select, [data-logbook-step="${step}"] textarea`,
        );
        const invalid_fields = Array.from(active_fields).filter(
            (field) => field.name && !field.validity.valid,
        );
        for (const field of invalid_fields) {
            next_errors[field.name as FieldName] = field.validationMessage;
        }
        const form_data = new FormData(event.currentTarget);
        const read = (name: FieldName) =>
            String(form_data.get(name) ?? "").trim();
        if (step === 0) {
            validate_general_fields(
                values.flight_date,
                read,
                today,
                next_errors,
            );
            if (Object.keys(next_errors).length) {
                set_field_errors(next_errors);
                if (invalid_fields.length) invalid_fields[0].focus();
                else if (next_errors.flight_date)
                    flight_date_ref.current?.focus();
                return;
            }
            set_step(1);
            return;
        }

        const { timestamps, has_event_errors } = validate_event_dates(
            read,
            today,
            next_errors,
            date_tomorrow,
        );
        if (step === 1) {
            validate_event_order(timestamps, next_errors);
            if (Object.keys(next_errors).length) {
                set_field_errors(next_errors);
                invalid_fields[0]?.focus();
                return;
            }
            set_step(2);
            return;
        }
        if (has_event_errors) {
            set_step(1);
            set_field_errors(next_errors);
            return;
        }

        const loogbook_data: LogbookSectorInput = {
            aircraft_UUID: read("aircraft_UUID"),
            flight_status_UUID: read("flight_status_UUID"),
            flight_type_UUID: read("flight_type_UUID"),
            pic_emp_UUID: read("pic_emp_UUID"),
            flight_date: read("flight_date"),
            route: read("route"),
            sic_emp_UUID: read("sic_emp_UUID") || null,
            observer_emp_UUID: read("observer_emp_UUID") || null,
            delay_category_UUID: read("delay_category_UUID") || null,
            std: timestamps.std ?? null,
            sta: timestamps.sta ?? null,
            off_block: timestamps.off_block ?? null,
            airborne: timestamps.airborne ?? null,
            touchdown: timestamps.touchdown ?? null,
            on_block: timestamps.on_block ?? null,
            flight_time: as_number(read("flight_time")),
            day_night: (read("day_night") || null) as "Day" | "Night" | null,
            pax_count: Number(read("pax_count") || 0),
            fuel_departure: as_number(read("fuel_departure")),
            fuel_arrival: as_number(read("fuel_arrival")),
            fuel_used: as_number(read("fuel_used")),
            fuel_unit: read("fuel_unit") || null,
            delay_cause: read("delay_cause") || null,
            qa_check_status: read("qa_check_status") || null,
        };

        validate_fuel_fields(
            loogbook_data,
            fuel_drafts,
            fuel_rows,
            today,
            next_errors,
        );
        if (Object.keys(next_errors).length) {
            set_field_errors(next_errors);
            invalid_fields[0]?.focus();
            return;
        }
        if (!initial_values && fuel_rows.length) {
            loogbook_data.fuel_transactions = fuel_rows.map((index) => {
                const row = fuel_drafts[index];
                return {
                    issued_to: row.issued_to,
                    transaction_date: row.transaction_date,
                    transaction_type: row.transaction_type.trim(),
                    quantity_gal: Number(row.quantity_gal),
                    remarks: row.remarks.trim() || null,
                } satisfies LogbookFuelInput;
            });
        }

        if (!flight_status_options.length || !flight_type_options.length) {
            set_error("Flight status and type options are not available.");
            return;
        }
        set_draft((current) => ({
            ...current,
            step: 3,
            review_payload: loogbook_data,
        }));
    }

    async function confirm_save() {
        if (!review_payload || save_pending.current) return;
        save_pending.current = true;
        set_error("");
        set_saving(true);
        try {
            await on_submit(review_payload);
            clear();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not save the logbook entry.",
            );
        } finally {
            save_pending.current = false;
            set_saving(false);
        }
    }

    const employee_control = (
        name: (typeof crew_fields)[number],
        label: string,
        required = false,
    ) => (
        <FormField label={label} required={required} error={field_errors[name]}>
            {(props) => (
                <FormSelect
                    {...props}
                    name={name}
                    required={required}
                    disabled={loading_employees || saving}
                    value={values[name] as string}
                    onChange={(event) =>
                        set_value(name, event.currentTarget.value)
                    }
                    className={INVENTORY_FORM_INPUT}
                >
                    <option value="">
                        {loading_employees
                            ? "Loading active employees…"
                            : "Select an employee"}
                    </option>
                    {employees
                        .filter(
                            (row) =>
                                row.emp_UUID === values[name] ||
                                !crew_fields.some(
                                    (role) =>
                                        role !== name &&
                                        values[role] === row.emp_UUID,
                                ),
                        )
                        .map((row) => (
                            <option key={row.emp_UUID} value={row.emp_UUID}>
                                {employee_name(row)} ({row.emp_number})
                            </option>
                        ))}
                </FormSelect>
            )}
        </FormField>
    );

    const select_control = (
        name: keyof LogbookFormValues,
        label: string,
        options: LogbookReference[],
        required = false,
    ) => (
        <FormField label={label} required={required} error={field_errors[name]}>
            {(props) => (
                <div className="relative">
                    <FormSelect
                        {...props}
                        name={name}
                        required={required}
                        value={values[name] as string}
                        onChange={(event) =>
                            set_value(name, event.currentTarget.value)
                        }
                        className={`${INVENTORY_FORM_INPUT} appearance-none pr-10`}
                    >
                        <option value="">Select {label.toLowerCase()}</option>
                        {options.map((option) => (
                            <option key={option.id} value={option.id}>
                                {option.name}
                            </option>
                        ))}
                    </FormSelect>
                </div>
            )}
        </FormField>
    );

    const text_control = (
        name: keyof LogbookFormValues,
        label: string,
        type = "text",
        required = false,
        wide = false,
        multiline = false,
    ) => {
        const error = field_errors[name];
        const actual_fuel_start =
            name === "fuel_used"
                ? (error?.indexOf("Actual fuel used") ?? -1)
                : -1;
        return (
            <div className={wide ? "sm:col-span-2" : undefined} key={name}>
                <FormField
                    label={label}
                    required={required}
                    error={
                        error && actual_fuel_start >= 0 ? (
                            <>
                                {error.slice(0, actual_fuel_start)}
                                <span className="font-medium">
                                    {error.slice(actual_fuel_start)}
                                </span>
                            </>
                        ) : (
                            error
                        )
                    }
                    help={
                        name === "fuel_used"
                            ? "Calculated automatically based on the fuel you enter for departure and arrival."
                            : name === "qa_check_status"
                              ? "Indicate the current quality assurance review status of the flight record."
                              : undefined
                    }
                >
                    {(props) =>
                        name === "fuel_used" ? (
                            <>
                                <output
                                    {...props}
                                    className="flex min-h-10 items-center rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-800"
                                >
                                    {values.fuel_used || "—"}
                                </output>
                                <input
                                    type="hidden"
                                    name={name}
                                    value={values.fuel_used}
                                />
                            </>
                        ) : multiline ? (
                            <textarea
                                {...props}
                                name={name}
                                required={required}
                                placeholder={
                                    name === "delay_cause"
                                        ? "e.g. Weather conditions at destination"
                                        : undefined
                                }
                                rows={1}
                                maxLength={type === "text" ? 500 : undefined}
                                value={values[name] as string}
                                onChange={(event) =>
                                    set_value(name, event.currentTarget.value)
                                }
                                className={`${INVENTORY_FORM_INPUT} resize-y`}
                            />
                        ) : (
                            <input
                                {...props}
                                name={name}
                                type={type}
                                placeholder={
                                    (
                                        {
                                            Route: "e.g. BCD – MNL",
                                            "Flight time (hours)": "e.g. 1.50",
                                            "Passenger count": "e.g. 4",
                                            "Fuel at departure": "e.g. 60.00",
                                            "Fuel at arrival": "e.g. 35.00",
                                            "QA check status":
                                                "e.g. Pending review",
                                        } as Record<string, string>
                                    )[label]
                                }
                                required={required}
                                min={type === "number" ? 0 : undefined}
                                step={
                                    type === "number"
                                        ? name === "pax_count"
                                            ? "1"
                                            : "0.01"
                                        : undefined
                                }
                                max={
                                    name === "flight_date"
                                        ? today_local()
                                        : name === "pax_count"
                                          ? 999
                                          : name === "flight_time"
                                            ? 9999.99
                                            : undefined
                                }
                                value={values[name] as string}
                                onChange={(event) =>
                                    set_value(name, event.currentTarget.value)
                                }
                                className={INVENTORY_FORM_INPUT}
                            />
                        )
                    }
                </FormField>
            </div>
        );
    };

    const flight_datetime_control = (name: FlightEvent, label: string) => {
        const parts = to_input_parts(values[name] || null);
        return (
            <div key={name} className="logbook-timing-row">
                <span className="logbook-timing-name">{label}</span>
                <div className="logbook-timing-control">
                    <FormField
                        label={`${label} date`}
                        error={field_errors[`${name}_date`]}
                    >
                        {(props) => (
                            <DatePicker
                                {...props}
                                label={`${label} date`}
                                name={`${name}_date`}
                                value={flight_event_dates[name] ?? parts.date}
                                max_date={date_tomorrow}
                                on_change={(date) => {
                                    clear_field_error(`${name}_date`);
                                    if (!date) {
                                        clear_field_error(`${name}_time`);
                                        // Remove the saved event from the draft as well as the displayed time.
                                        set_value(name, "");
                                        set_flight_event_time_resets(
                                            (current) => ({
                                                ...current,
                                                [name]:
                                                    (current[name] ?? 0) + 1,
                                            }),
                                        );
                                    }
                                    set_flight_event_dates((current) => ({
                                        ...current,
                                        [name]: date,
                                    }));
                                }}
                                className={`${INVENTORY_FORM_INPUT} min-w-0`}
                                clearable
                            />
                        )}
                    </FormField>
                </div>
                <div className="logbook-timing-control">
                    <FormField
                        label={`${label} time`}
                        error={field_errors[`${name}_time`]}
                    >
                        {(props) => (
                            <StyledTimePicker
                                key={flight_event_time_resets[name] ?? 0}
                                {...props}
                                label={`${label} time`}
                                name={`${name}_time`}
                                defaultValue={parts.time}
                                className={`${INVENTORY_FORM_INPUT} min-w-0`}
                                on_change={() =>
                                    clear_field_error(`${name}_time`)
                                }
                            />
                        )}
                    </FormField>
                </div>
            </div>
        );
    };

    const has_lookup_options =
        flight_status_options.length > 0 && flight_type_options.length > 0;
    const crew_name = (id?: string | null) => {
        const employee = employees.find((row) => row.emp_UUID === id);
        return employee ? employee_name(employee) : "Not recorded";
    };
    const reviewed_fuel =
        initial_values?.fuel_transactions ??
        review_payload?.fuel_transactions ??
        [];

    return (
        <form
            className="logbook-wizard"
            noValidate
            onSubmit={handle_submit}
            onChange={(event) => {
                const field = event.target;
                if (
                    field instanceof HTMLInputElement &&
                    field.type === "time"
                ) {
                    clear_field_error(field.name as FieldName);
                }
            }}
        >
            <div className="logbook-wizard-progress px-4 sm:px-5">
                <ol
                    aria-label="Logbook entry steps"
                    className="grid grid-cols-4 gap-2 py-3"
                >
                    {steps.map((label, index) => {
                        const Indicator = index < step ? "button" : "div";
                        return (
                            <li
                                key={label}
                                aria-current={
                                    step === index ? "step" : undefined
                                }
                            >
                                <Indicator
                                    className={
                                        "flex h-full w-full flex-col items-center gap-1.5 rounded-md text-center " +
                                        (index < step
                                            ? "cursor-pointer hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:cursor-default"
                                            : "")
                                    }
                                    {...(index < step
                                        ? {
                                              type: "button" as const,
                                              disabled: saving,
                                              onClick: () => {
                                                  set_step(index);
                                                  set_error("");
                                              },
                                          }
                                        : {})}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`grid size-8 place-items-center rounded-full border text-sm font-semibold ${step === index ? "border-[#0b2238] bg-[#0b2238] text-white" : index < step ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-500"}`}
                                    >
                                        {index + 1}
                                    </span>
                                    <span
                                        className={`text-xs font-medium ${step === index ? "text-[#0b2238]" : "text-slate-500"}`}
                                    >
                                        {label}
                                    </span>
                                </Indicator>
                            </li>
                        );
                    })}
                </ol>
            </div>
            <div
                ref={step_body}
                className="logbook-wizard-body px-4 py-3 sm:px-5"
            >
                <h3 ref={step_heading} tabIndex={-1} className="sr-only">
                    Step {step + 1} of 4: {steps[step]}
                </h3>
                {error && (
                    <p
                        role="alert"
                        className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
                    >
                        {error}
                    </p>
                )}
                {/* {lookup_error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">Could not load flight lookup options: {lookup_error}</p>}
                {!lookup_error && !has_lookup_options && <p role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">No flight status or type options were returned by the lookup service.</p>}
                {!aircraft_options.length && <p role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">No aircraft are available. Your account may not have access to the aircraft list.</p>} */}
                <fieldset
                    data-logbook-step="0"
                    disabled={saving}
                    hidden={step !== 0}
                    className={`${step === 0 ? "grid" : "hidden"} logbook-step`}
                >
                    <legend className="sr-only">General Flight Details</legend>
                    <section
                        className="logbook-group"
                        aria-label="Flight details"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="logbook-group-title">
                                Flight details
                            </h4>
                            <p className="text-xs text-slate-600">
                                <span className="text-red-700">*</span> Required
                                fields
                            </p>
                        </div>
                        <div className="logbook-field-grid logbook-grid-3">
                            <FormField
                                label="Aircraft"
                                required
                                error={field_errors.aircraft_UUID}
                            >
                                {(props) => (
                                    <FormSelect
                                        {...props}
                                        name="aircraft_UUID"
                                        required
                                        value={values.aircraft_UUID}
                                        onChange={(event) =>
                                            set_value(
                                                "aircraft_UUID",
                                                event.currentTarget.value,
                                            )
                                        }
                                        className={INVENTORY_FORM_INPUT}
                                    >
                                        <option value="">
                                            Select aircraft
                                        </option>
                                        {aircraft_options.map((row) => (
                                            <option
                                                key={row.aircraft_UUID}
                                                value={row.aircraft_UUID}
                                            >
                                                {row.registration}
                                            </option>
                                        ))}
                                    </FormSelect>
                                )}
                            </FormField>
                            <FormField
                                label="Flight date"
                                required
                                error={field_errors.flight_date}
                            >
                                {(props) => (
                                    <DatePicker
                                        {...props}
                                        name="flight_date"
                                        label="Flight date"
                                        className={INVENTORY_FORM_INPUT}
                                        value={values.flight_date}
                                        max_date={today_local()}
                                        on_change={(value) =>
                                            set_value("flight_date", value)
                                        }
                                        trigger_ref={flight_date_ref}
                                    />
                                )}
                            </FormField>
                            {text_control("route", "Route", "text", true)}
                        </div>
                        <div className="logbook-field-grid logbook-grid-3">
                            {select_control(
                                "flight_type_UUID",
                                "Flight type",
                                flight_type_options,
                                true,
                            )}
                            {select_control(
                                "flight_status_UUID",
                                "Flight status",
                                flight_status_options,
                                true,
                            )}
                        </div>
                    </section>
                    <section
                        className="logbook-group logbook-group-divider"
                        aria-label="Flight crew"
                    >
                        <h4 className="logbook-group-title">Flight crew</h4>
                        <div className="logbook-field-grid logbook-grid-3">
                            {employee_control(
                                "pic_emp_UUID",
                                "Pilot in command",
                                true,
                            )}
                            {employee_control(
                                "sic_emp_UUID",
                                "Second in command",
                            )}
                            {employee_control("observer_emp_UUID", "Observer")}
                        </div>
                    </section>
                </fieldset>

                <fieldset
                    data-logbook-step="1"
                    disabled={saving}
                    hidden={step !== 1}
                    className={`${step === 1 ? "grid" : "hidden"} logbook-step`}
                >
                    <legend className="sr-only">Flight Information</legend>
                    <section
                        className="logbook-group"
                        aria-label="Flight summary"
                    >
                        <h4 className="logbook-group-title">Flight summary</h4>
                        <div className="logbook-soft-panel">
                            <div className="logbook-field-grid logbook-grid-3">
                                <FormField label="Day or night">
                                    {(props) => (
                                        <FormSelect
                                            {...props}
                                            name="day_night"
                                            value={values.day_night}
                                            onChange={(event) =>
                                                set_value(
                                                    "day_night",
                                                    event.currentTarget.value,
                                                )
                                            }
                                            className={INVENTORY_FORM_INPUT}
                                        >
                                            <option value="">
                                                Not recorded
                                            </option>
                                            <option value="Day">Day</option>
                                            <option value="Night">Night</option>
                                        </FormSelect>
                                    )}
                                </FormField>
                                {text_control(
                                    "flight_time",
                                    "Flight time (hours)",
                                    "number",
                                )}
                                {text_control(
                                    "pax_count",
                                    "Passenger count",
                                    "number",
                                )}
                            </div>
                        </div>
                    </section>
                    <section
                        className="logbook-group logbook-group-divider"
                        aria-label="Scheduled timings"
                    >
                        <h4 className="logbook-group-title">
                            Scheduled timings
                        </h4>
                        <div className="logbook-soft-panel">
                            <div
                                className="logbook-timing-columns"
                                aria-hidden="true"
                            >
                                <span>Event</span>
                                <span>Date</span>
                                <span>Time</span>
                            </div>
                            {flight_datetime_control(
                                "std",
                                "Scheduled departure",
                            )}
                            {flight_datetime_control(
                                "sta",
                                "Scheduled arrival",
                            )}
                        </div>
                    </section>
                    <section
                        className="logbook-group logbook-group-divider"
                        aria-label="Actual timings"
                    >
                        <h4 className="logbook-group-title">Actual timings</h4>
                        <div className="logbook-soft-panel">
                            <div
                                className="logbook-timing-columns"
                                aria-hidden="true"
                            >
                                <span>Event</span>
                                <span>Date</span>
                                <span>Time</span>
                            </div>
                            {flight_datetime_control("off_block", "Off-block")}
                            {flight_datetime_control("airborne", "Airborne")}
                            {flight_datetime_control("touchdown", "Touchdown")}
                            {flight_datetime_control("on_block", "On-block")}
                        </div>
                    </section>
                    <section
                        className="logbook-group logbook-group-divider"
                        aria-label="Delay and quality assurance"
                    >
                        <h4 className="logbook-group-title">
                            Delay and quality assurance
                        </h4>
                        <div className="logbook-soft-panel">
                            <div className="logbook-field-grid logbook-grid-2">
                                {select_control(
                                    "delay_category_UUID",
                                    "Delay category",
                                    delay_category_options,
                                )}
                                {text_control(
                                    "qa_check_status",
                                    "QA check status",
                                )}
                            </div>
                            {text_control(
                                "delay_cause",
                                "Delay cause",
                                "text",
                                false,
                                false,
                                true,
                            )}
                        </div>
                    </section>
                </fieldset>
                <fieldset
                    data-logbook-step="2"
                    disabled={saving}
                    hidden={step !== 2}
                    className={`${step === 2 ? "grid" : "hidden"} logbook-step`}
                >
                    <legend className="sr-only">Fuel</legend>
                    <section
                        className="logbook-group"
                        aria-label="Fuel measurements"
                    >
                        <h4 className="logbook-group-title">
                            Fuel measurements
                        </h4>
                        <div className="logbook-soft-panel">
                            <div className="logbook-field-grid logbook-grid-4">
                                {text_control(
                                    "fuel_departure",
                                    "Fuel at departure",
                                    "number",
                                )}
                                {text_control(
                                    "fuel_arrival",
                                    "Fuel at arrival",
                                    "number",
                                )}
                                {text_control(
                                    "fuel_used",
                                    "Fuel used",
                                    "number",
                                )}
                                {select_control("fuel_unit", "Fuel unit", [
                                    { id: "gal", name: "Gallons (Gal)" },
                                    ...(values.fuel_unit &&
                                    values.fuel_unit !== "gal"
                                        ? [
                                              {
                                                  id: values.fuel_unit,
                                                  name: values.fuel_unit,
                                              },
                                          ]
                                        : []),
                                ])}
                            </div>
                        </div>
                    </section>
                    <div className="min-w-0">
                        {!initial_values && (
                            <section
                                aria-labelledby="fuel_transactions_heading"
                                className="logbook-group logbook-group-divider"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <h3
                                        id="fuel_transactions_heading"
                                        className="text-sm font-semibold text-slate-900"
                                    >
                                        Fuel Transactions
                                    </h3>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        onClick={add_fuel_entry}
                                    >
                                        <Plus size={15} aria-hidden="true" />{" "}
                                        Add Fuel Entry
                                    </Button>
                                </div>
                                {fuel_rows.length === 0 && (
                                    <p className="text-sm text-slate-500">
                                        No fuel transactions added.
                                    </p>
                                )}
                                {fuel_rows.map((index) => {
                                    const row = fuel_drafts[index];
                                    return (
                                        <fieldset
                                            key={index}
                                            className="logbook-field-grid logbook-grid-2 min-w-0 rounded-md border border-slate-200 p-3 logbook-fuel-entry-surface"
                                        >
                                            <legend className="px-1.5 text-xs font-medium text-slate-600">
                                                Fuel entry {index + 1}
                                            </legend>
                                            <FormField
                                                label="Issued to"
                                                required
                                                error={
                                                    field_errors[
                                                        `fuel_${index}_issued_to`
                                                    ]
                                                }
                                            >
                                                {(props) => (
                                                    <FormSelect
                                                        {...props}
                                                        name={`fuel_${index}_issued_to`}
                                                        required
                                                        disabled={
                                                            loading_employees ||
                                                            saving
                                                        }
                                                        value={
                                                            row?.issued_to ?? ""
                                                        }
                                                        onChange={(event) =>
                                                            change_fuel(
                                                                index,
                                                                "issued_to",
                                                                event
                                                                    .currentTarget
                                                                    .value,
                                                            )
                                                        }
                                                        className={
                                                            INVENTORY_FORM_INPUT
                                                        }
                                                    >
                                                        <option value="">
                                                            {loading_employees
                                                                ? "Loading employees..."
                                                                : "Select an employee"}
                                                        </option>
                                                        {employees.map(
                                                            (employee) => (
                                                                <option
                                                                    key={
                                                                        employee.emp_UUID
                                                                    }
                                                                    value={
                                                                        employee.emp_UUID
                                                                    }
                                                                >
                                                                    {employee_name(
                                                                        employee,
                                                                    )}{" "}
                                                                    (
                                                                    {
                                                                        employee.emp_number
                                                                    }
                                                                    )
                                                                </option>
                                                            ),
                                                        )}
                                                    </FormSelect>
                                                )}
                                            </FormField>
                                            <FormField
                                                label="Transaction date"
                                                required
                                                error={
                                                    field_errors[
                                                        `fuel_${index}_transaction_date`
                                                    ]
                                                }
                                            >
                                                {(props) => (
                                                    <DatePicker
                                                        {...props}
                                                        name={`fuel_${index}_transaction_date`}
                                                        label="Transaction date"
                                                        max_date={today_local()}
                                                        disabled={saving}
                                                        value={
                                                            row?.transaction_date ??
                                                            ""
                                                        }
                                                        on_change={(date) =>
                                                            change_fuel(
                                                                index,
                                                                "transaction_date",
                                                                date,
                                                            )
                                                        }
                                                        className={
                                                            INVENTORY_FORM_INPUT
                                                        }
                                                    />
                                                )}
                                            </FormField>
                                            <FormField
                                                label="Transaction type"
                                                required
                                                error={
                                                    field_errors[
                                                        `fuel_${index}_transaction_type`
                                                    ]
                                                }
                                            >
                                                {(props) => (
                                                    <input
                                                        {...props}
                                                        placeholder={
                                                            "e.g. Uptake"
                                                        }
                                                        name={`fuel_${index}_transaction_type`}
                                                        required
                                                        maxLength={50}
                                                        disabled={saving}
                                                        value={
                                                            row?.transaction_type ??
                                                            ""
                                                        }
                                                        onChange={(event) =>
                                                            change_fuel(
                                                                index,
                                                                "transaction_type",
                                                                event
                                                                    .currentTarget
                                                                    .value,
                                                            )
                                                        }
                                                        className={
                                                            INVENTORY_FORM_INPUT
                                                        }
                                                    />
                                                )}
                                            </FormField>
                                            <FormField
                                                label="Quantity (gal)"
                                                required
                                                error={
                                                    field_errors[
                                                        `fuel_${index}_quantity_gal`
                                                    ]
                                                }
                                            >
                                                {(props) => (
                                                    <input
                                                        {...props}
                                                        placeholder={
                                                            "e.g. 25.50"
                                                        }
                                                        name={`fuel_${index}_quantity_gal`}
                                                        type="number"
                                                        min="0.01"
                                                        step="0.01"
                                                        required
                                                        disabled={saving}
                                                        value={
                                                            row?.quantity_gal ??
                                                            ""
                                                        }
                                                        onChange={(event) =>
                                                            change_fuel(
                                                                index,
                                                                "quantity_gal",
                                                                event
                                                                    .currentTarget
                                                                    .value,
                                                            )
                                                        }
                                                        className={
                                                            INVENTORY_FORM_INPUT
                                                        }
                                                    />
                                                )}
                                            </FormField>
                                            <div className="logbook-span-full">
                                                <FormField label="Remarks">
                                                    {(props) => (
                                                        <textarea
                                                            {...props}
                                                            placeholder={
                                                                "e.g. Verified against the work order"
                                                            }
                                                            rows={2}
                                                            maxLength={500}
                                                            disabled={saving}
                                                            value={
                                                                row?.remarks ??
                                                                ""
                                                            }
                                                            onChange={(event) =>
                                                                change_fuel(
                                                                    index,
                                                                    "remarks",
                                                                    event
                                                                        .currentTarget
                                                                        .value,
                                                                )
                                                            }
                                                            className={`${INVENTORY_FORM_INPUT} resize-y`}
                                                        />
                                                    )}
                                                </FormField>
                                            </div>
                                            <div className="logbook-span-full flex justify-end">
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    disabled={saving}
                                                    onClick={() => {
                                                        set_draft((current) => {
                                                            const fuel_drafts =
                                                                {
                                                                    ...current.fuel_drafts,
                                                                };
                                                            delete fuel_drafts[
                                                                index
                                                            ];
                                                            return {
                                                                ...current,
                                                                fuel_drafts,
                                                            };
                                                        });
                                                    }}
                                                >
                                                    Cancel Fuel Entry
                                                </Button>
                                            </div>
                                        </fieldset>
                                    );
                                })}
                            </section>
                        )}
                        {initial_values && (
                            <p className="text-sm text-slate-600">
                                This entry has{" "}
                                {initial_values.fuel_transactions.length} saved
                                fuel transactions. Manage these from the logbook
                                entry details.
                            </p>
                        )}
                    </div>
                </fieldset>
                {step === 3 && review_payload && (
                    <div className="logbook-review">
                        <section
                            aria-label="Review general flight details"
                            className="logbook-group"
                        >
                            <h4 className="logbook-group-title">
                                General Flight Details
                            </h4>
                            <LogbookReviewList
                                entries={[
                                    {
                                        id: "aircraft",
                                        label: "Aircraft",
                                        value:
                                            aircraft_options.find(
                                                (row) =>
                                                    row.aircraft_UUID ===
                                                    review_payload.aircraft_UUID,
                                            )?.registration || "Not recorded",
                                    },
                                    {
                                        id: "date",
                                        label: "Flight date",
                                        value: review_date(
                                            review_payload.flight_date,
                                        ),
                                    },
                                    {
                                        id: "route",
                                        label: "Route",
                                        value: review_payload.route,
                                    },
                                    {
                                        id: "status",
                                        label: "Flight status",
                                        value:
                                            flight_status_options.find(
                                                (row) =>
                                                    row.id ===
                                                    review_payload.flight_status_UUID,
                                            )?.name || "Not recorded",
                                    },
                                    {
                                        id: "type",
                                        label: "Flight type",
                                        value:
                                            flight_type_options.find(
                                                (row) =>
                                                    row.id ===
                                                    review_payload.flight_type_UUID,
                                            )?.name || "Not recorded",
                                    },
                                ]}
                            />
                            <h5 className="logbook-group-title">Flight crew</h5>
                            <LogbookReviewList
                                entries={[
                                    {
                                        id: "pic",
                                        label: "Pilot in command",
                                        value: crew_name(
                                            review_payload.pic_emp_UUID,
                                        ),
                                    },
                                    {
                                        id: "sic",
                                        label: "Second in command",
                                        value: crew_name(
                                            review_payload.sic_emp_UUID,
                                        ),
                                    },
                                    {
                                        id: "observer",
                                        label: "Observer",
                                        value: crew_name(
                                            review_payload.observer_emp_UUID,
                                        ),
                                    },
                                ]}
                            />
                        </section>
                        <section
                            aria-label="Review flight information"
                            className="logbook-group logbook-group-divider"
                        >
                            <h4 className="logbook-group-title">
                                Flight Information
                            </h4>
                            <LogbookReviewList
                                entries={[
                                    {
                                        id: "day",
                                        label: "Day or night",
                                        value:
                                            review_payload.day_night ||
                                            "Not recorded",
                                    },
                                    {
                                        id: "time",
                                        label: "Flight time (hours)",
                                        value:
                                            review_payload.flight_time ??
                                            "Not recorded",
                                    },
                                    {
                                        id: "pax",
                                        label: "Passenger count",
                                        value: review_payload.pax_count ?? 0,
                                    },
                                ]}
                            />
                            <h5 className="logbook-group-title">
                                Flight timings
                            </h5>
                            <LogbookReviewList
                                entries={[
                                    ...time_fields.map((key) => ({
                                        id: key,
                                        label: {
                                            std: "Scheduled departure",
                                            sta: "Scheduled arrival",
                                            off_block: "Off-block",
                                            airborne: "Airborne",
                                            touchdown: "Touchdown",
                                            on_block: "On-block",
                                        }[key],
                                        value: review_payload[key]
                                            ? new Date(
                                                  review_payload[key],
                                              ).toLocaleString("en-GB", {
                                                  timeZone: "UTC",
                                                  day: "numeric",
                                                  month: "short",
                                                  year: "numeric",
                                                  hour: "2-digit",
                                                  minute: "2-digit",
                                                  hour12: false,
                                              })
                                            : "Not recorded",
                                    })),
                                ]}
                            />
                            <h5 className="logbook-group-title">
                                Delay and quality assurance
                            </h5>
                            <LogbookReviewList
                                columns={2}
                                entries={[
                                    {
                                        id: "delay",
                                        label: "Delay category",
                                        value:
                                            delay_category_options.find(
                                                (row) =>
                                                    row.id ===
                                                    review_payload.delay_category_UUID,
                                            )?.name || "Not recorded",
                                    },
                                    {
                                        id: "cause",
                                        label: "Delay cause",
                                        value:
                                            review_payload.delay_cause ||
                                            "Not recorded",
                                    },
                                    {
                                        id: "qa",
                                        label: "QA check status",
                                        value:
                                            review_payload.qa_check_status ||
                                            "Not recorded",
                                    },
                                ]}
                            />
                        </section>
                        <section
                            aria-label="Review fuel"
                            className="logbook-group logbook-group-divider"
                        >
                            <h4 className="logbook-group-title">
                                Fuel Details
                            </h4>
                            <LogbookReviewList
                                columns={4}
                                entries={[
                                    {
                                        id: "departure",
                                        label: "Fuel at departure",
                                        value:
                                            review_payload.fuel_departure ??
                                            "Not recorded",
                                    },
                                    {
                                        id: "arrival",
                                        label: "Fuel at arrival",
                                        value:
                                            review_payload.fuel_arrival ??
                                            "Not recorded",
                                    },
                                    {
                                        id: "used",
                                        label: "Fuel used",
                                        value:
                                            review_payload.fuel_used ??
                                            "Not recorded",
                                    },
                                    {
                                        id: "unit",
                                        label: "Fuel unit",
                                        value:
                                            review_payload.fuel_unit ||
                                            "Not recorded",
                                    },
                                ]}
                            />
                            <h5 className="logbook-group-title">
                                Fuel Transactions
                            </h5>
                            {reviewed_fuel.length ? (
                                reviewed_fuel.map((row, index) => (
                                    <div
                                        key={index}
                                        className="rounded-md bg-slate-100 p-3"
                                    >
                                        <LogbookReviewList
                                            entries={[
                                                {
                                                    id: "recipient",
                                                    label: "Issued to",
                                                    value:
                                                        typeof row.issued_to ===
                                                        "string"
                                                            ? crew_name(
                                                                  row.issued_to,
                                                              )
                                                            : employee_name(
                                                                  row.issued_to,
                                                              ),
                                                },
                                                {
                                                    id: "date",
                                                    label: "Transaction date",
                                                    value: review_date(
                                                        row.transaction_date,
                                                    ),
                                                },
                                                {
                                                    id: "type",
                                                    label: "Transaction type",
                                                    value: row.transaction_type,
                                                },
                                                {
                                                    id: "quantity",
                                                    label: "Quantity (gal)",
                                                    value: row.quantity_gal,
                                                },
                                                {
                                                    id: "remarks",
                                                    label: "Remarks",
                                                    value:
                                                        row.remarks ||
                                                        "Not recorded",
                                                },
                                            ]}
                                        />
                                    </div>
                                ))
                            ) : (
                                <p className="text-sm text-slate-600">
                                    No fuel transactions added.
                                </p>
                            )}
                        </section>
                    </div>
                )}
            </div>
            <div className="logbook-wizard-footer flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                <Link
                    to={cancel_to}
                    onClick={clear}
                    className={button_styles("secondary", "mr-auto")}
                >
                    Cancel
                </Link>
                {step > 0 && (
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={saving}
                        onClick={() => {
                            set_step(step - 1);
                            set_error("");
                        }}
                    >
                        Back
                    </Button>
                )}
                <Button
                    type="submit"
                    is_loading={saving}
                    disabled={
                        loading_employees ||
                        !has_lookup_options ||
                        !aircraft_options.length
                    }
                    className="min-w-28"
                >
                    {step < 2
                        ? "Next"
                        : step === 2
                          ? "Review entry"
                          : initial_values
                            ? "Update entry"
                            : "Save entry"}
                </Button>
            </div>
        </form>
    );
}
