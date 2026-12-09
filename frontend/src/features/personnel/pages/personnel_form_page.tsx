import useReferenceOptions from "../../../shared/hooks/use_reference_options";
import {
    find_personnel_route_record,
    personnel_profile_path,
} from "../utils/personnel_routes";
import {
    changedFormField,
    usePersistedForm,
} from "../../../shared/hooks/use_persist_forms";
import { Check } from "lucide-react";
import StyledSelect from "../../../shared/components/ui/styled_select";
import StyledDatePicker from "../../../shared/components/ui/styled_date_picker";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, SubmitEvent } from "react";
import {
    Navigate,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router";
import { toast } from "sonner";
import FormField from "../../../shared/components/forms/form_field";
import ImagePicker from "../../../shared/components/forms/image_picker";
import { api_asset_url } from "../../../shared/api/uploads";
import { image_type_error } from "../../../shared/config/image_types";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import { usePersonnelDirectory } from "../hooks/use_personnel_directory";
import usePersonnelLookups from "../hooks/use_personnel_lookups";
import type { PersonnelInput } from "../types/personnel_types";
import { personnel_date } from "../utils/personnel_records";
import {
    assignment_defaults,
    department_options,
    new_department_option,
    type AssignmentOverrides,
} from "../utils/personnel_assignment";
import {
    personnel_age,
    personnel_today,
    valid_personnel_date,
    minimum_personnel_age,
    latest_personnel_birth_date,
} from "../utils/personnel_age";

// Keep the review summary styling local to this form.
function ReviewDetails({
    entries,
    surface = false,
}: {
    entries: { id: string; label: string; value: ReactNode }[];
    surface?: boolean;
}) {
    return (
        <dl
            className={`grid min-w-0 grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2 ${surface ? "rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4" : ""}`}
        >
            {entries.map(({ id, label, value }) => {
                const muted =
                    value === "Not recorded" ||
                    value === "No photo selected" ||
                    value === "Auto-generated on save";
                const is_status =
                    id === "record" &&
                    (value === "Active" || value === "Inactive");
                return (
                    <div
                        key={id}
                        className={`min-w-0 space-y-1 ${id === "supervisor" ? "sm:col-span-2" : ""}`}
                    >
                        <dt className="text-xs font-medium text-slate-500">
                            {label}
                        </dt>
                        <dd
                            className={`text-sm leading-5 [overflow-wrap:anywhere] ${muted ? "font-normal text-slate-500" : "font-medium text-[#0b2238]"}`}
                        >
                            {is_status ? (
                                <span
                                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${value === "Active" ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}
                                >
                                    {value}
                                </span>
                            ) : (
                                value
                            )}
                        </dd>
                    </div>
                );
            })}
        </dl>
    );
}

const input_style =
    "min-h-10 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-[#172b3a] hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] aria-invalid:border-red-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 placeholder:text-[#a8b5c7] placeholder:font-normal";
const text_placeholders: Partial<Record<keyof PersonnelInput, string>> = {
    work_email: "e.g. juan@example.com",
    contact_number: "e.g. 09123456789",
    f_name: "e.g. Juan",
    m_name: "e.g. Santos",
    l_name: "e.g. Dela Cruz",
    suffix: "e.g. Jr., III",
    department: "e.g. Flight Operations",
};
const required_messages = {
    f_name: "Enter the first name.",
    l_name: "Enter the last name.",
    date_of_birth: "Select a valid birth date.",
    sex: "Choose one of the options.",
    date_hired: "Select a hiring date.",
    department: "Enter a department.",
    position_UUID: "Select a position.",
    base_UUID: "Select an assigned base.",
    emp_status_UUID: "Select an employment status.",
    personnel_category_UUID: "Select a personnel category.",
};
function validate_personnel_field(
    key: keyof PersonnelInput,
    value: string,
    birth: string,
    minimum = 15,
): string | undefined {
    const trimmed = value.trim();
    if (
        key === "work_email" &&
        trimmed &&
        (trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed))
    ) {
        return "Enter a valid email address.";
    }
    if (
        key === "contact_number" &&
        trimmed &&
        (trimmed.length > 40 ||
            !/^\+?[\d ()-]+$/.test(trimmed) ||
            !/^\d{7,15}$/.test(trimmed.replace(/\D/g, "")))
    ) {
        return "Enter a valid contact number.";
    }
    const required = required_messages[key as keyof typeof required_messages];
    if (required && !trimmed) return required;
    if (key === "department" && trimmed.length > 100) {
        return "Department must be at most 100 characters.";
    }
    if (
        key === "emp_number" &&
        trimmed &&
        (!/^SA-\d{4,}$/.test(trimmed.toUpperCase()) || trimmed.length > 20)
    ) {
        return "Use an employee ID like SA-0001 (at most 20 characters).";
    }
    if (key === "date_of_birth") {
        if (!valid_personnel_date(trimmed)) return "Select a valid birth date.";
        const today = personnel_today();
        if (trimmed > today) return "Date of birth cannot be in the future.";
        if ((personnel_age(trimmed, today) ?? -1) < minimum) {
            return `Personnel in this category must be at least ${minimum} years old.`;
        }
    }
    if (key === "date_hired") {
        if (!valid_personnel_date(trimmed))
            return "Select a valid hiring date.";
        if (birth && trimmed < birth)
            return "Date hired cannot be before the date of birth.";
        if (
            valid_personnel_date(birth) &&
            (personnel_age(birth, trimmed) ?? -1) < minimum
        ) {
            return `Must be at least ${minimum} years old on the hiring date.`;
        }
    }
    return undefined;
}

