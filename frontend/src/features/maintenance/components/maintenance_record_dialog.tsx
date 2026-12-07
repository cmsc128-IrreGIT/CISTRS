import FormSelect from "../../../shared/components/ui/form_select";
import useReferenceOptions from "../../../shared/hooks/use_reference_options";
import {
    changedFormField,
    usePersistedForm,
} from "../../../shared/hooks/use_persist_forms";
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { SubmitEvent } from "react";
import { toast } from "sonner";
import DatePicker from "../../../shared/components/forms/date_picker";
import FormField from "../../../shared/components/forms/form_field";
import FormDialog from "../../../shared/components/ui/form_dialog";
import Button from "../../../shared/components/ui/button";
import DetailsList from "../../../shared/components/ui/details_list";
import StatusBadge from "../../../shared/components/ui/status_badge";
import { employee_name } from "../../../shared/utils/employee_name";
import { api } from "../../../shared/api/client";
import { maintenance_service } from "../services/maintenance_service";
import { INVENTORY_FORM_INPUT } from "../../inventory/constants/inventory_form_constants";
import { maintenance_id } from "../types/maintenance_types";
import { format_due_interval } from "../utils/maintenance_due_count";
import {
    ad_fields,
    cpcp_fields,
    maintenance_date_max,
    maintenance_date_min,
    validate_maintenance_fields,
    type Field,
    type FieldErrors,
    type FieldName,
} from "../utils/maintenance_field_validation";
import type {
    MaintenanceAircraft,
    MaintenanceEmployee,
    MaintenanceKind,
    MaintenanceRecord,
} from "../types/maintenance_types";

const due_date_help = "Due date is based on the maintenance activity schedule.";
const due_hours_help =
    "Due hours are based on the aircraft's accumulated flight hours.";

