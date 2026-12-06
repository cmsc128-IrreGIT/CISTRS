import { date_value, today_local } from "../../../shared/utils/local_date";
import { maintenance_id } from "../types/maintenance_types";
import type {
    MaintenanceAircraft,
    MaintenanceEmployee,
    MaintenanceKind,
    MaintenanceRecord,
} from "../types/maintenance_types";

type FieldDefinition = {
    name: string;
    label: string;
    required?: boolean;
    type?: string;
    max?: number;
    multiline?: boolean;
};
export const ad_fields = [
    { name: "faa_ad_number", label: "FAA AD number", required: true, max: 50 },
    { name: "subject", label: "Subject", required: true, max: 300 },
    { name: "ad_category", label: "AD category", required: true, max: 100 },
    {
        name: "effective_date",
        label: "Effective date",
        required: true,
        type: "date",
    },
    {
        name: "compliance_method",
        label: "Compliance method",
        required: true,
        max: 1000,
    },
    {
        name: "mechanic_license_number",
        label: "Mechanic license number",
        required: true,
        max: 50,
    },
    { name: "amendment_number", label: "Amendment number", max: 50 },
    { name: "frequency", label: "Frequency", max: 100 },
    { name: "date_of_compliance", label: "Date of compliance", type: "date" },
    { name: "next_due_date", label: "Next due date", type: "date" },
    { name: "next_due_hours", label: "Next due hours", type: "number" },
    { name: "pdf_link", label: "PDF link", type: "url", max: 500 },
    { name: "remarks", label: "Remarks", max: 1000, multiline: true },
] as const satisfies readonly FieldDefinition[];
export const cpcp_fields = [
    {
        name: "task_reference",
        label: "Task reference",
        required: true,
        max: 100,
    },
    { name: "description", label: "Description", max: 1000, multiline: true },
    { name: "due_date", label: "Next due date", type: "date" },
    { name: "due_hours", label: "Next due hours", type: "number" },
    {
        name: "last_accomplished_date",
        label: "Last accomplished date",
        type: "date",
    },
    { name: "remarks", label: "Remarks", max: 1000, multiline: true },
] as const satisfies readonly FieldDefinition[];

type RecordFieldName = (typeof ad_fields | typeof cpcp_fields)[number]["name"];
export type FieldName = RecordFieldName | "aircraft_UUID" | "employee";
export type Field = FieldDefinition & { name: RecordFieldName };
export type FieldErrors = Partial<Record<FieldName, string>>;

export function maintenance_date_max(name: FieldName) {
    if (
        name === "date_of_compliance" ||
        name === "last_accomplished_date" ||
        name === "effective_date"
    )
        return today_local();
}

export function maintenance_date_min(name: FieldName) {
    if (name === "next_due_date" || name === "due_date") {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        return date_value(tomorrow);
    }
}

