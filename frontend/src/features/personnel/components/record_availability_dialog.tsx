import StyledDatePicker from "../../../shared/components/ui/styled_date_picker";
import StyledSelect from "../../../shared/components/ui/styled_select";
import AvailabilityRangePicker from "./availability_range_picker";
import { range_day_count } from "../utils/availability_range";
import { useState } from "react";
import type { SubmitEvent } from "react";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import { availability_statuses } from "../types/availability_types";
import type { AvailabilityValues } from "../types/availability_types";
import type { PreviewRecord } from "../../../shared/types/record_types";
import { personnel_date } from "../utils/personnel_records";

const field_style =
    "min-h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#1d4ed8]";
export default function RecordAvailabilityDialog({
    date,
    people,
    records,
    saving = false,
    editing = false,
    fixed_date = false,
    create_only = false,
    on_close,
    on_save,
}: {
    date: string;
    people: { id: string; name: string }[];
    records: PreviewRecord[];
    saving?: boolean;
    editing?: boolean;
    fixed_date?: boolean;
    create_only?: boolean;
    on_close: () => void;
    on_save: (values: AvailabilityValues) => void;
}) {
    const identity_locked = editing || fixed_date;
    const range_allowed = fixed_date && !editing;
    const [range_mode, set_range_mode] = useState(false);
    const [range_start, set_range_start] = useState(date);
    const [range_end, set_range_end] = useState<string | null>(null);
    const [staff_id, set_staff_id] = useState(
        people.length === 1 ? people[0].id : "",
    );
    const [selected_date, set_selected_date] = useState(date);
    const existing = records.find(
        (row) => row.personnel === staff_id && row.date === selected_date,
    );
    const blocked_dates = records
        .filter((row) => row.personnel === staff_id)
        .map((row) => row.date);
    const range_count = range_end ? range_day_count(range_start, range_end) : 0;
    const range_conflict = Boolean(
        range_end &&
        blocked_dates.some((day) => day >= range_start && day <= range_end),
    );
    const range_invalid =
        range_mode &&
        (!range_end || range_count < 1 || range_count > 31 || range_conflict);

    function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (
            saving ||
            range_invalid ||
            (!range_mode && create_only && !editing && existing)
        )
            return;
        const data = new FormData(event.currentTarget);
        const person = people.find(({ id }) => id === staff_id);
        const status = availability_statuses.find(
            (option) => option === data.get("status"),
        );
        if (!person || !selected_date || !status || status === "Not recorded")
            return;
        on_save({
            personnel: person.id,
            personnel_name: person.name,
            date: range_mode ? range_start : selected_date,
            ...(range_mode && range_end ? { end_date: range_end } : {}),
            status,
            notes: String(data.get("notes") ?? "").trim(),
        });
    }

    const availability_field = (
        <FormField key="availability" label="Availability" required>
            {(props) => (
                <StyledSelect
                    {...props}
                    key={`status:${staff_id}:${selected_date}`}
                    name="status"
                    options={availability_statuses.filter(
                        (status) => status !== "Not recorded",
                    )}
                    defaultValue={existing?.status ?? "Available"}
                    disabled={saving}
                />
            )}
        </FormField>
    );
    const date_field = range_mode ? (
        <div key="date-range" className="min-w-0 sm:col-span-2">
            <AvailabilityRangePicker
                start={range_start}
                end={range_end}
                blocked_dates={blocked_dates}
                disabled={saving}
                on_change={(start, end) => {
                    set_range_start(start);
                    set_range_end(end);
                }}
            />
            {range_count > 31 && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                    Select at most 31 consecutive dates.
                </p>
            )}
            {range_conflict && (
                <div
                    role="alert"
                    className="mt-2 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900"
                >
                    <span
                        aria-hidden="true"
                        className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px] font-semibold leading-none"
                    >
                        !
                    </span>
                    <p className="min-w-0">
                        Choose a range without already recorded dates.
                    </p>
                </div>
            )}
        </div>
    ) : (
        <FormField key="single-date" label="Date" required={!identity_locked}>
            {(props) =>
                identity_locked ? (
                    <input
                        {...props}
                        type="text"
                        value={personnel_date(selected_date)}
                        readOnly
                        className={`${field_style} availability-readonly-field`}
                    />
                ) : (
                    <StyledDatePicker
                        {...props}
                        value={selected_date}
                        on_change={set_selected_date}
                        disabled={saving}
                    />
                )
            }
        </FormField>
    );

    return (
        <FormDialog
            title={editing ? "Change availability" : "Record availability"}
            title_help={
                range_allowed
                    ? "Record one date or select a range of up to 31 days. Already recorded dates cannot be included. Use Reset to choose another range."
                    : undefined
            }
            compact
            on_close={on_close}
        >
            <form onSubmit={submit}>
                <div className="min-h-56 space-y-3 px-4 py-4 sm:px-5">
                    <p className="text-xs text-slate-600">
                        <span className="text-red-700">*</span> indicates a
                        required field.
                    </p>
                    {editing && !fixed_date && (
                        <p className="text-xs text-slate-600">
                            Personnel and date are fixed for an existing record.
                        </p>
                    )}
                    {!range_mode && create_only && !editing && existing && (
                        <p role="alert" className="text-sm text-amber-800">
                            Availability is already recorded for this employee
                            and date. Use Change availability to update it.
                        </p>
                    )}

                    {range_allowed && (
                        <div
                            className="availability-range-mode"
                            role="group"
                            aria-label="Recording mode"
                        >
                            <button
                                type="button"
                                aria-pressed={!range_mode}
                                disabled={saving}
                                onClick={() => set_range_mode(false)}
                            >
                                Single date
                            </button>
                            <button
                                type="button"
                                aria-pressed={range_mode}
                                disabled={saving}
                                onClick={() => set_range_mode(true)}
                            >
                                Date range
                            </button>
                        </div>
                    )}
                    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
                        <legend className="sr-only">
                            {editing
                                ? "Change availability"
                                : "Record availability"}
                        </legend>
                        <FormField
                            label="Personnel"
                            required={!identity_locked}
                        >
                            {(props) =>
                                identity_locked ? (
                                    <input
                                        {...props}
                                        type="text"
                                        value={
                                            people.find(
                                                ({ id }) => id === staff_id,
                                            )?.name ?? ""
                                        }
                                        readOnly
                                        className={`${field_style} availability-readonly-field`}
                                    />
                                ) : (
                                    <StyledSelect
                                        {...props}
                                        value={staff_id}
                                        on_change={set_staff_id}
                                        options={people.map(({ id, name }) => ({
                                            value: id,
                                            label: name,
                                        }))}
                                        placeholder="Select personnel"
                                        disabled={people.length === 1 || saving}
                                    />
                                )
                            }
                        </FormField>
                        {range_mode
                            ? [availability_field, date_field]
                            : [date_field, availability_field]}

                        <div
                            className={
                                range_mode ? "min-w-0 sm:col-span-2" : "min-w-0"
                            }
                        >
                            <FormField label="Notes">
                                {(props) => (
                                    <input
                                        {...props}
                                        key={`notes:${staff_id}:${selected_date}`}
                                        name="notes"
                                        defaultValue={existing?.notes}
                                        placeholder={
                                            "e.g. Available after 2 PM"
                                        }
                                        maxLength={500}
                                        className={field_style}
                                    />
                                )}
                            </FormField>
                        </div>
                    </fieldset>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
                    <Button
                        variant="secondary"
                        className="mr-auto"
                        onClick={on_close}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        disabled={
                            saving ||
                            !staff_id ||
                            !selected_date ||
                            range_invalid ||
                            (!range_mode &&
                                create_only &&
                                !editing &&
                                Boolean(existing))
                        }
                        className="bg-[#0b2238]! hover:bg-[#193951]!"
                    >
                        {editing
                            ? "Save changes"
                            : range_mode
                              ? range_count > 0
                                  ? `Record ${range_count} ${range_count === 1 ? "date" : "dates"}`
                                  : "Record selected dates"
                              : "Save availability"}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}
