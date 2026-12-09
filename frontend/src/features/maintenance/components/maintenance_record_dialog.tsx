import FormSelect from "../../../shared/components/ui/form_select";
import useReferenceOptions from "../../../shared/hooks/use_reference_options";
import {
    changedFormField,
    usePersistedForm,
} from "../../../shared/hooks/use_persist_forms";
import { useEffect, useState } from "react";
import type { ReactNode, SubmitEvent } from "react";
import { toast } from "sonner";
import DatePicker from "../../../shared/components/forms/date_picker";
import FormField from "../../../shared/components/forms/form_field";
import FormDialog from "../../../shared/components/ui/form_dialog";
import Button from "../../../shared/components/ui/button";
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

const section_surface =
    "min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4";
const section_grid = "grid min-w-0 gap-x-5 gap-y-4 sm:grid-cols-2";
const full_width_fields = new Set<FieldName>([
    "subject",
    "compliance_method",
    "description",
    "remarks",
    "pdf_link",
    "task_reference",
    "mechanic_license_number",
]);
const view_date_format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});
function view_date(value: string) {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? value : view_date_format.format(date);
}

function DetailItem({
    label,
    value,
    full = false,
    prominent = false,
    muted = false,
}: {
    label: string;
    value: ReactNode;
    full?: boolean;
    prominent?: boolean;
    muted?: boolean;
}) {
    return (
        <div className={`min-w-0 ${full ? "sm:col-span-2" : ""}`}>
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd
                className={`mt-1 whitespace-pre-wrap [overflow-wrap:anywhere] ${muted ? "text-sm text-slate-600" : prominent ? "text-lg font-semibold text-[#0b2238]" : "text-sm font-medium text-slate-900"}`}
            >
                {value}
            </dd>
        </div>
    );
}

function DetailSection({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <section className="space-y-2 border-t border-slate-200 pt-3">
            <h3 className="text-sm font-semibold text-[#0b2238]">{title}</h3>
            <dl className={`${section_surface} ${section_grid}`}>{children}</dl>
        </section>
    );
}

