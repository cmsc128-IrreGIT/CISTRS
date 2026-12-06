import { Check, FileText, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import StyledSelect from "../../../shared/components/ui/styled_select";
import StyledDatePicker from "../../../shared/components/ui/styled_date_picker";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import {
    document_file_types,
    document_kinds,
} from "../config/personnel_document_config";
import type {
    PersonnelDocumentDraft,
    PersonnelRecord,
    LookupItem,
} from "../types/personnel_types";
import {
    fetchLicenseTypes,
    fetchRenewalStatuses,
    fetchTrainingTypes,
    fetchTrainingProviders,
} from "../services/lookup_service";
import { personnel_date } from "../utils/personnel_records";

const field_style =
    "min-h-10 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-[#172b3a] hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] aria-invalid:border-red-500 placeholder:text-[#a8b5c7] placeholder:font-normal disabled:bg-slate-100";
const grid_style = "grid min-w-0 gap-3 sm:grid-cols-2";
const steps = ["Document details", "Validity & attachment", "Review"];
const detail_keys = [
    "name",
    "license_type_UUID",
    "license_number",
    "issuing_authority",
    "medical_class",
    "clinical_hospital",
    "training_type_UUID",
    "training_provider_UUID",
    "certificate_number",
    "personnel_id",
    "kind",
] as const;

type FieldKey = Exclude<
    keyof PersonnelDocumentDraft,
    "file" | "file_path" | "kind"
>;
type Errors = Partial<Record<FieldKey | "kind" | "file" | "server", string>>;

function local_today() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function initial_fields(
    person: PersonnelRecord,
    kind: PersonnelDocumentDraft["kind"],
): PersonnelDocumentDraft {
    return {
        personnel_id: person.id,
        kind,
        name: "",
        reference: "",
        issued: local_today(),
        expires: "",
        renewal_date: "",
        license_type_UUID: "",
        renewal_status_UUID: "",
        license_number: "",
        issuing_authority: "",
        medical_class: "",
        clinical_hospital: "",
        training_type_UUID: "",
        training_provider_UUID: "",
        certificate_number: "",
        date_completed: "",
    };
}

// Preserve the existing API fields and validation requirements for each kind.
// Only fields relevant to the selected document type are submitted.
function payload(fields: PersonnelDocumentDraft): PersonnelDocumentDraft {
    const {
        personnel_id,
        kind,
        name,
        reference,
        issued,
        expires,
        renewal_date,
        file,
    } = fields;
    const common = {
        personnel_id,
        kind,
        name: name.trim(),
        reference: reference.trim(),
        issued,
        expires,
        renewal_date,
        file,
    };
    if (kind === "License")
        return {
            ...common,
            license_type_UUID: fields.license_type_UUID,
            renewal_status_UUID: fields.renewal_status_UUID,
            license_number: fields.license_number?.trim(),
            issuing_authority: fields.issuing_authority?.trim(),
        };
    if (kind === "Medical")
        return {
            ...common,
            medical_class: fields.medical_class?.trim(),
            clinical_hospital: fields.clinical_hospital?.trim(),
        };
    if (kind === "Training")
        return {
            ...common,
            training_type_UUID: fields.training_type_UUID,
            training_provider_UUID: fields.training_provider_UUID,
            certificate_number: fields.certificate_number?.trim(),
            date_completed: fields.date_completed,
        };
    return common;
}

function validate(
    fields: PersonnelDocumentDraft,
    people: PersonnelRecord[],
): Errors {
    const d = payload(fields);
    const errors: Errors = {};
    if (!people.some((person) => person.id === d.personnel_id))
        errors.personnel_id = "Select personnel.";
    if (!document_kinds.some((kind) => kind === d.kind))
        errors.kind = "Select a document type.";
    if (!d.name) errors.name = "Enter the document name.";
    if (!d.issued) errors.issued = "Issue date is required.";
    if (d.issued && d.expires && d.expires < d.issued)
        errors.expires = "Expiry date must be on or after the issue date.";
    if (d.issued && d.renewal_date && d.renewal_date < d.issued)
        errors.renewal_date =
            "Renewal date must be on or after the issue date.";
    if (d.file && !document_file_types.includes(d.file.type))
        errors.file = "Choose a PDF, JPG, or PNG file.";
    if (d.kind === "License") {
        if (!d.license_type_UUID)
            errors.license_type_UUID = "Select a license type.";
        if (!d.renewal_status_UUID)
            errors.renewal_status_UUID = "Select a renewal status.";
        if (!d.license_number) errors.license_number = "Enter license number.";
        if (!d.issuing_authority)
            errors.issuing_authority = "Enter issuing authority.";
    }
    if (d.kind === "Medical") {
        if (!d.medical_class) errors.medical_class = "Enter medical class.";
        if (!d.clinical_hospital)
            errors.clinical_hospital = "Enter clinical hospital.";
    }
    if (d.kind === "Training") {
        if (!d.training_type_UUID)
            errors.training_type_UUID = "Select a training type.";
        if (!d.training_provider_UUID)
            errors.training_provider_UUID = "Select a training provider.";
        if (!d.certificate_number)
            errors.certificate_number = "Enter certificate number.";
        if (!d.date_completed) errors.date_completed = "Enter date completed.";
    }
    return errors;
}

function ReviewCard({
    title,
    entries,
}: {
    title: string;
    entries: [string, string | undefined][];
}) {
    return (
        <section className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
            <h4 className="text-sm font-semibold text-[#0b2238]">{title}</h4>
            <dl className="grid min-w-0 gap-x-5 gap-y-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
                {entries.map(([label, value]) => (
                    <div key={label} className="min-w-0 space-y-1">
                        <dt className="text-xs font-medium text-slate-500">
                            {label}
                        </dt>
                        <dd
                            className={`text-sm leading-5 [overflow-wrap:anywhere] ${!value || value === "Not recorded" || value === "No file selected" ? "font-normal text-slate-500" : "font-medium text-[#0b2238]"}`}
                        >
                            {value || "Not recorded"}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

export default function PersonnelDocumentDialog({
    person,
    people,
    kind,
    on_close,
    on_save,
}: {
    person: PersonnelRecord;
    people: PersonnelRecord[];
    kind?: PersonnelDocumentDraft["kind"];
    on_close: () => void;
    on_save: (draft: PersonnelDocumentDraft) => Promise<void>;
}) {
    const [fields, set_fields] = useState(() =>
        initial_fields(person, kind ?? "License"),
    );
    const [step, set_step] = useState(0);
    const [errors, set_errors] = useState<Errors>({});
    const [is_saving, set_is_saving] = useState(false);
    const saving = useRef(false);
    const step_heading = useRef<HTMLHeadingElement>(null);
    const file_input = useRef<HTMLInputElement>(null);
    const [license_types, set_license_types] = useState<LookupItem[]>([]);
    const [renewal_statuses, set_renewal_statuses] = useState<LookupItem[]>([]);
    const [training_types, set_training_types] = useState<LookupItem[]>([]);
    const [training_providers, set_training_providers] = useState<LookupItem[]>(
        [],
    );
    const [loading, set_loading] = useState(true);
    const [load_error, set_load_error] = useState<string | null>(null);
    const [attempt, set_attempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        async function loadLookups() {
            try {
                set_loading(true);
                set_load_error(null);
                const [
                    licenseTypes,
                    renewalStatuses,
                    trainingTypes,
                    trainingProviders,
                ] = await Promise.all([
                    fetchLicenseTypes(),
                    fetchRenewalStatuses(),
                    fetchTrainingTypes(),
                    fetchTrainingProviders(),
                ]);
                if (!cancelled) {
                    set_license_types(licenseTypes);
                    set_renewal_statuses(renewalStatuses);
                    set_training_types(trainingTypes);
                    set_training_providers(trainingProviders);
                }
            } catch {
                if (!cancelled)
                    set_load_error(
                        "Failed to load lookup data. Please try again.",
                    );
            } finally {
                if (!cancelled) set_loading(false);
            }
        }
        void loadLookups();
        return () => {
            cancelled = true;
        };
    }, [attempt]);

    useEffect(() => {
        if (!loading) step_heading.current?.focus();
    }, [step, loading]);

    function update_field(key: FieldKey, value: string) {
        set_fields((previous) => ({ ...previous, [key]: value }));
        set_errors((previous) => ({
            ...previous,
            [key]: undefined,
            server: undefined,
        }));
    }

    function change_kind(value: string) {
        const selected = document_kinds.find((option) => option === value);
        if (!selected) return;
        // Clear only kind-specific fields when switching types. Common details and file stay.
        set_fields((previous) => ({
            ...initial_fields(person, selected),
            personnel_id: previous.personnel_id,
            name: previous.name,
            reference: previous.reference,
            issued: previous.issued,
            expires: previous.expires,
            renewal_date: previous.renewal_date,
            file: previous.file,
        }));
        set_errors({});
    }

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving.current) return;
        const all_errors = validate(fields, people);
        const first_errors = Object.fromEntries(
            Object.entries(all_errors).filter(([key]) =>
                detail_keys.some((detail) => detail === key),
            ),
        );
        if (step === 0) {
            set_errors(first_errors);
            if (!Object.keys(first_errors).length) set_step(1);
            return;
        }
        set_errors(all_errors);
        if (Object.keys(first_errors).length) {
            set_step(0);
            return;
        }
        if (Object.keys(all_errors).length) {
            set_step(1);
            return;
        }
        if (step === 1) {
            set_step(2);
            return;
        }
        saving.current = true;
        set_is_saving(true);
        try {
            await on_save(payload(fields));
        } catch (err) {
            set_errors({
                server:
                    err instanceof Error
                        ? err.message
                        : "Failed to save document",
            });
        } finally {
            saving.current = false;
            set_is_saving(false);
        }
    }

    function text_field(
        key: FieldKey,
        label: string,
        placeholder: string,
        maxLength: number,
        required = false,
    ) {
        return (
            <FormField
                id={`document-field-${key}`}
                label={label}
                required={required}
                error={errors[key]}
            >
                {(props) => (
                    <input
                        {...props}
                        name={key}
                        value={fields[key] ?? ""}
                        onChange={(event) =>
                            update_field(key, event.target.value)
                        }
                        placeholder={placeholder}
                        maxLength={maxLength}
                        className={field_style}
                        disabled={is_saving}
                    />
                )}
            </FormField>
        );
    }

    function select_field(
        key: FieldKey | "kind",
        label: string,
        options: LookupItem[],
        placeholder: string,
        allow_empty = true,
    ) {
        return (
            <FormField
                id={`document-field-${key}`}
                label={label}
                required
                error={errors[key]}
            >
                {(props) => (
                    <StyledSelect
                        {...props}
                        name={key === "personnel_id" ? "personnel" : key}
                        value={fields[key] ?? ""}
                        on_change={(value) =>
                            key === "kind"
                                ? change_kind(value)
                                : update_field(key, value)
                        }
                        options={[
                            ...(allow_empty
                                ? [{ value: "", label: placeholder }]
                                : []),
                            ...options.map(({ id, name }) => ({
                                value: id,
                                label: name,
                            })),
                        ]}
                        placeholder={placeholder}
                        className={`aria-invalid:border-red-500 ${fields[key] ? "" : "text-slate-500!"}`}
                        disabled={is_saving}
                    />
                )}
            </FormField>
        );
    }

    function date_field(
        key: "issued" | "expires" | "renewal_date" | "date_completed",
        label: string,
        required = false,
        hint?: string,
    ) {
        return (
            <FormField
                id={`document-field-${key}`}
                label={label}
                required={required}
                error={errors[key]}
                hint={hint}
            >
                {(props) => (
                    <StyledDatePicker
                        {...props}
                        name={key}
                        value={fields[key] ?? ""}
                        on_change={(value) => update_field(key, value)}
                        disabled={is_saving}
                        className={`aria-invalid:border-red-500 ${fields[key] ? "" : "text-slate-500!"}`}
                    />
                )}
            </FormField>
        );
    }

    const selected_kind = fields.kind;
    const lookup_name = (options: LookupItem[], value?: string) =>
        options.find(({ id }) => id === value)?.name ?? value;
    const selected_person = people.find(({ id }) => id === fields.personnel_id);
    const detail_entries: [string, string | undefined][] = [
        [
            "Personnel",
            selected_person
                ? `${selected_person.name} · ${selected_person.employee_number}`
                : "Not recorded",
        ],
        ["Document type", selected_kind],
        ["Document name", fields.name.trim()],
        ["Reference number", fields.reference.trim()],
        ...(selected_kind === "License"
            ? ([
                  [
                      "License type",
                      lookup_name(license_types, fields.license_type_UUID),
                  ],
                  ["License number", fields.license_number?.trim()],
                  ["Issuing authority", fields.issuing_authority?.trim()],
              ] as [string, string | undefined][])
            : []),
        ...(selected_kind === "Training"
            ? ([
                  [
                      "Training type",
                      lookup_name(training_types, fields.training_type_UUID),
                  ],
                  [
                      "Training provider",
                      lookup_name(
                          training_providers,
                          fields.training_provider_UUID,
                      ),
                  ],
                  ["Certificate number", fields.certificate_number?.trim()],
              ] as [string, string | undefined][])
            : []),
        ...(selected_kind === "Medical"
            ? ([
                  ["Medical class", fields.medical_class?.trim()],
                  ["Clinical hospital", fields.clinical_hospital?.trim()],
              ] as [string, string | undefined][])
            : []),
    ];
    const validity_entries: [string, string | undefined][] = [
        ["Issue date", personnel_date(fields.issued)],
        ["Expiry date", personnel_date(fields.expires)],
        ["Renewal date", personnel_date(fields.renewal_date)],
        ...(selected_kind === "License"
            ? ([
                  [
                      "Renewal status",
                      lookup_name(renewal_statuses, fields.renewal_status_UUID),
                  ],
              ] as [string, string | undefined][])
            : []),
        ...(selected_kind === "Training"
            ? ([["Date completed", personnel_date(fields.date_completed)]] as [
                  string,
                  string | undefined,
              ][])
            : []),
    ];

    return (
        <FormDialog
            title="Add personnel document"
            header_divider={false}
            soft_backdrop
            compact
            max_width="2xl"
            is_busy={is_saving}
            on_close={on_close}
        >
            {loading ? (
                <ScreenLoading compact label="Loading document options..." />
            ) : load_error ? (
                <div role="alert" className="space-y-3 p-5">
                    <p className="text-sm text-red-700">{load_error}</p>
                    <Button
                        variant="secondary"
                        onClick={() => set_attempt((value) => value + 1)}
                    >
                        Try again
                    </Button>
                </div>
            ) : (
                <form noValidate onSubmit={submit}>
                    <div className="min-w-0 px-3 pb-3 sm:px-5">
                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white">
                            <ol
                                aria-label="Document entry steps"
                                className="isolate grid grid-cols-3 gap-2 rounded-t-[7px] bg-slate-50 px-2 py-2.5 shadow-[0_3px_6px_-4px_rgba(15,23,42,0.32)] sm:gap-3 sm:px-3"
                            >
                                {steps.map((label, index) => (
                                    <li
                                        key={label}
                                        aria-current={
                                            index === step ? "step" : undefined
                                        }
                                        className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center after:absolute after:left-1/2 after:top-4 after:z-0 after:h-px after:w-[calc(100%_+_0.5rem)] after:bg-slate-300 after:content-[''] last:after:hidden sm:after:top-[18px] sm:after:w-[calc(100%_+_0.75rem)]"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-full border text-base font-semibold sm:size-9 ${index === step ? "border-[#0b2238] bg-[#0b2238] text-white" : index < step ? "border-emerald-700 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-500"}`}
                                        >
                                            {index < step ? (
                                                <Check
                                                    size={18}
                                                    strokeWidth={2.5}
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
                                    </li>
                                ))}
                            </ol>
                            <div className="min-w-0 space-y-3 px-3 py-3 sm:px-4 sm:py-4">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-1">
                                    <h3
                                        ref={step_heading}
                                        tabIndex={-1}
                                        className="text-base font-bold text-[#0b2238] focus:outline-none"
                                    >
                                        {step === 2
                                            ? "Review document entry"
                                            : steps[step]}
                                    </h3>
                                    {step < 2 && (
                                        <p className="text-xs text-slate-500">
                                            <span className="text-red-700">
                                                *
                                            </span>{" "}
                                            indicates a required field.
                                        </p>
                                    )}
                                </div>
                                {step === 0 && (
                                    <div className="space-y-4">
                                        <div className={grid_style}>
                                            {select_field(
                                                "personnel_id",
                                                "Personnel",
                                                people.map(
                                                    ({
                                                        id,
                                                        name,
                                                        employee_number,
                                                    }) => ({
                                                        id,
                                                        name: `${name} · ${employee_number}`,
                                                    }),
                                                ),
                                                "Select personnel",
                                                false,
                                            )}
                                            {select_field(
                                                "kind",
                                                "Document type",
                                                document_kinds.map((value) => ({
                                                    id: value,
                                                    name: value,
                                                })),
                                                "Select document type",
                                                false,
                                            )}
                                            {text_field(
                                                "name",
                                                "Document name",
                                                "Enter document name",
                                                150,
                                                true,
                                            )}
                                            {text_field(
                                                "reference",
                                                "Reference number",
                                                "Optional",
                                                100,
                                            )}
                                        </div>
                                        {selected_kind !== "Company ID" &&
                                            selected_kind !== "Other" && (
                                                <section
                                                    className="min-w-0 space-y-3 pt-2"
                                                    aria-label={`${selected_kind} information`}
                                                >
                                                    <h4 className="flex items-center gap-3 text-[13px] font-semibold text-slate-600 after:h-px after:flex-1 after:bg-slate-300 after:content-['']">
                                                        {selected_kind}{" "}
                                                        information
                                                    </h4>
                                                    <div className={grid_style}>
                                                        {selected_kind ===
                                                            "License" && (
                                                            <>
                                                                {select_field(
                                                                    "license_type_UUID",
                                                                    "License type",
                                                                    license_types,
                                                                    "Select license type",
                                                                )}
                                                                {text_field(
                                                                    "license_number",
                                                                    "License number",
                                                                    "Enter license number",
                                                                    100,
                                                                    true,
                                                                )}
                                                                <div className="sm:col-span-2">
                                                                    {text_field(
                                                                        "issuing_authority",
                                                                        "Issuing authority",
                                                                        "Enter issuing authority",
                                                                        200,
                                                                        true,
                                                                    )}
                                                                </div>
                                                            </>
                                                        )}
                                                        {selected_kind ===
                                                            "Training" && (
                                                            <>
                                                                {select_field(
                                                                    "training_type_UUID",
                                                                    "Training type",
                                                                    training_types,
                                                                    "Select training type",
                                                                )}
                                                                {select_field(
                                                                    "training_provider_UUID",
                                                                    "Training provider",
                                                                    training_providers,
                                                                    "Select training provider",
                                                                )}
                                                                <div className="sm:col-span-2">
                                                                    {text_field(
                                                                        "certificate_number",
                                                                        "Certificate number",
                                                                        "Enter certificate number",
                                                                        100,
                                                                        true,
                                                                    )}
                                                                </div>
                                                            </>
                                                        )}
                                                        {selected_kind ===
                                                            "Medical" && (
                                                            <>
                                                                {text_field(
                                                                    "medical_class",
                                                                    "Medical class",
                                                                    "e.g. Class 1, Class 2",
                                                                    50,
                                                                    true,
                                                                )}
                                                                {text_field(
                                                                    "clinical_hospital",
                                                                    "Clinical hospital",
                                                                    "Enter clinical hospital",
                                                                    200,
                                                                    true,
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </section>
                                            )}
                                    </div>
                                )}
                                {step === 1 && (
                                    <div className="space-y-4">
                                        <section
                                            className="min-w-0 space-y-3"
                                            aria-label="Validity details"
                                        >
                                            <h4 className="flex items-center gap-3 text-[13px] font-semibold text-slate-600 after:h-px after:flex-1 after:bg-slate-300 after:content-['']">
                                                Validity details
                                            </h4>
                                            <div className={grid_style}>
                                                {date_field(
                                                    "issued",
                                                    "Issue date",
                                                    true,
                                                )}
                                                {date_field(
                                                    "expires",
                                                    "Expiry date",
                                                    false,
                                                    "Leave blank if there is no expiry date.",
                                                )}
                                                {date_field(
                                                    "renewal_date",
                                                    "Renewal date",
                                                    false,
                                                    "Leave blank if there is no renewal date.",
                                                )}
                                                {selected_kind === "License" &&
                                                    select_field(
                                                        "renewal_status_UUID",
                                                        "Renewal status",
                                                        renewal_statuses,
                                                        "Select renewal status",
                                                    )}
                                                {selected_kind === "Training" &&
                                                    date_field(
                                                        "date_completed",
                                                        "Date completed",
                                                        true,
                                                    )}
                                            </div>
                                        </section>
                                        <section
                                            className="min-w-0 space-y-3 pt-2"
                                            aria-label="Attachment"
                                        >
                                            <h4 className="flex items-center gap-3 text-[13px] font-semibold text-slate-600 after:h-px after:flex-1 after:bg-slate-300 after:content-['']">
                                                Attachment
                                            </h4>
                                            <FormField
                                                id="document-field-file"
                                                label="Credential file"
                                                hint="Optional. PDF, JPG, or PNG."
                                                error={errors.file}
                                            >
                                                {(props) => (
                                                    <div className="min-w-0 space-y-2">
                                                        <input
                                                            {...props}
                                                            ref={file_input}
                                                            name="file"
                                                            type="file"
                                                            accept={document_file_types.join(
                                                                ",",
                                                            )}
                                                            className="sr-only"
                                                            disabled={is_saving}
                                                            onChange={(
                                                                event,
                                                            ) => {
                                                                const file =
                                                                    event.target
                                                                        .files?.[0];
                                                                if (!file)
                                                                    return;
                                                                set_fields(
                                                                    (
                                                                        previous,
                                                                    ) => ({
                                                                        ...previous,
                                                                        file,
                                                                    }),
                                                                );
                                                                set_errors(
                                                                    (
                                                                        previous,
                                                                    ) => ({
                                                                        ...previous,
                                                                        file: undefined,
                                                                        server: undefined,
                                                                    }),
                                                                );
                                                            }}
                                                        />
                                                        <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
                                                            <FileText
                                                                size={20}
                                                                className="shrink-0 text-slate-500"
                                                                aria-hidden="true"
                                                            />
                                                            <div className="min-w-0 flex-1">
                                                                <p className="text-sm font-medium text-[#0b2238] [overflow-wrap:anywhere]">
                                                                    {fields.file
                                                                        ?.name ??
                                                                        "No file selected"}
                                                                </p>
                                                                <p className="text-xs text-slate-500">
                                                                    PDF, JPG or
                                                                    PNG
                                                                </p>
                                                            </div>
                                                            <Button
                                                                variant="secondary"
                                                                className="shrink-0 text-sm"
                                                                disabled={
                                                                    is_saving
                                                                }
                                                                onClick={() =>
                                                                    file_input.current?.click()
                                                                }
                                                            >
                                                                <Upload
                                                                    size={16}
                                                                    aria-hidden="true"
                                                                />
                                                                {fields.file
                                                                    ? "Replace file"
                                                                    : "Choose file"}
                                                            </Button>
                                                            {fields.file && (
                                                                <Button
                                                                    variant="secondary"
                                                                    className="shrink-0 text-sm text-red-700!"
                                                                    disabled={
                                                                        is_saving
                                                                    }
                                                                    onClick={() => {
                                                                        set_fields(
                                                                            (
                                                                                previous,
                                                                            ) => ({
                                                                                ...previous,
                                                                                file: undefined,
                                                                            }),
                                                                        );
                                                                        set_errors(
                                                                            (
                                                                                previous,
                                                                            ) => ({
                                                                                ...previous,
                                                                                file: undefined,
                                                                            }),
                                                                        );
                                                                        if (
                                                                            file_input.current
                                                                        )
                                                                            file_input.current.value =
                                                                                "";
                                                                    }}
                                                                >
                                                                    Remove file
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </FormField>
                                        </section>
                                    </div>
                                )}
                                {step === 2 && (
                                    <div className="space-y-3">
                                        <p className="text-xs text-slate-600">
                                            Confirm the details below before
                                            saving the personnel document.
                                        </p>
                                        <ReviewCard
                                            title="Document details"
                                            entries={detail_entries}
                                        />
                                        <ReviewCard
                                            title="Validity details"
                                            entries={validity_entries}
                                        />
                                        <ReviewCard
                                            title="Attachment"
                                            entries={[
                                                [
                                                    "Credential file",
                                                    fields.file?.name ??
                                                        "No file selected",
                                                ],
                                            ]}
                                        />
                                    </div>
                                )}
                                {errors.server && (
                                    <p
                                        role="alert"
                                        className="text-sm whitespace-pre-wrap text-red-700"
                                    >
                                        {errors.server}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                        <Button
                            variant="secondary"
                            className="mr-auto"
                            onClick={on_close}
                            disabled={is_saving}
                        >
                            Cancel
                        </Button>
                        {step > 0 && (
                            <Button
                                variant="secondary"
                                disabled={is_saving}
                                onClick={() => {
                                    set_step(step - 1);
                                    set_errors({});
                                }}
                            >
                                Back
                            </Button>
                        )}
                        <Button
                            type="submit"
                            is_loading={is_saving}
                            className="bg-[#0b2238]! hover:bg-[#193951]!"
                        >
                            {step === 0
                                ? "Next"
                                : step === 1
                                  ? "Review entry"
                                  : "Save document"}
                        </Button>
                    </div>
                </form>
            )}
        </FormDialog>
    );
}