export default function MaintenanceRecordDialog({
    kind,
    record,
    aircraft,
    records,
    view = false,
    on_edit,
    on_close,
    on_saved,
}: {
    kind: MaintenanceKind;
    record?: MaintenanceRecord;
    aircraft: MaintenanceAircraft[];
    records: MaintenanceRecord[];
    view?: boolean;
    on_edit: (record: MaintenanceRecord) => void;
    on_close: () => void;
    on_saved: () => void;
}) {
    const editing = !view;
    const ad_categories = useReferenceOptions(
        "ad_categories",
        editing && kind === "ad",
    );
    const [employees, set_employees] = useState<MaintenanceEmployee[]>([]);
    const [loading, set_loading] = useState(true);
    const [error, set_error] = useState("");
    const [field_errors, set_field_errors] = useState<FieldErrors>({});
    const [saving, set_saving] = useState(false);
    const fields: readonly Field[] = kind === "ad" ? ad_fields : cpcp_fields;
    const due_date_field = kind === "ad" ? "next_due_date" : "due_date";
    const due_hours_field = kind === "ad" ? "next_due_hours" : "due_hours";
    const field_help = (name: string) =>
        name === due_date_field
            ? due_date_help
            : name === due_hours_field
              ? due_hours_help
              : undefined;
    const field_placeholder = (name: string) =>
        name === due_date_field || name === due_hours_field
            ? "Not scheduled"
            : "Not recorded";
    const main_form_field = (field: Field) =>
        kind === "cpcp" ||
        field.required ||
        field.name === "next_due_date" ||
        field.name === "next_due_hours";
    const selected_employee = record
        ? "ad_UUID" in record
            ? record.mechanic
            : record.assignee
        : undefined;
    useEffect(() => {
        if (!editing) return;

        const controller = new AbortController();
        api<MaintenanceEmployee[]>("/personnel/staff-lookup", {
            signal: controller.signal,
        })
            .then((rows) => {
                if (!controller.signal.aborted)
                    set_employees(
                        selected_employee &&
                            !rows.some(
                                (row) =>
                                    row.emp_UUID === selected_employee.emp_UUID,
                            )
                            ? [...rows, selected_employee]
                            : rows,
                    );
            })
            .catch(() => {
                if (!controller.signal.aborted)
                    set_error(
                        "Could not load employees. Close the form and try again.",
                    );
            })
            .finally(() => {
                if (!controller.signal.aborted) set_loading(false);
            });
        return () => controller.abort();
    }, [editing, selected_employee]);
    const current = (name: string) =>
        record && name in record
            ? String((record as unknown as Record<string, unknown>)[name] ?? "")
            : "";
    const [draft, set_draft, { clear }] = usePersistedForm<
        Record<string, string>
    >(`maintenance:${kind}:${record ? maintenance_id(record) : "new"}`, {});
    function clear_field_error(name: FieldName) {
        set_field_errors((errors) => ({
            ...errors,
            [name]: undefined,
            ...(name === "date_of_compliance" || name === "effective_date"
                ? { date_of_compliance: undefined, next_due_date: undefined }
                : {}),
            ...(name === "last_accomplished_date"
                ? { due_date: undefined }
                : {}),
            ...(name === "aircraft_UUID"
                ? {
                      [due_hours_field]: undefined,
                      [kind === "ad" ? "faa_ad_number" : "task_reference"]:
                          undefined,
                  }
                : {}),
        }));
    }
    function update_field(name: FieldName, value: string) {
        set_draft((current) => ({ ...current, [name]: value }));
        clear_field_error(name);
    }
    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (loading || saving) return;
        const { errors, payload } = validate_maintenance_fields({
            form: event.currentTarget,
            kind,
            record,
            records,
            aircraft,
            employees,
        });
        set_error("");
        set_field_errors(errors);
        if (Object.keys(errors).length) return;

        set_saving(true);
        try {
            await maintenance_service.save_record(
                kind,
                payload,
                record ? maintenance_id(record) : undefined,
            );
            clear();
            toast.success("Maintenance record saved", {
                position: "top-right",
            });
            on_saved();
        } catch {
            set_error(
                "Could not save the maintenance record. Please try again.",
            );
        } finally {
            set_saving(false);
        }
    }
    const field_control = (field: Field) => (
        <div
            key={field.name}
            className={field.multiline ? "sm:col-span-2" : undefined}
        >
            <FormField
                label={field.label}
                required={field.required}
                help={field_help(field.name)}
                error={field_errors[field.name]}
            >
                {(props) =>
                    field.multiline ? (
                        <textarea
                            {...props}
                            name={field.name}
                            required={field.required}
                            maxLength={field.max}
                            rows={1}
                            defaultValue={
                                draft[field.name] ?? current(field.name)
                            }
                            className={`${INVENTORY_FORM_INPUT} resize-y`}
                        />
                    ) : field.type === "date" ? (
                        <DatePicker
                            {...props}
                            name={field.name}
                            label={field.label}
                            value={draft[field.name] ?? current(field.name)}
                            max_date={maintenance_date_max(field.name)}
                            min_date={maintenance_date_min(field.name)}
                            on_change={(date) => {
                                set_draft((current) => ({
                                    ...current,
                                    [field.name]: date,
                                }));
                                clear_field_error(field.name);
                            }}
                            className={INVENTORY_FORM_INPUT}
                            clearable={!field.required}
                            disabled={saving}
                        />
                    ) : (
                        <>
                            <input
                                {...props}
                                name={field.name}
                                list={
                                    field.name === "ad_category"
                                        ? "ad_category_options"
                                        : undefined
                                }
                                required={field.required}
                                maxLength={field.max}
                                type={field.type ?? "text"}
                                min={field.type === "number" ? 0 : undefined}
                                step={
                                    field.type === "number" ? "0.01" : undefined
                                }
                                defaultValue={
                                    draft[field.name] ?? current(field.name)
                                }
                                className={INVENTORY_FORM_INPUT}
                            />
                            {field.name === "ad_category" && (
                                <datalist id="ad_category_options">
                                    {ad_categories.map((name) => (
                                        <option key={name} value={name} />
                                    ))}
                                </datalist>
                            )}
                        </>
                    )
                }
            </FormField>
        </div>
    );
    function discard() {
        clear();
        on_close();
    }

    return (
        <FormDialog
            title={`${editing ? (record ? "Edit" : "Add") : "View"} ${kind === "ad" ? "AD record" : "CPCP task"}`}
            compact
            on_close={editing ? discard : on_close}
            is_busy={saving}
        >
            {!editing && record ? (
                <>
                    <div className="space-y-4 p-4 sm:px-5">
                        <DetailsList
                            entries={[
                                {
                                    id: "aircraft",
                                    label: "Aircraft",
                                    value: record.aircraft.registration,
                                },
                                {
                                    id: "status",
                                    label: "Due status",
                                    value: (
                                        <StatusBadge
                                            tone={
                                                record.overdue
                                                    ? "danger"
                                                    : record.due_status ===
                                                        "Current"
                                                      ? "success"
                                                      : "neutral"
                                            }
                                        >
                                            {record.due_status}
                                        </StatusBadge>
                                    ),
                                },
                                {
                                    id: "employee",
                                    label:
                                        kind === "ad"
                                            ? "Mechanic"
                                            : "Assigned to",
                                    value: selected_employee
                                        ? employee_name(selected_employee)
                                        : "Not recorded",
                                },
                                ...fields
                                    .filter(
                                        (field) =>
                                            kind !== "ad" || field.required,
                                    )
                                    .map((field) => ({
                                        id: field.name,
                                        label: field.label,
                                        value:
                                            current(field.name) ||
                                            field_placeholder(field.name),
                                    })),
                            ]}
                        />
                        <DetailsList
                            entries={[
                                {
                                    id: "days",
                                    label: "Days until due",
                                    value: format_due_interval(
                                        current(due_date_field)
                                            ? record.days_until_due
                                            : null,
                                        "day",
                                    ),
                                },
                                {
                                    id: "hours",
                                    label: "Hours until due",
                                    value: format_due_interval(
                                        current(due_hours_field)
                                            ? record.hours_until_due
                                            : null,
                                        "hour",
                                    ),
                                },
                            ]}
                        />
                        {kind === "ad" && (
                            <details className="group border-t border-slate-200">
                                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden">
                                    Additional Information
                                    <ChevronDown
                                        size={16}
                                        aria-hidden="true"
                                        className="group-open:rotate-180"
                                    />
                                </summary>
                                <DetailsList
                                    entries={fields
                                        .filter((field) => !field.required)
                                        .map((field) => ({
                                            id: field.name,
                                            label: field.label,
                                            value:
                                                current(field.name) ||
                                                field_placeholder(field.name),
                                        }))}
                                />
                            </details>
                        )}
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
                        <Button variant="secondary" onClick={on_close}>
                            Close
                        </Button>
                        <Button onClick={() => on_edit(record)}>Edit</Button>
                    </div>
                </>
            ) : (
                <form
                    onSubmit={submit}
                    onChange={(event) => {
                        const field = changedFormField(event);
                        if (!field || field instanceof HTMLSelectElement)
                            return;
                        update_field(field.name as FieldName, field.value);
                    }}
                    noValidate
                >
                    <div className="space-y-4 p-4 sm:px-5">
                        <p className="text-xs text-slate-600">
                            <span className="text-red-700">*</span> indicates a
                            required field.
                        </p>
                        {error && (
                            <p
                                role="alert"
                                className="rounded-md bg-red-50 p-3 text-sm text-red-800"
                            >
                                {error}
                            </p>
                        )}
                        <fieldset
                            disabled={saving}
                            className="grid min-w-0 gap-3 sm:grid-cols-2"
                        >
                            <legend className="sr-only">
                                Maintenance information
                            </legend>
                            <FormField
                                label="Aircraft"
                                required
                                error={field_errors.aircraft_UUID}
                            >
                                {(props) =>
                                    record ? (
                                        <input
                                            {...props}
                                            disabled
                                            readOnly
                                            value={record.aircraft.registration}
                                            className={INVENTORY_FORM_INPUT}
                                        />
                                    ) : (
                                        <FormSelect
                                            {...props}
                                            required
                                            name="aircraft_UUID"
                                            value={draft.aircraft_UUID ?? ""}
                                            onChange={(event) =>
                                                update_field(
                                                    "aircraft_UUID",
                                                    event.currentTarget.value,
                                                )
                                            }
                                            className={INVENTORY_FORM_INPUT}
                                        >
                                            <option value="">
                                                Select aircraft
                                            </option>
                                            {aircraft.map((row) => (
                                                <option
                                                    key={row.aircraft_UUID}
                                                    value={row.aircraft_UUID}
                                                >
                                                    {row.registration}
                                                </option>
                                            ))}
                                        </FormSelect>
                                    )
                                }
                            </FormField>
                            <FormField
                                label={
                                    kind === "ad" ? "Mechanic" : "Assigned to"
                                }
                                required
                                error={field_errors.employee}
                            >
                                {(props) => (
                                    <FormSelect
                                        {...props}
                                        required
                                        disabled={loading}
                                        name="employee"
                                        value={
                                            draft.employee ??
                                            selected_employee?.emp_UUID ??
                                            ""
                                        }
                                        onChange={(event) =>
                                            update_field(
                                                "employee",
                                                event.currentTarget.value,
                                            )
                                        }
                                        className={INVENTORY_FORM_INPUT}
                                    >
                                        <option value="">
                                            {loading
                                                ? "Loading employees..."
                                                : "Select employee"}
                                        </option>
                                        {employees.map((row) => (
                                            <option
                                                key={row.emp_UUID}
                                                value={row.emp_UUID}
                                            >
                                                {employee_name(row)} (
                                                {row.emp_number})
                                            </option>
                                        ))}
                                    </FormSelect>
                                )}
                            </FormField>
                            {fields.filter(main_form_field).map(field_control)}
                        </fieldset>
                        {kind === "ad" && (
                            <details
                                className="group border-t border-slate-200"
                                open={
                                    fields.some(
                                        (field) =>
                                            !main_form_field(field) &&
                                            field_errors[field.name],
                                    ) || undefined
                                }
                            >
                                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden">
                                    Additional Information
                                    <ChevronDown
                                        size={16}
                                        className="group-open:rotate-180"
                                    />
                                </summary>
                                <fieldset
                                    disabled={saving}
                                    className="grid min-w-0 gap-3 sm:grid-cols-2"
                                >
                                    <legend className="sr-only">
                                        Optional information
                                    </legend>
                                    {fields
                                        .filter(
                                            (field) => !main_form_field(field),
                                        )
                                        .map(field_control)}
                                </fieldset>
                            </details>
                        )}
                    </div>
                    <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-200 bg-white p-4 sm:px-5">
                        <Button
                            type="button"
                            variant="secondary"
                            className="mr-auto"
                            disabled={saving}
                            onClick={discard}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                loading ||
                                !employees.length ||
                                (!record && !aircraft.length)
                            }
                            is_loading={saving}
                        >
                            Save
                        </Button>
                    </div>
                </form>
            )}
        </FormDialog>
    );
}