function FormSection({
    title,
    disabled,
    children,
}: {
    title: string;
    disabled: boolean;
    children: ReactNode;
}) {
    return (
        <section className="space-y-2 border-t border-slate-200 pt-3">
            <h3
                aria-hidden="true"
                className="text-sm font-semibold text-[#0b2238]"
            >
                {title}
            </h3>
            <fieldset
                disabled={disabled}
                className={`${section_surface} ${section_grid}`}
            >
                <legend className="sr-only">{title}</legend>
                {children}
            </fieldset>
        </section>
    );
}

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
    const category_value = draft.ad_category ?? current("ad_category");
    const category_options = [
        ...new Set([
            ...ad_categories,
            ...(category_value ? [category_value] : []),
        ]),
    ];
    const field_control = (field: Field) => (
        <div
            key={field.name}
            className={
                full_width_fields.has(field.name) &&
                field.name !== "mechanic_license_number"
                    ? "min-w-0 sm:col-span-2"
                    : "min-w-0"
            }
        >
            <FormField
                label={field.label}
                required={field.required}
                help={field_help(field.name)}
                error={field_errors[field.name]}
            >
                {(props) =>
                    field.name === "ad_category" ? (
                        <FormSelect
                            {...props}
                            name={field.name}
                            required={field.required}
                            disabled={saving}
                            value={category_value}
                            onChange={(event) =>
                                update_field(
                                    field.name,
                                    event.currentTarget.value,
                                )
                            }
                            className={INVENTORY_FORM_INPUT}
                        >
                            <option value="">Select AD category</option>
                            {category_options.map((name) => (
                                <option key={name} value={name}>
                                    {name}
                                </option>
                            ))}
                        </FormSelect>
                    ) : field.multiline ? (
                        <textarea
                            {...props}
                            placeholder={
                                (
                                    {
                                        "FAA AD number": "e.g. 2026-01-01",
                                        Subject: "e.g. Landing gear inspection",
                                        "Compliance method":
                                            "e.g. Inspection per service bulletin",
                                        "Mechanic license number":
                                            "e.g. AMT-12345",
                                        "Amendment number": "e.g. 39-12345",
                                        Frequency:
                                            "e.g. Every 100 flight hours",
                                        "Next due hours": "e.g. 1500.00",
                                        "PDF link":
                                            "e.g. https://example.com/ad.pdf",
                                        "Task reference": "e.g. CPCP-001",
                                        Description:
                                            "e.g. Replacement part for scheduled maintenance",
                                        Remarks:
                                            "e.g. Verified against the work order",
                                    } as Record<string, string>
                                )[field.label]
                            }
                            name={field.name}
                            required={field.required}
                            maxLength={field.max}
                            rows={3}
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
                                placeholder={
                                    (
                                        {
                                            "FAA AD number": "e.g. 2026-01-01",
                                            Subject:
                                                "e.g. Landing gear inspection",
                                            "Compliance method":
                                                "e.g. Inspection per service bulletin",
                                            "Mechanic license number":
                                                "e.g. AMT-12345",
                                            "Amendment number": "e.g. 39-12345",
                                            Frequency:
                                                "e.g. Every 100 flight hours",
                                            "Next due hours": "e.g. 1500.00",
                                            "PDF link":
                                                "e.g. https://example.com/ad.pdf",
                                            "Task reference": "e.g. CPCP-001",
                                            Description:
                                                "e.g. Replacement part for scheduled maintenance",
                                            Remarks:
                                                "e.g. Verified against the work order",
                                        } as Record<string, string>
                                    )[field.label]
                                }
                                name={field.name}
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
                        </>
                    )
                }
            </FormField>
        </div>
    );
    const fields_for = (...names: FieldName[]) =>
        names.flatMap((name) => fields.filter((field) => field.name === name));
    const detail_field = (field: Field) => {
        const value = current(field.name);
        return (
            <DetailItem
                key={field.name}
                label={field.label}
                value={
                    value
                        ? field.type === "date"
                            ? view_date(value)
                            : value
                        : field_placeholder(field.name)
                }
                muted={!value}
                full={full_width_fields.has(field.name)}
            />
        );
    };
    const render_details = (...names: FieldName[]) =>
        fields_for(...names).map(detail_field);
    const render_fields = (...names: FieldName[]) =>
        fields_for(...names).map(field_control);
    const employee_detail = (
        <DetailItem
            label={kind === "ad" ? "Mechanic" : "Assigned to"}
            value={
                selected_employee
                    ? employee_name(selected_employee)
                    : "Not recorded"
            }
            muted={!selected_employee}
        />
    );
    function discard() {
        clear();
        on_close();
    }

    return (
        <FormDialog
            title={`${editing ? (record ? "Edit" : "Add") : "View"} ${kind === "ad" ? "AD record" : "CPCP task"}`}
            compact
            max_width="2xl"
            on_close={editing ? discard : on_close}
            is_busy={saving}
        >
            {!editing && record ? (
                <>
                    <div className="space-y-4 p-4 sm:px-5">
                        <div
                            className={`maintenance-record-heading space-y-3 ${section_surface}`}
                        >
                            <dl className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                                <DetailItem
                                    label={
                                        kind === "ad"
                                            ? "Subject"
                                            : "Task reference"
                                    }
                                    value={
                                        current(
                                            kind === "ad"
                                                ? "subject"
                                                : "task_reference",
                                        ) || "Not recorded"
                                    }
                                    prominent
                                />
                                <DetailItem
                                    label="Due status"
                                    value={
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
                                    }
                                />
                            </dl>
                            <dl
                                className={`${section_grid} border-t border-slate-200 pt-3`}
                            >
                                <DetailItem
                                    label="Aircraft"
                                    value={record.aircraft.registration}
                                />
                                {kind === "ad" &&
                                    render_details("faa_ad_number")}
                            </dl>
                        </div>
                        <DetailSection title="Maintenance schedule">
                            <DetailItem
                                label="Days until due"
                                value={format_due_interval(
                                    current(due_date_field)
                                        ? record.days_until_due
                                        : null,
                                    "day",
                                )}
                                prominent
                                muted={
                                    !current(due_date_field) ||
                                    record.days_until_due == null
                                }
                            />
                            <DetailItem
                                label="Hours until due"
                                value={format_due_interval(
                                    current(due_hours_field)
                                        ? record.hours_until_due
                                        : null,
                                    "hour",
                                )}
                                prominent
                                muted={
                                    !current(due_hours_field) ||
                                    record.hours_until_due == null
                                }
                            />
                            {render_details(due_date_field, due_hours_field)}
                        </DetailSection>
                        {kind === "ad" ? (
                            <>
                                <DetailSection title="Directive information">
                                    {render_details(
                                        "ad_category",
                                        "effective_date",
                                        "amendment_number",
                                        "frequency",
                                        "compliance_method",
                                    )}
                                </DetailSection>
                                <DetailSection title="Accomplishment information">
                                    {employee_detail}
                                    {render_details(
                                        "date_of_compliance",
                                        "mechanic_license_number",
                                    )}
                                </DetailSection>
                            </>
                        ) : (
                            <>
                                <DetailSection title="Task information">
                                    {render_details("description")}
                                </DetailSection>
                                <DetailSection title="Accomplishment information">
                                    {employee_detail}
                                    {render_details("last_accomplished_date")}
                                </DetailSection>
                            </>
                        )}
                        <DetailSection title="Supporting information">
                            {render_details(
                                "remarks",
                                ...(kind === "ad"
                                    ? (["pdf_link"] as const)
                                    : []),
                            )}
                        </DetailSection>
                    </div>
                    <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white p-4 sm:px-5">
                        <Button variant="secondary" onClick={on_close}>
                            Close
                        </Button>
                        <Button
                            className="bg-[#0b2238]! hover:bg-[#193951]!"
                            onClick={() => on_edit(record)}
                        >
                            Edit
                        </Button>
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
                        <FormSection
                            title={
                                kind === "ad"
                                    ? "Directive information"
                                    : "Task information"
                            }
                            disabled={saving}
                        >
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
                            {kind === "ad"
                                ? render_fields(
                                      "faa_ad_number",
                                      "ad_category",
                                      "subject",
                                      "effective_date",
                                      "amendment_number",
                                      "frequency",
                                      "compliance_method",
                                  )
                                : render_fields(
                                      "task_reference",
                                      "description",
                                  )}
                        </FormSection>
                        <FormSection
                            title="Maintenance schedule"
                            disabled={saving}
                        >
                            {render_fields(due_date_field, due_hours_field)}
                        </FormSection>
                        <FormSection
                            title="Accomplishment information"
                            disabled={saving}
                        >
                            {kind === "ad"
                                ? render_fields(
                                      "date_of_compliance",
                                      "mechanic_license_number",
                                  )
                                : render_fields("last_accomplished_date")}
                        </FormSection>
                        <FormSection
                            title="Supporting information"
                            disabled={saving}
                        >
                            {render_fields(
                                "remarks",
                                ...(kind === "ad"
                                    ? (["pdf_link"] as const)
                                    : []),
                            )}
                        </FormSection>
                    </div>
                    <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white p-4 sm:px-5">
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
                            className="bg-[#0b2238]! hover:bg-[#193951]!"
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
