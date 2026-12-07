import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import FormField from "../../../shared/components/forms/form_field";
import { INVENTORY_FORM_INPUT } from "../constants/inventory_form_constants";
import type { InventoryLookUps } from "../types/inventory_types";

export default function InventoryOrganizationField({
    name,
    label,
    options,
    selected,
    on_selection_change,
}: {
    name: string;
    label: string;
    options: InventoryLookUps["suppliers"];
    selected: string[];
    on_selection_change: (selected: string[]) => void;
}) {
    const options_id = useId();
    const [open, set_open] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const summary = options
        .filter((option) => selected.includes(option.organization_UUID))
        .map((option) => option.organization_name)
        .join(", ");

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

    return (
        <FormField label={label}>
            {({ id }) => (
                <div
                    ref={root}
                    className="relative"
                    onBlur={(event) => {
                        if (
                            event.relatedTarget &&
                            !event.currentTarget.contains(event.relatedTarget)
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
                    {selected.map((value) => (
                        <input
                            key={value}
                            type="hidden"
                            name={name}
                            value={value}
                        />
                    ))}
                    <button
                        ref={trigger}
                        id={id}
                        type="button"
                        aria-expanded={open}
                        aria-controls={options_id}
                        onClick={() => set_open(!open)}
                        className={`${INVENTORY_FORM_INPUT} flex items-center justify-between gap-2 pr-3.5 text-left`}
                    >
                        <span
                            className={`min-w-0 truncate ${summary ? "" : "text-slate-500"}`}
                        >
                            {summary ||
                                (selected.length
                                    ? `${selected.length} selected`
                                    : `Select ${label.toLowerCase()}`)}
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
                        aria-label={`${label} options`}
                        hidden={!open}
                        className="absolute inset-x-0 bottom-full z-20 mb-1 max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg"
                    >
                        {!options.length && (
                            <p className="px-2 py-1.5 text-sm text-slate-500">
                                No options available
                            </p>
                        )}
                        {options.map(
                            ({
                                organization_UUID: value,
                                organization_name,
                            }) => (
                                <label
                                    key={value}
                                    className="flex min-h-9 cursor-pointer items-center gap-2 rounded px-2 text-sm text-[#0b2238] hover:bg-slate-100"
                                >
                                    <input
                                        type="checkbox"
                                        checked={selected.includes(value)}
                                        onChange={(event) =>
                                            on_selection_change(
                                                event.currentTarget.checked
                                                    ? [...selected, value]
                                                    : selected.filter(
                                                          (id) => id !== value,
                                                      ),
                                            )
                                        }
                                        className="accent-[#1d4ed8]"
                                    />
                                    <span className="wrap-anywhere">
                                        {organization_name}
                                    </span>
                                </label>
                            ),
                        )}
                    </div>
                </div>
            )}
        </FormField>
    );
}
