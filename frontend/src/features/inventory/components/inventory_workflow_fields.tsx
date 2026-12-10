import FormSelect from "../../../shared/components/ui/form_select";
import { useState } from "react";
import type { ReactNode } from "react";
import DatePicker from "../../../shared/components/forms/date_picker";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import { INVENTORY_PRIMARY_ACTION } from "../constants/inventory_constants";
import { INVENTORY_FORM_INPUT } from "../constants/inventory_form_constants";
import { MAX_LOCATION_QUANTITY } from "../constants/inventory_workflow_constants";

export function WorkflowInput({
    name,
    label,
    required = false,
    type = "text",
    default_value,
    placeholder,
    multiline = false,
    min = 1,
    rows = 2,
    unavailable = false,
    error,
}: {
    name: string;
    label: string;
    required?: boolean;
    type?: "text" | "number";
    default_value?: string | number;
    placeholder?: string;
    multiline?: boolean;
    min?: number;
    rows?: number;
    unavailable?: boolean;
    error?: string;
}) {
    return (
        <FormField
            label={label}
            required={required && !unavailable}
            error={error}
        >
            {(props) =>
                multiline ? (
                    <textarea
                        {...props}
                        name={name}
                        defaultValue={
                            unavailable ? "Unavailable" : default_value
                        }
                        placeholder={
                            placeholder ??
                            (unavailable
                                ? undefined
                                : ((
                                      {
                                          Reason: "e.g. Required for scheduled maintenance",
                                          Remarks:
                                              "e.g. Verified against the work order",
                                          Purpose:
                                              "e.g. Replacement during scheduled inspection",
                                          "Reason for rejection":
                                              "e.g. Requested quantity exceeds available stock",
                                          Recipient: "e.g. Juan Dela Cruz",
                                          "Work order / reference":
                                              "e.g. WO-2026-001",
                                          "Delivery reference":
                                              "e.g. DR-2026-001",
                                          "Supporting reference":
                                              "e.g. COUNT-2026-001",
                                      } as Record<string, string>
                                  )[label] ??
                                  (type === "number" ? "e.g. 10" : undefined)))
                        }
                        disabled={unavailable}
                        className={`${INVENTORY_FORM_INPUT} resize-y`}
                        maxLength={500}
                        rows={rows}
                    />
                ) : (
                    <input
                        {...props}
                        name={name}
                        type={unavailable ? "text" : type}
                        defaultValue={
                            unavailable ? "Unavailable" : default_value
                        }
                        placeholder={
                            placeholder ??
                            (unavailable
                                ? undefined
                                : ((
                                      {
                                          Reason: "e.g. Required for scheduled maintenance",
                                          Remarks:
                                              "e.g. Verified against the work order",
                                          Purpose:
                                              "e.g. Replacement during scheduled inspection",
                                          "Reason for rejection":
                                              "e.g. Requested quantity exceeds available stock",
                                          Recipient: "e.g. Juan Dela Cruz",
                                          "Work order / reference":
                                              "e.g. WO-2026-001",
                                          "Delivery reference":
                                              "e.g. DR-2026-001",
                                          "Supporting reference":
                                              "e.g. COUNT-2026-001",
                                      } as Record<string, string>
                                  )[label] ??
                                  (type === "number" ? "e.g. 10" : undefined)))
                        }
                        disabled={unavailable}
                        className={INVENTORY_FORM_INPUT}
                        maxLength={type === "text" ? 150 : undefined}
                        min={type === "number" ? min : undefined}
                        max={
                            type === "number"
                                ? MAX_LOCATION_QUANTITY
                                : undefined
                        }
                    />
                )
            }
        </FormField>
    );
}

export function WorkflowDateField({
    name,
    label,
    default_value,
    min_date,
    required = false,
    error,
    on_change,
}: {
    name: string;
    label: string;
    default_value: string;
    min_date?: string;
    required?: boolean;
    error?: string;
    on_change?: (value: string) => void;
}) {
    const [value, set_value] = useState(default_value);
    return (
        <FormField label={label} required={required} error={error}>
            {(props) => (
                <DatePicker
                    {...props}
                    name={name}
                    label={label}
                    value={value}
                    min_date={min_date}
                    clearable={!required}
                    className={INVENTORY_FORM_INPUT}
                    on_change={(date) => {
                        set_value(date);
                        on_change?.(date);
                    }}
                />
            )}
        </FormField>
    );
}

export function WorkflowSelect({
    label,
    required = false,
    name,
    default_value,
    value,
    on_change,
    error,
    children,
}: {
    label: string;
    required?: boolean;
    name?: string;
    default_value?: string;
    value?: string;
    on_change?: (value: string) => void;
    error?: string;
    children: ReactNode;
}) {
    return (
        <FormField label={label} required={required} error={error}>
            {(props) => (
                <div className="relative">
                    <FormSelect
                        {...props}
                        name={name}
                        defaultValue={default_value}
                        value={value}
                        onChange={
                            on_change &&
                            ((event) => on_change(event.currentTarget.value))
                        }
                        className={`${INVENTORY_FORM_INPUT} appearance-none pr-10`}
                    >
                        {children}
                    </FormSelect>
                </div>
            )}
        </FormField>
    );
}

export function WorkflowActions({
    on_cancel,
    cancel_label = "Cancel",
    label,
    type = "submit",
    on_confirm,
    tone = "primary",
    is_saving = false,
    disabled = false,
}: {
    on_cancel: () => void;
    cancel_label?: string;
    label: string;
    type?: "submit" | "button";
    on_confirm?: () => void;
    tone?: "primary" | "danger" | "success";
    is_saving?: boolean;
    disabled?: boolean;
}) {
    return (
        <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
            <Button
                variant="secondary"
                className={`cursor-pointer ${cancel_label === "Cancel" ? "mr-auto" : ""}`}
                onClick={on_cancel}
                disabled={is_saving}
            >
                {cancel_label}
            </Button>
            <Button
                type={type}
                variant={tone === "danger" ? "danger" : "primary"}
                className={`cursor-pointer ${tone === "primary" ? INVENTORY_PRIMARY_ACTION : tone === "success" ? "bg-emerald-700! hover:bg-emerald-800!" : ""}`}
                onClick={on_confirm}
                is_loading={is_saving}
                disabled={disabled}
            >
                {label}
            </Button>
        </div>
    );
}

export function WorkflowNotice({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {children}
        </p>
    );
}

export function WorkflowError({ message }: { message: string | null }) {
    if (!message) return null;
    return (
        <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
        >
            {message}
        </p>
    );
}
