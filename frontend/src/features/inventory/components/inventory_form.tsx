import FormSelect from "../../../shared/components/ui/form_select";
import {
    changedFormField,
    usePersistedForm,
} from "../../../shared/hooks/use_persist_forms";
import { Check, ChevronDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { FormEvent, SubmitEvent } from "react";
import FormField from "../../../shared/components/forms/form_field";
import DatePicker from "../../../shared/components/forms/date_picker";
import ImagePicker from "../../../shared/components/forms/image_picker";
import { api_asset_url } from "../../../shared/api/uploads";
import { image_type_error } from "../../../shared/config/image_types";
import Button from "../../../shared/components/ui/button";
import { INVENTORY_PRIMARY_ACTION } from "../constants/inventory_constants";
import { INVENTORY_FORM_INPUT } from "../constants/inventory_form_constants";
import type {
    InitialStock,
    InventoryFormValues,
    InventoryItem,
    InventoryLookUps,
    InventoryStorageLocation,
} from "../types/inventory_types";

import InventoryOrganizationField from "./inventory_organization_field";
import { inventory_today } from "../utils/inventory_workflows";
import InventoryQuantityField from "./inventory_quantity_field";
import InventoryUnitField from "./inventory_unit_field";
import { uniqueReferenceNames } from "../../../shared/utils/reference_option_names";

const steps = ["Item & stock", "Additional information", "Review"];
type ReviewSection = { title: string; entries: [string, string][] };

const storage_area_help = "Storage areas are listed for the selected location.";

type FieldName =
    | Exclude<keyof InventoryFormValues, "description">
    | "initial_stock_location"
    | "initial_stock_area"
    | "initial_stock_quantity";
type FieldErrors = Partial<Record<FieldName, string>>;

type InventoryFormProps = {
    initial_values?: InventoryFormValues;
    item?: InventoryItem;
    locations: InventoryStorageLocation[];
    units?: string[];
    categories?: string[];
    lookups?: InventoryLookUps;
    on_submit: (
        values: InventoryFormValues,
        initial_stock?: InitialStock,
        photo?: File,
    ) => void | boolean | Promise<boolean>;
    on_cancel: () => void;
    discard_ref?: React.Ref<() => void>;
    is_saving?: boolean;
    save_error?: string | null;
};

export default function InventoryForm({
    initial_values,
    item,
    locations,
    units = [],
    categories = [],
    lookups,
    on_submit,
    on_cancel,
    discard_ref,
    is_saving = false,
    save_error,
}: InventoryFormProps) {
    const is_add = !initial_values;
    const [step, set_step] = useState(0);
    const [review, set_review] = useState<ReviewSection[]>([]);
    const step_heading = useRef<HTMLHeadingElement>(null);
    const previous_step = useRef(0);
    const pending_focus = useRef<HTMLElement | null>(null);
    const AdditionalDetails = is_add ? "div" : "details";
    const [errors, set_errors] = useState<FieldErrors>({});
    const [photo_file, set_photo_file] = useState<File | null>(null);
    const [photo_error, set_photo_error] = useState("");
    const [draft, set_draft, { clear }] = usePersistedForm<
        Record<string, string>
    >(`inventory:${item?.part_UUID ?? "new"}`, {});
    useImperativeHandle(discard_ref, () => clear);
    const category =
        draft.category ?? item?.category ?? initial_values?.category ?? "";
    const available_categories = uniqueReferenceNames([
        item?.category ?? initial_values?.category ?? "",
        ...categories,
    ]);
    const location_name = draft.initial_stock_location ?? "";
    const area_id = draft.initial_stock_area ?? "";
    function remember(name: string, value: string) {
        set_draft((current) => ({ ...current, [name]: value }));
    }
    const location_names = [
        ...new Set(locations.map((location) => location.location_name)),
    ];
    const areas = locations.filter(
        (location) => location.location_name === location_name,
    );
    const selected_area = areas.length === 1 ? areas[0].location_UUID : area_id;
    const save_alert = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (save_error) save_alert.current?.focus();
    }, [save_error]);

    useEffect(() => {
        if (!is_add || previous_step.current === step) return;
        previous_step.current = step;
        const focus = pending_focus.current ?? step_heading.current;
        pending_focus.current = null;
        focus?.focus();
    }, [is_add, step]);

    function clear_error(event: FormEvent<HTMLFormElement>) {
        const field = changedFormField(event);
        if (
            field &&
            field.name !== "photo" &&
            !field.name.startsWith("initial_stock_") &&
            field.name !== "unit_of_measure" &&
            field.name !== "min_stock_level"
        ) {
            remember(field.name, field.value);
        }
        if (!(
            field instanceof HTMLInputElement ||
            field instanceof HTMLSelectElement
        ))
            return;
        clear_field_error(field.name as FieldName, field.value);
    }

    function clear_field_error(name: FieldName, value: string) {
        set_errors((current) => {
            const reset_stock_errors =
                name === "initial_stock_quantity" && value === "0";
            const clear_area =
                reset_stock_errors || name === "initial_stock_location";
            if (!current[name] && !(clear_area && current.initial_stock_area))
                return current;
            const next = { ...current };
            delete next[name];
            if (clear_area) delete next.initial_stock_area;
            return next;
        });
    }

    async function handle_submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (is_saving) return;

        const form = event.currentTarget;
        const data = new FormData(form);
        const get_text = (name: string) => String(data.get(name) ?? "").trim();
        const next_errors: FieldErrors = {};
        const selected_photo_error = photo_file
            ? image_type_error(photo_file)
            : undefined;
        if (is_add && step !== 0 && (selected_photo_error || photo_error)) {
            if (selected_photo_error) set_photo_error(selected_photo_error);
            if (step !== 1) {
                pending_focus.current = document.getElementById("part_photo");
                set_step(1);
            } else {
                document.getElementById("part_photo")?.focus();
            }
            return;
        }
        if (!is_add) set_photo_error(selected_photo_error ?? "");
        if (selected_photo_error && !is_add) {
            document.getElementById("part_photo")?.focus();
            return;
        }

        const minimum = get_text("min_stock_level");
        const values: InventoryFormValues = {
            part_name: get_text("part_name"),
            part_number: get_text("part_number"),
            unit_of_measure: get_text("unit_of_measure"),
            min_stock_level: Number(minimum),
            description: get_text("description"),
            ...(category !== (item?.category ?? initial_values?.category ?? "")
                ? { category: category || null }
                : {}),
        };

        for (const name of ["expiry_date", "serial_number"] as const) {
            const value = get_text(name);
            if (value || item?.[name]) values[name] = value || null;
        }
        for (const name of ["supplier_UUIDs", "manufacturer_UUIDs"] as const) {
            if (!lookups) continue;
            const selected = data.getAll(name).map(String);
            if (selected.length || item?.[name]?.length)
                values[name] = selected;
        }

        if (!values.part_name) {
            next_errors.part_name =
                "Enter an item name. Spaces alone are not accepted.";
        }
        if (!values.part_number) {
            next_errors.part_number = "Enter a part number.";
        } else if (values.part_number.length > 50) {
            next_errors.part_number =
                "Part number must be at most 50 characters.";
        }
        if (!values.unit_of_measure) {
            next_errors.unit_of_measure = "Enter a unit of measure.";
        }
        if (
            !minimum ||
            !Number.isSafeInteger(values.min_stock_level) ||
            values.min_stock_level < 0
        ) {
            next_errors.min_stock_level = "Enter a whole number of 0 or more.";
        }

        const opening = get_text("initial_stock_quantity");
        const quantity = Number(opening);
        const location_UUID = get_text("initial_stock_area");
        if (!initial_values) {
            if (!areas.length) {
                next_errors.initial_stock_location = "Select a location.";
            }
            if (!opening || !Number.isSafeInteger(quantity) || quantity < 0) {
                next_errors.initial_stock_quantity =
                    "Enter a whole number of 0 or more.";
            } else if (
                quantity > 0 &&
                areas.length &&
                !areas.some((area) => area.location_UUID === location_UUID)
            ) {
                next_errors.initial_stock_area =
                    "Select a storage area for the opening quantity.";
            }
        }

        set_errors(next_errors);
        const first_invalid = Array.from(form.elements).find(
            (
                field,
            ): field is
                HTMLInputElement | HTMLSelectElement | HTMLButtonElement =>
                ((field instanceof HTMLInputElement &&
                    field.type !== "hidden") ||
                    field instanceof HTMLSelectElement ||
                    field instanceof HTMLButtonElement) &&
                Boolean(next_errors[field.name as FieldName]),
        );
        if (Object.keys(next_errors).length) {
            if (is_add && step !== 0) {
                pending_focus.current = first_invalid ?? null;
                set_step(0);
            } else {
                first_invalid?.focus();
            }
            return;
        }

        if (is_add && step === 0) {
            set_step(1);
            return;
        }
        if (is_add && step === 1) {
            const storage = areas.find(
                (area) => area.location_UUID === location_UUID,
            );
            const organization_names = (
                name: "supplier_UUIDs" | "manufacturer_UUIDs",
            ) => {
                const selected = data.getAll(name).map(String);
                const options =
                    name === "supplier_UUIDs"
                        ? lookups?.suppliers
                        : lookups?.manufacturers;
                return selected
                    .map(
                        (id) =>
                            options?.find(
                                (option) => option.organization_UUID === id,
                            )?.organization_name ?? "Selected organization",
                    )
                    .join(", ");
            };
            set_review([
                {
                    title: "Item information",
                    entries: [
                        ["Item name", values.part_name],
                        ["Category", category],
                        ["Part number", values.part_number],
                        ["Unit", values.unit_of_measure],
                    ],
                },
                {
                    title: "Stock & storage",
                    entries: [
                        ["Location", location_name],
                        ["Storage area", storage?.storage_area ?? ""],
                        ["Opening quantity", String(quantity)],
                        ["Minimum stock level", String(values.min_stock_level)],
                        ["Expiry date", get_text("expiry_date")],
                    ],
                },
                {
                    title: "Additional information",
                    entries: [
                        ["Item photo", photo_file?.name ?? ""],
                        ["Description", values.description ?? ""],
                        ["Serial number", get_text("serial_number")],
                        [
                            "Manufacturer",
                            organization_names("manufacturer_UUIDs"),
                        ],
                        ["Supplier", organization_names("supplier_UUIDs")],
                    ],
                },
            ]);
            set_step(2);
            return;
        }

        const opening_stock =
            !initial_values && quantity > 0
                ? { location_UUID, quantity }
                : undefined;
        const saved = photo_file
            ? await on_submit(values, opening_stock, photo_file)
            : await on_submit(values, opening_stock);
        if (saved !== false) clear();
    }

    return (
        <form onSubmit={handle_submit} onChange={clear_error} noValidate>
            {is_add && (
                <ol
                    aria-label="Inventory entry steps"
                    className="isolate grid grid-cols-3 gap-2 bg-slate-50 shadow-[0_3px_6px_-4px_rgba(15,23,42,0.32)] px-2 py-2.5 sm:gap-3 sm:px-3"
                >
                    {steps.map((label, index) => {
                        const Indicator = index < step ? "button" : "div";
                        return (
                            <li
                                key={label}
                                aria-current={
                                    index === step ? "step" : undefined
                                }
                                className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center after:absolute after:left-1/2 after:top-4 sm:after:top-[18px] after:z-0 after:h-px after:w-[calc(100%_+_0.5rem)] sm:after:w-[calc(100%_+_0.75rem)] after:bg-slate-300 after:content-[''] last:after:hidden"
                            >
                                <Indicator
                                    className={`relative z-10 flex min-h-11 w-full min-w-0 flex-col items-center gap-1.5 rounded-md px-1 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] ${index < step ? "cursor-pointer hover:bg-slate-100" : ""}`}
                                    {...(index < step
                                        ? {
                                              type: "button" as const,
                                              disabled: is_saving,
                                              onClick: () => set_step(index),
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
                                </Indicator>
                            </li>
                        );
                    })}
                </ol>
            )}
            <div className="space-y-4 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-1">
                    <h3
                        ref={step_heading}
                        tabIndex={-1}
                        className="text-base font-bold text-[#0b2238] focus:outline-none"
                    >
                        {!is_add
                            ? "Item & stock"
                            : step === 2
                              ? "Review inventory item"
                              : steps[step]}
                    </h3>
                    {(!is_add || step === 0) && (
                        <p
                            data-inventory-required-indicator
                            className="text-xs text-slate-500"
                        >
                            <span className="text-red-700">*</span> Required
                            fields
                        </p>
                    )}
                    {is_add && step === 1 && (
                        <span className="text-xs text-slate-500">Optional</span>
                    )}
                </div>
                {save_error && (
                    <div
                        ref={save_alert}
                        role="alert"
                        tabIndex={-1}
                        className="scroll-mt-20 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
                    >
                        <p>
                            Item could not be saved. Your entries are kept. Try
                            again.
                        </p>
                        <p className="mt-1 text-xs">{save_error}</p>
                    </div>
                )}
                <fieldset
                    disabled={is_saving}
                    hidden={is_add && step !== 0}
                    className={is_add && step !== 0 ? "hidden" : "min-w-0"}
                >
                    <legend className="sr-only">Item &amp; stock</legend>
                    <div className="grid gap-x-3 gap-y-3 sm:grid-cols-2 sm:[&>div>div:first-child]:min-h-6">
                        <FormField
                            id="part_name"
                            label="Item name"
                            required
                            error={errors.part_name}
                        >
                            {(props) => (
                                <input
                                    {...props}
                                    name="part_name"
                                    placeholder={"e.g. Brake pad set"}
                                    maxLength={150}
                                    defaultValue={
                                        draft.part_name ??
                                        initial_values?.part_name ??
                                        ""
                                    }
                                    className={INVENTORY_FORM_INPUT}
                                />
                            )}
                        </FormField>
                        <FormField
                            id="category"
                            label="Category"
                            help="Manage available categories in System Management → Reference data."
                        >
                            {(props) => (
                                <FormSelect
                                    {...props}
                                    name="category"
                                    value={category}
                                    onChange={(event) =>
                                        remember(
                                            "category",
                                            event.currentTarget.value,
                                        )
                                    }
                                    className={INVENTORY_FORM_INPUT}
                                >
                                    <option value="">Not recorded</option>
                                    {available_categories.map((name) => (
                                        <option key={name} value={name}>
                                            {name}
                                        </option>
                                    ))}
                                </FormSelect>
                            )}
                        </FormField>
                        <FormField
                            id="part_number"
                            label="Part number"
                            required
                            help="Use the unique part number that identifies this item."
                            error={errors.part_number}
                        >
                            {(props) => (
                                <input
                                    {...props}
                                    name="part_number"
                                    placeholder={"e.g. P/N 12345-01"}
                                    maxLength={50}
                                    defaultValue={
                                        draft.part_number ??
                                        initial_values?.part_number ??
                                        ""
                                    }
                                    className={INVENTORY_FORM_INPUT}
                                />
                            )}
                        </FormField>
                        <InventoryUnitField
                            initial_unit={
                                draft.unit_of_measure ??
                                initial_values?.unit_of_measure
                            }
                            units={units}
                            error={errors.unit_of_measure}
                            on_value_change={(value) => {
                                remember("unit_of_measure", value);
                                clear_field_error("unit_of_measure", value);
                            }}
                        />
                        {initial_values ? (
                            <>
                                <UnavailableField
                                    label="Location"
                                    value={item?.locations
                                        .map(
                                            ({ location_name }) =>
                                                location_name,
                                        )
                                        .join(", ")}
                                />
                                <UnavailableField
                                    label="Storage area"
                                    help={storage_area_help}
                                    value={item?.locations
                                        .map(
                                            ({ storage_area }) =>
                                                storage_area || "—",
                                        )
                                        .join(", ")}
                                />
                                <UnavailableField
                                    label="Current quantity"
                                    value={item && String(item.total_quantity)}
                                />
                            </>
                        ) : (
                            <>
                                <FormField
                                    id="initial_stock_location"
                                    label="Location"
                                    required
                                    error={errors.initial_stock_location}
                                >
                                    {(props) => (
                                        <FormSelect
                                            {...props}
                                            name="initial_stock_location"
                                            value={location_name}
                                            onChange={(event) => {
                                                const value =
                                                    event.currentTarget.value;
                                                set_draft((current) => ({
                                                    ...current,
                                                    initial_stock_location:
                                                        value,
                                                    initial_stock_area: "",
                                                }));
                                            }}
                                            className={INVENTORY_FORM_INPUT}
                                        >
                                            <option value="">
                                                Select a location
                                            </option>
                                            {location_names.map((name) => (
                                                <option key={name} value={name}>
                                                    {name}
                                                </option>
                                            ))}
                                        </FormSelect>
                                    )}
                                </FormField>
                                <FormField
                                    id="initial_stock_area"
                                    label="Storage area"
                                    help={storage_area_help}
                                    error={errors.initial_stock_area}
                                >
                                    {(props) => (
                                        <FormSelect
                                            {...props}
                                            name="initial_stock_area"
                                            value={selected_area}
                                            onChange={(event) =>
                                                remember(
                                                    "initial_stock_area",
                                                    event.currentTarget.value,
                                                )
                                            }
                                            disabled={!areas.length}
                                            className={INVENTORY_FORM_INPUT}
                                        >
                                            <option value="">
                                                {areas.length
                                                    ? "Select a storage area"
                                                    : "Select a location first"}
                                            </option>
                                            {areas.map(
                                                ({
                                                    location_UUID,
                                                    storage_area,
                                                }) => (
                                                    <option
                                                        key={location_UUID}
                                                        value={location_UUID}
                                                    >
                                                        {storage_area ||
                                                            "No storage area recorded"}
                                                    </option>
                                                ),
                                            )}
                                        </FormSelect>
                                    )}
                                </FormField>
                                <InventoryQuantityField
                                    name="initial_stock_quantity"
                                    label="Opening quantity"
                                    help="Enter the starting quantity at the selected location. Use 0 to add the item without stock."
                                    default_value={
                                        draft.initial_stock_quantity ?? 0
                                    }
                                    error={errors.initial_stock_quantity}
                                    on_value_change={(value) => {
                                        remember(
                                            "initial_stock_quantity",
                                            value,
                                        );
                                        clear_field_error(
                                            "initial_stock_quantity",
                                            value,
                                        );
                                    }}
                                />
                            </>
                        )}
                        <InventoryQuantityField
                            name="min_stock_level"
                            label="Minimum stock level"
                            help="The item is marked Low stock when its total quantity falls below this number."
                            default_value={
                                draft.min_stock_level ??
                                initial_values?.min_stock_level ??
                                0
                            }
                            error={errors.min_stock_level}
                            on_value_change={(value) => {
                                remember("min_stock_level", value);
                                clear_field_error("min_stock_level", value);
                            }}
                        />
                        <FormField label="Expiry date">
                            {(props) => (
                                <DatePicker
                                    {...props}
                                    name="expiry_date"
                                    label="Expiry date"
                                    value={
                                        draft.expiry_date ??
                                        item?.expiry_date?.slice(0, 10) ??
                                        ""
                                    }
                                    min_date={inventory_today()}
                                    clearable
                                    on_change={(value) =>
                                        remember("expiry_date", value)
                                    }
                                    className={INVENTORY_FORM_INPUT}
                                />
                            )}
                        </FormField>
                    </div>
                </fieldset>

                <div
                    hidden={is_add && step !== 1}
                    className={is_add && step !== 1 ? "hidden" : "space-y-4"}
                >
                    <fieldset disabled={is_saving} className="min-w-0">
                        <legend className="mb-2 text-sm font-semibold text-[#0b2238]">
                            Item photo
                        </legend>
                        <p
                            id="part_photo_help"
                            className="mb-2 text-xs leading-relaxed text-slate-500"
                        >
                            JPG, PNG, WEBP, or GIF · Up to 5 MB
                        </p>
                        <ImagePicker
                            id="part_photo"
                            item_photo
                            name="photo"
                            file={photo_file}
                            current_url={api_asset_url(item?.photo_url)}
                            disabled={is_saving}
                            allow_clear={Boolean(photo_file)}
                            described_by={
                                photo_error
                                    ? "part_photo_help part_photo_error"
                                    : "part_photo_help"
                            }
                            invalid={photo_error ? true : undefined}
                            on_select={(file) => {
                                const validation_error = file
                                    ? image_type_error(file)
                                    : undefined;
                                set_photo_file(validation_error ? null : file);
                                set_photo_error(validation_error ?? "");
                            }}
                            on_clear={() => {
                                set_photo_file(null);
                                set_photo_error("");
                            }}
                        />
                        {photo_error && (
                            <p
                                id="part_photo_error"
                                role="alert"
                                className="mt-1 text-sm text-red-700"
                            >
                                {photo_error}
                                {is_add && (
                                    <button
                                        type="button"
                                        className="ml-2 underline"
                                        disabled={is_saving}
                                        onClick={() => set_photo_error("")}
                                    >
                                        Continue without photo
                                    </button>
                                )}
                            </p>
                        )}
                    </fieldset>

                    <AdditionalDetails className="group border-t border-slate-200">
                        {!is_add && (
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded text-sm font-semibold text-[#0b2238] focus-visible:outline-2 focus-visible:outline-[#1d4ed8] [&::-webkit-details-marker]:hidden">
                                Additional information
                                <ChevronDown
                                    size={16}
                                    className="group-open:rotate-180"
                                    aria-hidden="true"
                                />
                            </summary>
                        )}
                        <fieldset
                            disabled={is_saving}
                            className={`grid min-w-0 gap-3 pb-2 sm:grid-cols-2 ${is_add ? "pt-3" : ""}`}
                        >
                            <legend className="sr-only">
                                Additional information
                            </legend>
                            <div className="sm:col-span-2">
                                <FormField id="description" label="Description">
                                    {(props) => (
                                        <textarea
                                            {...props}
                                            name="description"
                                            placeholder={
                                                "e.g. Replacement part for scheduled maintenance"
                                            }
                                            maxLength={500}
                                            rows={2}
                                            defaultValue={
                                                draft.description ??
                                                initial_values?.description ??
                                                ""
                                            }
                                            className={INVENTORY_FORM_INPUT}
                                        />
                                    )}
                                </FormField>
                            </div>
                            <FormField label="Serial number">
                                {(props) => (
                                    <input
                                        {...props}
                                        placeholder={"e.g. SN-004821"}
                                        name="serial_number"
                                        type="text"
                                        maxLength={100}
                                        defaultValue={
                                            draft.serial_number ??
                                            item?.serial_number ??
                                            ""
                                        }
                                        className={INVENTORY_FORM_INPUT}
                                    />
                                )}
                            </FormField>
                            {lookups ? (
                                <InventoryOrganizationField
                                    label="Manufacturer"
                                    name="manufacturer_UUIDs"
                                    options={lookups.manufacturers}
                                    selected={
                                        draft.manufacturer_UUIDs
                                            ? (JSON.parse(
                                                  draft.manufacturer_UUIDs,
                                              ) as string[])
                                            : (item?.manufacturer_UUIDs ?? [])
                                    }
                                    on_selection_change={(selected) =>
                                        remember(
                                            "manufacturer_UUIDs",
                                            JSON.stringify(selected),
                                        )
                                    }
                                />
                            ) : (
                                <UnavailableField
                                    label="Manufacturer"
                                    value={item?.manufacturers.join(", ")}
                                />
                            )}
                            {lookups ? (
                                <InventoryOrganizationField
                                    label="Supplier"
                                    name="supplier_UUIDs"
                                    options={lookups.suppliers}
                                    selected={
                                        draft.supplier_UUIDs
                                            ? (JSON.parse(
                                                  draft.supplier_UUIDs,
                                              ) as string[])
                                            : (item?.supplier_UUIDs ?? [])
                                    }
                                    on_selection_change={(selected) =>
                                        remember(
                                            "supplier_UUIDs",
                                            JSON.stringify(selected),
                                        )
                                    }
                                />
                            ) : (
                                <UnavailableField
                                    label="Supplier"
                                    value={item?.suppliers.join(", ")}
                                />
                            )}
                        </fieldset>
                    </AdditionalDetails>
                </div>
                {is_add && step === 2 && (
                    <div className="space-y-4">
                        <p className="text-xs text-slate-600">
                            Confirm the details below before saving the
                            inventory item.
                        </p>
                        {review.map((section) => (
                            <section
                                key={section.title}
                                aria-label={`Review ${section.title.toLowerCase()}`}
                                className="space-y-2"
                            >
                                <h4 className="text-sm font-semibold text-[#0b2238]">
                                    {section.title}
                                </h4>
                                <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 sm:p-4">
                                    {section.entries.map(([label, value]) => (
                                        <div key={label} className="min-w-0">
                                            <dt className="text-xs text-slate-600">
                                                {label}
                                            </dt>
                                            <dd
                                                className={`mt-1 break-words text-sm ${value ? "font-medium text-[#0b2238]" : "text-slate-500"}`}
                                            >
                                                {value || "Not recorded"}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </section>
                        ))}
                    </div>
                )}
            </div>

            <div className="sticky bottom-0 z-10 flex justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                <Button
                    variant="secondary"
                    className="mr-auto"
                    onClick={() => {
                        clear();
                        on_cancel();
                    }}
                    disabled={is_saving}
                >
                    Cancel
                </Button>
                {is_add && step > 0 && (
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => set_step(step - 1)}
                        disabled={is_saving}
                    >
                        Back
                    </Button>
                )}
                <Button
                    type="submit"
                    is_loading={is_saving}
                    className={`min-w-24 ${INVENTORY_PRIMARY_ACTION}`}
                >
                    {!is_add
                        ? "Save"
                        : step === 0
                          ? "Next"
                          : step === 1
                            ? "Review entry"
                            : "Save item"}
                </Button>
            </div>
        </form>
    );
}

function UnavailableField({
    label,
    value,
    help,
    icon: Icon,
}: {
    label: string;
    value?: string | null;
    help?: string;
    icon?: LucideIcon;
}) {
    return (
        <FormField label={label} help={help}>
            {(props) => (
                <div className="relative">
                    <input
                        {...props}
                        value={value || "Unavailable"}
                        disabled
                        className={`${INVENTORY_FORM_INPUT}${Icon ? " pr-10" : ""}`}
                    />
                    {Icon && (
                        <Icon
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500"
                        />
                    )}
                </div>
            )}
        </FormField>
    );
}
