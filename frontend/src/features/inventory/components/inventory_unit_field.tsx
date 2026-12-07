import { inventoryUnitKey } from "../../../shared/utils/inventory_unit_names";
import { uniqueReferenceNames } from "../../../shared/utils/reference_option_names";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import FormField from "../../../shared/components/forms/form_field";
import { INVENTORY_FORM_INPUT } from "../constants/inventory_form_constants";

const field_name = "unit_of_measure";

export default function InventoryUnitField({
    initial_unit = "",
    units,
    error,
    on_value_change,
}: {
    initial_unit?: string;
    units: string[];
    error?: string;
    on_value_change: (value: string) => void;
}) {
    const [unit, set_unit] = useState(initial_unit);
    const [open, set_open] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const options = uniqueReferenceNames(
        [initial_unit, ...units],
        inventoryUnitKey,
    );

    useEffect(() => {
        if (!open) return;
        function close_outside(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !root.current?.contains(event.target)
            ) {
                set_open(false);
            }
        }
        document.addEventListener("pointerdown", close_outside);
        return () => document.removeEventListener("pointerdown", close_outside);
    }, [open]);

    function select(value: string) {
        set_unit(value);
        set_open(false);
        on_value_change(value);
        trigger.current?.focus();
    }

    return (
        <FormField
            id={field_name}
            label="Unit"
            required
            help="Select an approved inventory unit. New units can be created in Settings."
            error={error}
        >
            {({
                id,
                "aria-describedby": described_by,
                "aria-invalid": invalid,
            }) => {
                const options_id = `${id}_options`;
                return (
                    <div
                        ref={root}
                        onBlur={(event) => {
                            if (
                                event.relatedTarget &&
                                !event.currentTarget.contains(
                                    event.relatedTarget,
                                )
                            ) {
                                set_open(false);
                            }
                        }}
                        onKeyDown={(event) => {
                            if (!open || event.key !== "Escape") return;
                            event.preventDefault();
                            event.stopPropagation();
                            set_open(false);
                            trigger.current?.focus();
                        }}
                    >
                        <div className="relative">
                            <button
                                ref={trigger}
                                id={id}
                                name={field_name}
                                type="button"
                                aria-expanded={open}
                                aria-controls={options_id}
                                aria-describedby={described_by}
                                aria-invalid={invalid}
                                onClick={(event) => {
                                    event.currentTarget.focus();
                                    set_open(!open);
                                }}
                                className={`${INVENTORY_FORM_INPUT} flex items-center justify-between gap-2 pr-3.5 text-left`}
                            >
                                <span
                                    className={`min-w-0 wrap-anywhere ${unit ? "" : "text-slate-500"}`}
                                >
                                    {unit || "Select a unit"}
                                </span>
                                <ChevronDown
                                    size={16}
                                    aria-hidden="true"
                                    className="shrink-0 text-slate-500"
                                />
                            </button>
                            <div
                                id={options_id}
                                role="group"
                                aria-label="Unit options"
                                hidden={!open}
                                className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg"
                            >
                                {options.map((option) => (
                                    <button
                                        key={option}
                                        type="button"
                                        aria-pressed={unit === option}
                                        onClick={() => select(option)}
                                        className="block min-h-9 w-full wrap-anywhere rounded px-2 text-left text-sm text-[#0b2238] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] aria-pressed:bg-slate-100"
                                    >
                                        {option}
                                    </button>
                                ))}
                                {!options.length && (
                                    <p className="p-2 text-sm text-slate-500">
                                        No approved units available. Ask an
                                        administrator to manage units in
                                        Settings.
                                    </p>
                                )}
                            </div>
                        </div>
                        <input type="hidden" name={field_name} value={unit} />
                    </div>
                );
            }}
        </FormField>
    );
}