export function validate_maintenance_fields({
    form,
    kind,
    record,
    records,
    aircraft,
    employees,
}: {
    form: HTMLFormElement;
    kind: MaintenanceKind;
    record?: MaintenanceRecord;
    records: MaintenanceRecord[];
    aircraft: MaintenanceAircraft[];
    employees: MaintenanceEmployee[];
}) {
    const fields: readonly Field[] = kind === "ad" ? ad_fields : cpcp_fields;
    const due_date_field = kind === "ad" ? "next_due_date" : "due_date";
    const due_hours_field = kind === "ad" ? "next_due_hours" : "due_hours";
    const data = new FormData(form);
    const read = (name: FieldName) => String(data.get(name) ?? "").trim();
    const next_errors: FieldErrors = {};
    const aircraft_id = read("aircraft_UUID");
    const employee_id = read("employee");
    const selected_aircraft =
        record?.aircraft ??
        aircraft.find((row) => row.aircraft_UUID === aircraft_id);
    if (!selected_aircraft) {
        next_errors.aircraft_UUID = "Select an aircraft.";
    }
    if (!employees.some((employee) => employee.emp_UUID === employee_id)) {
        next_errors.employee =
            kind === "ad" ? "Select a mechanic." : "Select an assignee.";
    }
    const payload: Record<string, string | number | null> = {};
    for (const field of fields) {
        const value = read(field.name);
        const control = form.elements.namedItem(field.name);
        if (
            field.type === "number" &&
            control instanceof HTMLInputElement &&
            control.validity.badInput
        ) {
            next_errors[field.name] = "Enter a number.";
        } else if (!value && field.required) {
            next_errors[field.name] =
                field.type === "date"
                    ? `Choose a date for ${field.label.toLowerCase()}.`
                    : `Enter ${field.label.toLowerCase()}.`;
        } else if (field.max !== undefined && value.length > field.max) {
            next_errors[field.name] = `Use at most ${field.max} characters.`;
        } else if (value && field.type === "number") {
            const hours = Number(value);
            if (!Number.isFinite(hours) || hours < 0) {
                next_errors[field.name] =
                    "Due hours must not be a negative number";
            } else if (
                Math.abs(hours * 100 - Math.round(hours * 100)) >= 1e-6
            ) {
                next_errors[field.name] =
                    "Enter no more than two decimal places.";
            }
        } else if (
            value &&
            field.type === "url" &&
            (!URL.canParse(value) || !/^https?:\/\//i.test(value))
        ) {
            next_errors[field.name] = "Enter a valid HTTP or HTTPS link.";
        }
        payload[field.name] = value
            ? field.type === "number"
                ? Number(value)
                : value
            : null;
    }
    const reference_field = kind === "ad" ? "faa_ad_number" : "task_reference";
    const reference = read(reference_field).toLowerCase();
    if (selected_aircraft && reference && !next_errors[reference_field]) {
        const record_id = record ? maintenance_id(record) : undefined;
        const duplicate = records.some((row) => {
            if (
                row.aircraft.aircraft_UUID !==
                    selected_aircraft.aircraft_UUID ||
                maintenance_id(row) === record_id
            )
                return false;

            const existing_reference =
                kind === "ad"
                    ? "ad_UUID" in row
                        ? row.faa_ad_number
                        : undefined
                    : "cpcp_UUID" in row
                      ? row.task_reference
                      : undefined;
            return existing_reference?.trim().toLowerCase() === reference;
        });
        if (duplicate) {
            next_errors[reference_field] =
                kind === "ad"
                    ? "This FAA AD number is already used for this aircraft."
                    : "This task reference is already used for this aircraft.";
        }
    }
    const completed_field =
        kind === "ad" ? "date_of_compliance" : "last_accomplished_date";
    const completed = read(completed_field);
    const due = read(due_date_field);
    const effective = read("effective_date");
    const completed_max = maintenance_date_max(completed_field);
    if (completed && completed_max && completed > completed_max) {
        next_errors[completed_field] =
            kind === "ad"
                ? "Date of compliance cannot be in the future."
                : "Choose today or an earlier date.";
    }
    if (kind === "ad" && completed && completed < effective) {
        next_errors.date_of_compliance ??=
            "Date of compliance cannot be before the effective date..";
    }
    if (completed && due && due <= completed) {
        next_errors[due_date_field] =
            kind === "ad"
                ? "Next due date must be after the date of compliance."
                : "Due date must be after the last accomplished date.";
    }
    if (kind === "ad" && effective && due && due <= effective) {
        next_errors.next_due_date =
            completed && due <= completed
                ? "Next due date must be after both the effective date and the date of compliance."
                : "Next due date must be after the effective date.";
    }
    const due_min = maintenance_date_min(due_date_field);
    if (due && due_min && due < due_min) {
        next_errors[due_date_field] ??= "Choose a due date after today.";
    }
    const due_hours = payload[due_hours_field];
    const current_hours = selected_aircraft?.current_hours;
    if (
        typeof due_hours === "number" &&
        current_hours !== undefined &&
        due_hours <= current_hours
    ) {
        const label = kind === "ad" ? "Next due hours" : "Due hours";
        next_errors[due_hours_field] ??=
            `${label} must be greater than the current aircraft hours (${current_hours.toLocaleString()}).`;
    }

    payload[kind === "ad" ? "mechanic_emp_UUID" : "assigned_to"] = employee_id;
    if (!record) payload.aircraft_UUID = aircraft_id;
    return { errors: next_errors, payload };
}
