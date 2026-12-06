import useAnchoredPopup from "../../hooks/use_anchored_popup";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type Props = {
    value: string;
    disabled?: boolean;
    on_change: (value: string) => void;
};

const month_names = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
        new Date(Date.UTC(2000, index, 1)),
    ),
);

export default function MonthPicker({
    value,
    disabled = false,
    on_change,
}: Props) {
    const [open, set_open] = useState(false);
    const [year, set_year] = useState(value.slice(0, 4));
    const wrapper = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const popup_ref = useRef<HTMLDivElement>(null);
    const year_input = useRef<HTMLInputElement>(null);
    const popover_id = useId();
    const current_year = Number(value.slice(0, 4));
    const current_month = Number(value.slice(5, 7));
    const parsed_year = Number(year);
    const valid_year =
        /^\d{1,4}$/.test(year) && parsed_year >= 1 && parsed_year <= 9999;
    const visible = open && !disabled;
    useAnchoredPopup(visible, trigger, popup_ref, "month");

    useEffect(() => {
        if (!visible) return;
        if (window.matchMedia?.("(pointer: coarse)").matches) {
            popup_ref.current?.focus({ preventScroll: true });
        } else {
            year_input.current?.focus({ preventScroll: true });
        }
        // CISTRS touch-safe popup dismissal: a tap can temporarily focus an ancestor.
        function outside(event: PointerEvent) {
            const element = wrapper.current;
            if (element && !event.composedPath().includes(element))
                set_open(false);
        }
        function focus_outside(event: FocusEvent) {
            const element = wrapper.current;
            const target = event.target;
            if (
                !element ||
                !(target instanceof Node) ||
                element.contains(target) ||
                target.contains(element)
            )
                return;
            set_open(false);
        }
        document.addEventListener("pointerdown", outside);
        document.addEventListener("focusin", focus_outside);
        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("focusin", focus_outside);
        };
    }, [visible]);

    function close() {
        set_open(false);
        trigger.current?.focus({ preventScroll: true });
    }

    function choose(month: number) {
        if (disabled || !valid_year) return;
        const next = `${String(parsed_year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
        on_change(next);
        close();
    }

    return (
        <div
            ref={wrapper}
            className="cistrs-month-picker"
            onKeyDown={(event) => {
                if (event.key === "Escape" && visible) {
                    event.stopPropagation();
                    close();
                }
            }}
        >
            <button
                ref={trigger}
                type="button"
                className="cistrs-month-trigger"
                aria-label="Calendar month"
                aria-describedby={`${popover_id}-current`}
                aria-expanded={visible}
                aria-controls={visible ? popover_id : undefined}
                data-month={value}
                disabled={disabled}
                onClick={() => {
                    if (visible) {
                        set_open(false);
                        return;
                    }
                    set_year(value.slice(0, 4));
                    set_open(true);
                }}
            >
                <span id={`${popover_id}-current`}>
                    {month_names[current_month - 1]} {current_year}
                </span>
                <ChevronDown size={14} aria-hidden="true" />
            </button>
            {visible && (
                <div
                    ref={popup_ref}
                    tabIndex={-1}
                    id={popover_id}
                    role="group"
                    aria-label="Choose month and year"
                    className="cistrs-month-popover"
                >
                    <div className="cistrs-month-year">
                        <button
                            type="button"
                            aria-label="Previous year"
                            disabled={!valid_year || parsed_year <= 1}
                            onClick={() => set_year(String(parsed_year - 1))}
                        >
                            <ChevronLeft size={16} aria-hidden="true" />
                        </button>
                        <input
                            ref={year_input}
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            aria-label="Calendar year"
                            aria-invalid={!valid_year}
                            value={year}
                            onChange={(event) =>
                                set_year(
                                    event.currentTarget.value
                                        .replace(/\D/g, "")
                                        .slice(0, 4),
                                )
                            }
                        />
                        <button
                            type="button"
                            aria-label="Next year"
                            disabled={!valid_year || parsed_year >= 9999}
                            onClick={() => set_year(String(parsed_year + 1))}
                        >
                            <ChevronRight size={16} aria-hidden="true" />
                        </button>
                    </div>
                    <div className="cistrs-month-options">
                        {month_names.map((name, index) => (
                            <button
                                key={name}
                                type="button"
                                aria-label={name}
                                aria-pressed={
                                    valid_year &&
                                    parsed_year === current_year &&
                                    index + 1 === current_month
                                }
                                disabled={!valid_year}
                                onClick={() => choose(index + 1)}
                            >
                                {name.slice(0, 3)}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