const personal_fields = new Set<keyof PersonnelInput>([
    "f_name",
    "m_name",
    "l_name",
    "suffix",
    "date_of_birth",
    "sex",
    "blood_type",
]);
const steps = ["Personal information", "Work information", "Review"];

export default function PersonnelFormPage() {
    const { personnel_id } = useParams();
    return (
        <PersonnelEditor
            key={personnel_id ?? "new"}
            personnel_id={personnel_id}
        />
    );
}

function PersonnelEditor({ personnel_id }: { personnel_id?: string }) {
    const departments = useReferenceOptions("departments");
    const { rows, can_manage, save, employee_id } = usePersonnelDirectory();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const record = find_personnel_route_record(rows, personnel_id, employee_id);
    const initial = record?.employee;
    const lookups = usePersonnelLookups();
    const [errors, set_errors] = useState<
        Partial<Record<keyof PersonnelInput, string>>
    >({});
    const [save_error, set_save_error] = useState("");
    const [is_saving, set_is_saving] = useState(false);
    const [photo_file, set_photo_file] = useState<File | null>(null);
    const [photo_error, set_photo_error] = useState("");
    const [
        {
            step,
            fields,
            review_values,
            assignment_overrides,
            custom_department,
        },
        set_draft,
        { clear },
    ] = usePersistedForm(
        `personnel:${record?.id ?? personnel_id ?? "new"}`,
        {
            step: 0,
            fields: {} as Partial<Record<keyof PersonnelInput, string>>,
            review_values: null as PersonnelInput | null,
            assignment_overrides: null as AssignmentOverrides | null,
            custom_department: false,
        },
        { storage: "local" },
    );
    function set_step(step: number) {
        set_draft((current) => ({ ...current, step }));
    }
    const step_heading = useRef<HTMLHeadingElement>(null);
    const pending_invalid_field = useRef<string | null>(null);
    const saving = useRef(false);
    useEffect(() => {
        step_heading.current?.focus();
    }, [step]);
    useEffect(() => {
        const key = pending_invalid_field.current;
        if (!key) return;
        pending_invalid_field.current = null;
        document.getElementById(`personnel-field-${key}`)?.focus();
    }, [errors, step]);
    const destination = record
        ? `${personnel_profile_path(record, { employee_id, can_manage })}${params.size ? `?${params}` : ""}`
        : "/personnel";
    if (!can_manage) return <Navigate to="/403" replace />;
    if (personnel_id && !record)
        return (
            <Navigate
                to={`/personnel/${encodeURIComponent(personnel_id)}`}
                replace
            />
        );
    if (personnel_id && !record)
        return (
            <Navigate
                to={`/personnel/${encodeURIComponent(personnel_id)}`}
                replace
            />
        );

    function close() {
        clear();
        void navigate(destination, { replace: true });
    }

    function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving.current || !lookups.data) return;
        if (step === 2) {
            void confirm_save();
            return;
        }
        const form = event.currentTarget;
        const data = new FormData(form);
        const read = (key: keyof PersonnelInput) =>
            String(data.get(key) ?? "").trim();
        const values: PersonnelInput = {
            emp_number: record?.employee_number ?? "",
            work_email: read("work_email") || null,
            contact_number: read("contact_number") || null,
            f_name: read("f_name"),
            m_name: read("m_name") || null,
            l_name: read("l_name"),
            suffix: read("suffix") || null,
            date_of_birth: read("date_of_birth"),
            sex: read("sex") as PersonnelInput["sex"],
            date_hired: read("date_hired"),
            department: read("department"),
            base_UUID: read("base_UUID"),
            emp_status_UUID: read("emp_status_UUID"),
            position_UUID: read("position_UUID"),
            personnel_category_UUID: read("personnel_category_UUID"),
            record_status: read(
                "record_status",
            ) as PersonnelInput["record_status"],
            blood_type: read("blood_type") || null,
            photo: initial?.photo ?? fields.photo ?? null,
            supervisor_emp_UUID: read("supervisor_emp_UUID") || null,
        };
        const next_errors: typeof errors = {};
        for (const key of Object.keys(
            required_messages,
        ) as (keyof typeof required_messages)[]) {
            if (step === 0 && !personal_fields.has(key)) continue;
            const message = validate_personnel_field(
                key,
                values[key] ?? "",
                values.date_of_birth,
                age_minimum(
                    values.personnel_category_UUID,
                    values.position_UUID,
                ),
            );
            if (message) next_errors[key] = message;
        }

        if (step === 1) {
            for (const key of ["work_email", "contact_number"] as const) {
                const message = validate_personnel_field(
                    key,
                    values[key] ?? "",
                    values.date_of_birth,
                );
                if (message) next_errors[key] = message;
            }
        }
        set_errors(next_errors);
        set_save_error("");
        const invalid_keys = Object.keys(
            next_errors,
        ) as (keyof PersonnelInput)[];
        const first_error =
            invalid_keys.find((key) => personal_fields.has(key)) ??
            invalid_keys[0];
        if (first_error) {
            pending_invalid_field.current =
                first_error === "department" && custom_department
                    ? "department-custom"
                    : first_error;
            if (step !== 0 && personal_fields.has(first_error)) set_step(0);
            return;
        }
        if (step === 0 && photo_error) {
            document.getElementById("profile_photo")?.focus();
            return;
        }
        if (step === 0) {
            set_step(1);
            return;
        }
        set_draft((current) => ({
            ...current,
            step: 2,
            review_values: values,
        }));
    }

    async function confirm_save() {
        if (!review_values || saving.current) return;
        saving.current = true;
        set_is_saving(true);
        try {
            const save_values = {
                ...review_values,
                emp_number: record?.employee_number ?? "",
            };
            const id = photo_file
                ? await save(save_values, record?.id, photo_file)
                : await save(save_values, record?.id);
            clear();
            toast.success(record ? "Personnel updated." : "Personnel added.", {
                position: "top-right",
            });
            void navigate(
                record ? destination : `/personnel/${encodeURIComponent(id)}`,
                { replace: true },
            );
        } catch (cause) {
            set_save_error(
                cause instanceof Error
                    ? cause.message
                    : "Unable to save personnel. Your entries are kept.",
            );
        } finally {
            saving.current = false;
            set_is_saving(false);
        }
    }

    // Custom controls do not emit a native form change event. Keep the same
    // persisted draft and validation path for text, dates and selections.
    function age_minimum(category_id: string, position_id: string) {
        const category =
            lookups.data?.personnel_categories.find(
                (row) => row.personnel_category_UUID === category_id,
            )?.category_name ??
            (category_id === initial?.personnel_category_UUID
                ? record?.category
                : undefined);
        const position =
            lookups.data?.positions.find(
                (row) => row.position_UUID === position_id,
            )?.position_name ??
            (position_id === initial?.position_UUID
                ? record?.position
                : undefined);
        return minimum_personnel_age(category, position);
    }

    function current_minimum() {
        return age_minimum(
            fields.personnel_category_UUID ??
                initial?.personnel_category_UUID ??
                "",
            fields.position_UUID ?? initial?.position_UUID ?? "",
        );
    }

    function update_field(
        key: keyof PersonnelInput,
        value: string,
        custom?: boolean,
    ) {
        const updates: Partial<Record<keyof PersonnelInput, string>> = {
            [key]: value,
        };
        if (key === "position_UUID") {
            const selected = lookups.data?.positions.find(
                (row) => row.position_UUID === value,
            );
            const current = {
                department: fields.department ?? initial?.department ?? "",
                personnel_category_UUID:
                    fields.personnel_category_UUID ??
                    initial?.personnel_category_UUID ??
                    "",
            };
            // Old drafts predate override tracking. Treat their non-empty assignments as manual.
            const overrides = assignment_overrides ?? {
                department: Boolean(fields.department),
                personnel_category_UUID: Boolean(
                    fields.personnel_category_UUID,
                ),
            };
            Object.assign(
                updates,
                assignment_defaults(
                    selected,
                    overrides,
                    Boolean(record),
                    current,
                ),
            );
        }
        const birth = (
            updates.date_of_birth ??
            fields.date_of_birth ??
            initial?.date_of_birth ??
            ""
        ).slice(0, 10);
        const hired = (
            updates.date_hired ??
            fields.date_hired ??
            initial?.date_hired ??
            ""
        ).slice(0, 10);
        const minimum = age_minimum(
            updates.personnel_category_UUID ??
                fields.personnel_category_UUID ??
                initial?.personnel_category_UUID ??
                "",
            updates.position_UUID ??
                fields.position_UUID ??
                initial?.position_UUID ??
                "",
        );
        const date_dependency_changed =
            key === "date_of_birth" ||
            key === "personnel_category_UUID" ||
            key === "position_UUID";
        set_errors((current) => {
            const next = { ...current };
            for (const changed of Object.keys(
                updates,
            ) as (keyof PersonnelInput)[]) {
                if (current[changed])
                    next[changed] = validate_personnel_field(
                        changed,
                        updates[changed] ?? "",
                        birth,
                        minimum,
                    );
            }
            if (date_dependency_changed && current.date_of_birth)
                next.date_of_birth = validate_personnel_field(
                    "date_of_birth",
                    birth,
                    birth,
                    minimum,
                );
            if (date_dependency_changed && current.date_hired)
                next.date_hired = validate_personnel_field(
                    "date_hired",
                    hired,
                    birth,
                    minimum,
                );
            return next;
        });
        if (save_error) set_save_error("");
        set_draft((current) => ({
            ...current,
            fields: { ...current.fields, ...updates },
            assignment_overrides: {
                ...(current.assignment_overrides ?? {
                    department: Boolean(current.fields.department),
                    personnel_category_UUID: Boolean(
                        current.fields.personnel_category_UUID,
                    ),
                }),
                ...(key === "department" || key === "personnel_category_UUID"
                    ? {
                          [key]:
                              Boolean(value) ||
                              (key === "department" &&
                                  (custom ??
                                      Boolean(current.custom_department))),
                      }
                    : {}),
            },
            custom_department: custom ?? current.custom_department,
            review_values: null,
        }));
    }

    function department_field() {
        const selected = fields.department ?? initial?.department ?? "";
        const names = department_options(
            departments,
            custom_department ? "" : selected,
        );
        return (
            <div className="min-w-0 space-y-2">
                <FormField
                    id="personnel-field-department"
                    label="Department"
                    required
                    error={custom_department ? undefined : errors.department}
                >
                    {(props) => (
                        <StyledSelect
                            {...props}
                            name="department_choice"
                            value={
                                custom_department
                                    ? new_department_option
                                    : selected
                                      ? `department:${selected}`
                                      : ""
                            }
                            on_change={(value) => {
                                const custom = value === new_department_option;
                                update_field(
                                    "department",
                                    custom
                                        ? ""
                                        : value.slice("department:".length),
                                    custom,
                                );
                            }}
                            options={[
                                { value: "", label: "Select department" },
                                ...names.map((name) => ({
                                    value: `department:${name}`,
                                    label: name,
                                })),
                                {
                                    value: new_department_option,
                                    label: "+ Add new department",
                                },
                            ]}
                            placeholder="Select department"
                            disabled={is_saving}
                            className="aria-invalid:border-red-500"
                        />
                    )}
                </FormField>
                {custom_department ? (
                    <FormField
                        id="personnel-field-department-custom"
                        label="New department name"
                        required
                        error={errors.department}
                    >
                        {(props) => (
                            <input
                                {...props}
                                name="department"
                                maxLength={100}
                                required
                                value={selected}
                                placeholder={"e.g. Flight Operations"}
                                className={input_style}
                                onChange={(event) =>
                                    update_field(
                                        "department",
                                        event.currentTarget.value,
                                    )
                                }
                            />
                        )}
                    </FormField>
                ) : (
                    <input type="hidden" name="department" value={selected} />
                )}
            </div>
        );
    }

    function text_field(
        key: keyof PersonnelInput,
        label: string,
        type = "text",
        required = false,
        max_length = 100,
    ) {
        const age =
            key === "date_of_birth"
                ? personnel_age(
                      (
                          fields.date_of_birth ??
                          initial?.date_of_birth ??
                          ""
                      ).slice(0, 10),
                      personnel_today(),
                  )
                : null;
        const age_hint =
            age !== null && age >= 15 && age < 18
                ? "Non-hazardous work only; HR review needed."
                : undefined;
        return (
            <FormField
                id={`personnel-field-${key}`}
                label={label}
                required={required}
                error={errors[key]}
                hint={age_hint}
            >
                {(props) =>
                    type === "date" ? (
                        <StyledDatePicker
                            value_suffix={
                                age === null
                                    ? undefined
                                    : `(${age} ${age === 1 ? "year" : "years"} old)`
                            }
                            {...props}
                            name={key}
                            value={(fields[key] ?? initial?.[key] ?? "").slice(
                                0,
                                10,
                            )}
                            on_change={(value) => update_field(key, value)}
                            max_date={
                                key === "date_of_birth"
                                    ? latest_personnel_birth_date(
                                          personnel_today(),
                                          current_minimum(),
                                      )
                                    : undefined
                            }
                            show_today={key !== "date_of_birth"}
                            disabled={is_saving}
                            className={`aria-invalid:border-red-500 ${!is_saving && !(fields[key] ?? initial?.[key] ?? "").slice(0, 10) ? "text-slate-500!" : ""}`}
                        />
                    ) : (
                        <input
                            {...props}
                            name={key}
                            type={type}
                            maxLength={max_length}
                            required={required}
                            defaultValue={
                                fields[key] ??
                                (key === "work_email"
                                    ? record?.email
                                    : key === "contact_number"
                                      ? record?.phone
                                      : initial?.[key]) ??
                                ""
                            }
                            placeholder={text_placeholders[key]}
                            className={input_style}
                        />
                    )
                }
            </FormField>
        );
    }

    function select_field(
        key: keyof PersonnelInput,
        label: string,
        options: { id: string; name: string }[],
        required = false,
        fallback = "",
    ) {
        const selected =
            initial?.[key] ?? (key === "record_status" ? "Active" : "");
        const available =
            selected && !options.some((option) => option.id === selected)
                ? [...options, { id: selected, name: fallback || selected }]
                : options;
        const placeholder =
            key === "sex"
                ? "Select an option"
                : key === "supervisor_emp_UUID"
                  ? "Select supervisor"
                  : key === "base_UUID"
                    ? "Select base"
                    : key === "emp_status_UUID"
                      ? "Select status"
                      : required
                        ? `Select ${label.toLowerCase()}`
                        : "Not recorded";
        return (
            <FormField
                id={`personnel-field-${key}`}
                label={label}
                required={required}
                error={errors[key]}
            >
                {(props) => (
                    <StyledSelect
                        {...props}
                        name={key}
                        value={fields[key] ?? selected}
                        on_change={(value) => update_field(key, value)}
                        options={[
                            { value: "", label: placeholder },
                            ...available.map((option) => ({
                                value: option.id,
                                label: option.name,
                            })),
                        ]}
                        placeholder={placeholder}
                        disabled={is_saving}
                        className={`aria-invalid:border-red-500 ${!is_saving && !(fields[key] ?? selected) ? "text-slate-500!" : ""}`}
                    />
                )}
            </FormField>
        );
    }

    const options = lookups.data;
    const missing_options =
        options &&
        (!options.positions.length ||
            !options.bases.length ||
            !options.employment_statuses.length ||
            !options.personnel_categories.length);
    return (
        <FormDialog
            title={record ? "Edit personnel record" : "Add personnel record"}
            header_divider={false}
            soft_backdrop
            compact
            max_width="2xl"
            is_busy={is_saving}
            on_close={close}
        >
            {lookups.loading ? (
                <ScreenLoading compact label="Loading personnel options..." />
            ) : lookups.error ? (
                <div role="alert" className="space-y-3 p-5">
                    <p className="text-sm text-red-700">{lookups.error}</p>
                    <Button variant="secondary" onClick={lookups.reload}>
                        Try again
                    </Button>
                </div>
            ) : (
                options && (
                    <form
                        noValidate
                        onSubmit={submit}
                        onChange={(event) => {
                            const field = changedFormField(event);
                            if (
                                !field ||
                                field.name === "department_choice" ||
                                (field.name === "department" &&
                                    custom_department)
                            )
                                return;
                            if (field.name === "profile_photo") {
                                if (save_error) set_save_error("");
                                set_draft((current) => ({
                                    ...current,
                                    review_values: null,
                                }));
                                return;
                            }
                            update_field(
                                field.name as keyof PersonnelInput,
                                field.value,
                            );
                        }}
                    >
                        <div className="min-w-0 px-3 pb-3 sm:px-5">
                            <div
                                data-personnel-editor-card
                                className="min-w-0 rounded-lg border border-slate-200 bg-white"
                            >
                                <ol
                                    aria-label="Personnel entry steps"
                                    className="isolate grid grid-cols-3 gap-2 rounded-t-[7px] bg-slate-50 shadow-[0_3px_6px_-4px_rgba(15,23,42,0.32)] px-2 py-2.5 sm:gap-3 sm:px-3"
                                >
                                    {steps.map((label, index) => {
                                        const Indicator =
                                            index < step ? "button" : "div";
                                        return (
                                            <li
                                                key={label}
                                                aria-current={
                                                    index === step
                                                        ? "step"
                                                        : undefined
                                                }
                                                className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center after:absolute after:left-1/2 after:top-4 sm:after:top-[18px] after:z-0 after:h-px after:w-[calc(100%_+_0.5rem)] sm:after:w-[calc(100%_+_0.75rem)] after:bg-slate-300 after:content-[''] last:after:hidden"
                                            >
                                                <Indicator
                                                    className={`relative z-10 flex min-h-11 w-full min-w-0 flex-col items-center gap-1.5 rounded-md px-1 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] ${index < step ? "cursor-pointer hover:bg-slate-100" : ""}`}
                                                    {...(index < step
                                                        ? {
                                                              type: "button" as const,
                                                              disabled:
                                                                  is_saving,
                                                              onClick: () => {
                                                                  set_step(
                                                                      index,
                                                                  );
                                                                  set_save_error(
                                                                      "",
                                                                  );
                                                              },
                                                          }
                                                        : {})}
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className={`grid size-8 shrink-0 place-items-center rounded-full border text-base font-semibold sm:size-9 ${index === step ? "border-[#0b2238] bg-[#0b2238] text-white" : index < step ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-500"}`}
                                                    >
                                                        {index < step ? (
                                                            <Check
                                                                size={18}
                                                                strokeWidth={
                                                                    2.5
                                                                }
                                                                aria-hidden="true"
                                                            />
                                                        ) : (
                                                            index + 1
                                                        )}
                                                    </span>
                                                    <span
                                                        className={`text-xs leading-tight font-medium ${index === step ? "text-[#0b2238]" : "text-slate-500"}`}
                                                    >
                                                        {label}
                                                    </span>
                                                    {index < step && (
                                                        <span className="sr-only">
                                                            Completed
                                                        </span>
                                                    )}
                                                </Indicator>
                                            </li>
                                        );
                                    })}
                                </ol>
                                <div className="min-w-0 space-y-3 px-3 py-3 sm:px-4 sm:py-4">
                                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-1">
                                        <h3
                                            ref={step_heading}
                                            tabIndex={-1}
                                            className="text-base font-bold text-[#0b2238] focus:outline-none"
                                        >
                                            {step < 2 ? (
                                                <>
                                                    <span className="sr-only">{`Page ${step + 1} of 2: ${steps[step]}`}</span>
                                                    <span aria-hidden="true">
                                                        {steps[step]}
                                                    </span>
                                                </>
                                            ) : (
                                                "Review personnel entry"
                                            )}
                                        </h3>
                                        {step < 2 && (
                                            <p className="text-xs text-slate-500">
                                                <span className="text-red-700">
                                                    *
                                                </span>{" "}
                                                Required fields
                                            </p>
                                        )}
                                    </div>
                                    {missing_options && (
                                        <p
                                            role="alert"
                                            className="rounded-md bg-amber-50 p-3 text-sm text-amber-900"
                                        >
                                            Some personnel options are
                                            unavailable. A base, position,
                                            employment status, and category must
                                            exist before a record can be added.
                                        </p>
                                    )}
                                    {save_error && (
                                        <p
                                            role="alert"
                                            className="rounded-md bg-red-50 p-3 text-sm text-red-700"
                                        >
                                            {save_error} Your entries are kept.
                                        </p>
                                    )}
                                    <fieldset
                                        disabled={is_saving}
                                        hidden={step !== 0}
                                        className={`${step === 0 ? "grid" : "hidden"} min-w-0 gap-x-4 gap-y-2.5 sm:grid-cols-2`}
                                    >
                                        <legend className="sr-only">
                                            Personal information
                                        </legend>
                                        {text_field(
                                            "f_name",
                                            "First name",
                                            "text",
                                            true,
                                        )}
                                        {text_field("m_name", "Middle name")}
                                        {text_field(
                                            "l_name",
                                            "Last name",
                                            "text",
                                            true,
                                        )}
                                        {text_field(
                                            "suffix",
                                            "Suffix",
                                            "text",
                                            false,
                                            20,
                                        )}
                                        {text_field(
                                            "date_of_birth",
                                            "Date of birth",
                                            "date",
                                            true,
                                        )}
                                        {select_field(
                                            "sex",
                                            "Sex",
                                            ["Male", "Female"].map((name) => ({
                                                id: name,
                                                name,
                                            })),
                                            true,
                                        )}
                                        {select_field(
                                            "blood_type",
                                            "Blood type",
                                            [
                                                "A+",
                                                "A-",
                                                "B+",
                                                "B-",
                                                "AB+",
                                                "AB-",
                                                "O+",
                                                "O-",
                                            ].map((name) => ({
                                                id: name,
                                                name,
                                            })),
                                        )}
                                        <div className="sm:col-span-2 space-y-2 mt-1 border-t border-slate-200 pt-3">
                                            <p className="text-sm font-medium text-slate-800">
                                                Profile photo
                                            </p>
                                            <p
                                                id="profile_photo_help"
                                                className="text-xs text-slate-500"
                                            >
                                                JPG, PNG, WEBP, or GIF · Up to 5
                                                MB
                                            </p>
                                            <ImagePicker
                                                personnel_photo
                                                id="profile_photo"
                                                name="profile_photo"
                                                file={photo_file}
                                                current_url={api_asset_url(
                                                    initial?.photo ??
                                                        fields.photo,
                                                )}
                                                disabled={is_saving}
                                                allow_clear={Boolean(
                                                    photo_file,
                                                )}
                                                described_by={
                                                    photo_error
                                                        ? "profile_photo_help profile_photo_error"
                                                        : "profile_photo_help"
                                                }
                                                invalid={
                                                    photo_error
                                                        ? true
                                                        : undefined
                                                }
                                                on_select={(file) => {
                                                    const validation_error =
                                                        file
                                                            ? image_type_error(
                                                                  file,
                                                              )
                                                            : undefined;
                                                    set_photo_file(
                                                        validation_error
                                                            ? null
                                                            : file,
                                                    );
                                                    set_photo_error(
                                                        validation_error ?? "",
                                                    );
                                                }}
                                                on_clear={() => {
                                                    set_photo_file(null);
                                                    set_photo_error("");
                                                }}
                                            />
                                            {photo_error && (
                                                <p
                                                    id="profile_photo_error"
                                                    role="alert"
                                                    className="text-sm text-red-700"
                                                >
                                                    {photo_error}
                                                </p>
                                            )}
                                        </div>
                                    </fieldset>
                                    <fieldset
                                        disabled={is_saving}
                                        hidden={step !== 1}
                                        className={`${step === 1 ? "grid" : "hidden"} min-w-0 gap-x-4 gap-y-2.5 sm:grid-cols-2`}
                                    >
                                        <legend className="sr-only">
                                            Work information
                                        </legend>
                                        <section
                                            aria-label="Employment details"
                                            className="min-w-0 space-y-3 sm:col-span-2"
                                        >
                                            <h4 className="flex items-center gap-3 text-[13px] font-semibold text-slate-600 after:h-px after:flex-1 after:bg-slate-300 after:content-['']">
                                                Employment details
                                            </h4>
                                            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                                                <FormField
                                                    label="Employee ID"
                                                    id="personnel-field-emp_number"
                                                >
                                                    {(props) => (
                                                        <input
                                                            {...props}
                                                            readOnly
                                                            value={
                                                                record?.employee_number ??
                                                                "Auto-generated on save"
                                                            }
                                                            className={`${input_style} bg-slate-50! text-slate-600!`}
                                                        />
                                                    )}
                                                </FormField>
                                                {text_field(
                                                    "date_hired",
                                                    "Date hired",
                                                    "date",
                                                    true,
                                                )}
                                                {select_field(
                                                    "emp_status_UUID",
                                                    "Employment status",
                                                    options.employment_statuses.map(
                                                        (row) => ({
                                                            id: row.emp_status_UUID,
                                                            name: row.status_name,
                                                        }),
                                                    ),
                                                    true,
                                                    record?.employment_status,
                                                )}
                                                {select_field(
                                                    "record_status",
                                                    "Record status",
                                                    ["Active", "Inactive"].map(
                                                        (name) => ({
                                                            id: name,
                                                            name,
                                                        }),
                                                    ),
                                                    true,
                                                )}
                                            </div>
                                        </section>
                                        <section
                                            aria-label="Work assignment"
                                            className="min-w-0 space-y-3 sm:col-span-2 pt-4"
                                        >
                                            <h4 className="flex items-center gap-3 text-[13px] font-semibold text-slate-600 after:h-px after:flex-1 after:bg-slate-300 after:content-['']">
                                                Work assignment
                                            </h4>
                                            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                                                {select_field(
                                                    "position_UUID",
                                                    "Position",
                                                    options.positions.map(
                                                        (row) => ({
                                                            id: row.position_UUID,
                                                            name: row.position_name,
                                                        }),
                                                    ),
                                                    true,
                                                    record?.position,
                                                )}
                                                {department_field()}
                                                {select_field(
                                                    "personnel_category_UUID",
                                                    "Personnel category",
                                                    options.personnel_categories.map(
                                                        (row) => ({
                                                            id: row.personnel_category_UUID,
                                                            name: row.category_name,
                                                        }),
                                                    ),
                                                    true,
                                                    record?.category,
                                                )}
                                                {select_field(
                                                    "base_UUID",
                                                    "Assigned base",
                                                    options.bases.map(
                                                        (row) => ({
                                                            id: row.base_UUID,
                                                            name: row.base_name,
                                                        }),
                                                    ),
                                                    true,
                                                    record?.base,
                                                )}
                                                <div className="sm:col-span-2">
                                                    {select_field(
                                                        "supervisor_emp_UUID",
                                                        "Supervisor",
                                                        rows
                                                            .filter(
                                                                (row) =>
                                                                    row.id !==
                                                                        record?.id &&
                                                                    row.record_status ===
                                                                        "Active",
                                                            )
                                                            .map((row) => ({
                                                                id: row.id,
                                                                name: row.name,
                                                            })),
                                                        false,
                                                        rows.find(
                                                            (row) =>
                                                                row.id ===
                                                                initial?.supervisor_emp_UUID,
                                                        )?.name,
                                                    )}
                                                </div>
                                            </div>
                                        </section>
                                        <section
                                            aria-label="Contact details"
                                            className="min-w-0 space-y-3 sm:col-span-2 pt-4"
                                        >
                                            <h4 className="flex items-center gap-3 text-[13px] font-semibold text-slate-600 after:h-px after:flex-1 after:bg-slate-300 after:content-['']">
                                                Contact details
                                            </h4>
                                            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                                                {text_field(
                                                    "work_email",
                                                    "Work email",
                                                    "email",
                                                    false,
                                                    254,
                                                )}
                                                {text_field(
                                                    "contact_number",
                                                    "Contact number",
                                                    "tel",
                                                    false,
                                                    40,
                                                )}
                                            </div>
                                        </section>
                                    </fieldset>
                                    {step === 2 && review_values && (
                                        <div className="space-y-4">
                                            <p className="text-xs text-slate-600">
                                                Confirm the details below before
                                                saving the personnel record.
                                            </p>
                                            <section
                                                className="space-y-3"
                                                aria-label="Review personal information"
                                            >
                                                <h4 className="text-sm font-semibold text-[#0b2238]">
                                                    Personal information
                                                </h4>
                                                <ReviewDetails
                                                    surface
                                                    entries={[
                                                        {
                                                            id: "first",
                                                            label: "First name",
                                                            value: review_values.f_name,
                                                        },
                                                        {
                                                            id: "middle",
                                                            label: "Middle name",
                                                            value:
                                                                review_values.m_name ||
                                                                "Not recorded",
                                                        },
                                                        {
                                                            id: "last",
                                                            label: "Last name",
                                                            value: review_values.l_name,
                                                        },
                                                        {
                                                            id: "suffix",
                                                            label: "Suffix",
                                                            value:
                                                                review_values.suffix ||
                                                                "Not recorded",
                                                        },
                                                        {
                                                            id: "birth",
                                                            label: "Date of birth",
                                                            value: personnel_date(
                                                                review_values.date_of_birth,
                                                            ),
                                                        },
                                                        {
                                                            id: "sex",
                                                            label: "Sex",
                                                            value: review_values.sex,
                                                        },
                                                        {
                                                            id: "blood",
                                                            label: "Blood type",
                                                            value:
                                                                review_values.blood_type ||
                                                                "Not recorded",
                                                        },
                                                        {
                                                            id: "photo",
                                                            label: "Profile photo",
                                                            value: photo_file
                                                                ? photo_file.name
                                                                : review_values.photo
                                                                  ? "Current photo will be kept"
                                                                  : "No photo selected",
                                                        },
                                                    ]}
                                                />
                                            </section>
                                            <section
                                                className="space-y-3 border-t border-slate-200 pt-4"
                                                aria-label="Review work information"
                                            >
                                                <h4 className="text-sm font-semibold text-[#0b2238]">
                                                    Work information
                                                </h4>
                                                <div className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
                                                    <h5 className="border-b border-slate-200 pb-2 text-[13px] font-semibold text-[#0b2238]">
                                                        Employment details
                                                    </h5>
                                                    <ReviewDetails
                                                        entries={[
                                                            {
                                                                id: "number",
                                                                label: "Employee ID",
                                                                value:
                                                                    record?.employee_number ??
                                                                    "Auto-generated on save",
                                                            },
                                                            {
                                                                id: "hired",
                                                                label: "Date hired",
                                                                value: personnel_date(
                                                                    review_values.date_hired,
                                                                ),
                                                            },
                                                            {
                                                                id: "status",
                                                                label: "Employment status",
                                                                value:
                                                                    options.employment_statuses.find(
                                                                        (row) =>
                                                                            row.emp_status_UUID ===
                                                                            review_values.emp_status_UUID,
                                                                    )
                                                                        ?.status_name ||
                                                                    record?.employment_status ||
                                                                    "Not recorded",
                                                            },
                                                            {
                                                                id: "record",
                                                                label: "Record status",
                                                                value: review_values.record_status,
                                                            },
                                                        ]}
                                                    />
                                                </div>
                                                <div className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
                                                    <h5 className="border-b border-slate-200 pb-2 text-[13px] font-semibold text-[#0b2238]">
                                                        Work assignment
                                                    </h5>
                                                    <ReviewDetails
                                                        entries={[
                                                            {
                                                                id: "position",
                                                                label: "Position",
                                                                value:
                                                                    options.positions.find(
                                                                        (row) =>
                                                                            row.position_UUID ===
                                                                            review_values.position_UUID,
                                                                    )
                                                                        ?.position_name ||
                                                                    record?.position ||
                                                                    "Not recorded",
                                                            },
                                                            {
                                                                id: "department",
                                                                label: "Department",
                                                                value: review_values.department,
                                                            },
                                                            {
                                                                id: "category",
                                                                label: "Personnel category",
                                                                value:
                                                                    options.personnel_categories.find(
                                                                        (row) =>
                                                                            row.personnel_category_UUID ===
                                                                            review_values.personnel_category_UUID,
                                                                    )
                                                                        ?.category_name ||
                                                                    record?.category ||
                                                                    "Not recorded",
                                                            },
                                                            {
                                                                id: "base",
                                                                label: "Assigned base",
                                                                value:
                                                                    options.bases.find(
                                                                        (row) =>
                                                                            row.base_UUID ===
                                                                            review_values.base_UUID,
                                                                    )
                                                                        ?.base_name ||
                                                                    record?.base ||
                                                                    "Not recorded",
                                                            },
                                                            {
                                                                id: "supervisor",
                                                                label: "Supervisor",
                                                                value:
                                                                    rows.find(
                                                                        (row) =>
                                                                            row.id ===
                                                                            review_values.supervisor_emp_UUID,
                                                                    )?.name ||
                                                                    "Not recorded",
                                                            },
                                                        ]}
                                                    />
                                                </div>
                                                <div className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
                                                    <h5 className="border-b border-slate-200 pb-2 text-[13px] font-semibold text-[#0b2238]">
                                                        Contact details
                                                    </h5>
                                                    <ReviewDetails
                                                        entries={[
                                                            {
                                                                id: "email",
                                                                label: "Work email",
                                                                value:
                                                                    review_values.work_email ===
                                                                    undefined
                                                                        ? record?.email ||
                                                                          "Not recorded"
                                                                        : review_values.work_email ||
                                                                          "Not recorded",
                                                            },
                                                            {
                                                                id: "phone",
                                                                label: "Contact number",
                                                                value:
                                                                    review_values.contact_number ===
                                                                    undefined
                                                                        ? record?.phone ||
                                                                          "Not recorded"
                                                                        : review_values.contact_number ||
                                                                          "Not recorded",
                                                            },
                                                        ]}
                                                    />
                                                </div>
                                            </section>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                            <Button
                                variant="secondary"
                                className="mr-auto"
                                onClick={close}
                                disabled={is_saving}
                            >
                                Cancel
                            </Button>
                            {step > 0 && (
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        set_step(step - 1);
                                        set_save_error("");
                                    }}
                                    disabled={is_saving}
                                >
                                    Back
                                </Button>
                            )}
                            <Button
                                type="submit"
                                is_loading={is_saving}
                                disabled={Boolean(missing_options) && !record}
                                className="bg-[#0b2238]! hover:bg-[#193951]!"
                            >
                                {step === 0
                                    ? "Next"
                                    : step === 1
                                      ? "Review entry"
                                      : "Save personnel"}
                            </Button>
                        </div>
                    </form>
                )
            )}
        </FormDialog>
    );
}
