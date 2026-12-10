import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import useAnchoredPopup from "../../hooks/use_anchored_popup";
import "./styled_time_picker.css";

type Props = {
    id: string;
    name: string;
    label: string;
    defaultValue: string;
    className: string;
    required?: boolean;
    disabled?: boolean;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    on_change: () => void;
};
const hours = Array.from({ length: 12 }, (_, i) =>
    String(i + 1).padStart(2, "0"),
);
const minutes = Array.from({ length: 60 }, (_, i) =>
    String(i).padStart(2, "0"),
);
const periods = ["AM", "PM"];

function split_time(value: string) {
    const [h, m] = value.split(":").map(Number);
    if (
        !Number.isInteger(h) ||
        !Number.isInteger(m) ||
        h < 0 ||
        h > 23 ||
        m < 0 ||
        m > 59
    )
        return { hour: "12", minute: "00", period: "AM" };
    return {
        hour: String(h % 12 || 12).padStart(2, "0"),
        minute: String(m).padStart(2, "0"),
        period: h >= 12 ? "PM" : "AM",
    };
}

function TimeColumn({
    label,
    options,
    value,
    choose,
}: {
    label: string;
    options: string[];
    value: string;
    choose: (value: string) => void;
}) {
    const list = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const selected = list.current?.querySelector<HTMLButtonElement>(
            '[aria-checked="true"]',
        );
        if (!selected || !list.current) return;
        const area = list.current;
        const rect = selected.getBoundingClientRect();
        const bounds = area.getBoundingClientRect();
        if (rect.top < bounds.top) area.scrollTop -= bounds.top - rect.top;
        else if (rect.bottom > bounds.bottom)
            area.scrollTop += rect.bottom - bounds.bottom;
    }, [value]);
    function navigate(event: KeyboardEvent<HTMLButtonElement>) {
        const index = options.indexOf(value);
        let next: number;
        switch (event.key) {
            case "ArrowDown":
            case "ArrowRight":
                next = (index + 1) % options.length;
                break;
            case "ArrowUp":
            case "ArrowLeft":
                next = (index + options.length - 1) % options.length;
                break;
            case "Home":
                next = 0;
                break;
            case "End":
                next = options.length - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        choose(options[next]);
        const time_buttons =
            list.current?.querySelectorAll<HTMLButtonElement>("button");
        time_buttons?.[next]?.focus({ preventScroll: true });
    }
    return (
        <div className="cistrs-time-column">
            <span className="cistrs-time-column-label">{label}</span>
            <div
                ref={list}
                role="radiogroup"
                aria-label={label}
                className="cistrs-time-options"
            >
                {options.map((option) => (
                    <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={option === value}
                        tabIndex={option === value ? 0 : -1}
                        onClick={() => choose(option)}
                        onKeyDown={navigate}
                    >
                        {option}
                    </button>
                ))}
            </div>
        </div>
    );
}

export default function StyledTimePicker({
    id,
    name,
    label,
    defaultValue,
    className,
    required,
    disabled = false,
    on_change,
    ...accessibility
}: Props) {
    const [value, set_value] = useState(defaultValue);
    const [open, set_open] = useState(false);
    const [draft, set_draft] = useState(() => split_time(defaultValue));
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const visible = open && !disabled;
    useAnchoredPopup(visible, trigger, panel, "time");
    useEffect(() => {
        if (!visible) return;
        panel.current?.focus({ preventScroll: true });
        function outside(event: PointerEvent) {
            if (root.current && !event.composedPath().includes(root.current))
                set_open(false);
        }
        function focus_outside(event: FocusEvent) {
            const target = event.target;
            const element = root.current;
            if (
                element &&
                target instanceof Node &&
                !element.contains(target) &&
                !target.contains(element)
            )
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
    function commit(next: string) {
        set_value(next);
        on_change();
        close();
    }
    function apply() {
        const hour =
            (Number(draft.hour) % 12) + (draft.period === "PM" ? 12 : 0);
        commit(`${String(hour).padStart(2, "0")}:${draft.minute}`);
    }
    return (
        <div
            ref={root}
            className="cistrs-time-picker"
            onKeyDown={(event) => {
                if (visible && event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                }
            }}
        >
            <input
                {...accessibility}
                id={id}
                aria-label={label}
                name={name}
                type="time"
                step={60}
                value={value}
                required={required}
                disabled={disabled}
                className={className}
                onChange={(event) => {
                    set_value(event.currentTarget.value);
                    on_change();
                }}
            />
            <button
                ref={trigger}
                type="button"
                disabled={disabled}
                className="cistrs-time-trigger"
                aria-label={`Choose ${label.toLowerCase()}`}
                aria-haspopup="dialog"
                aria-expanded={visible}
                aria-controls={visible ? `${id}-time-popup` : undefined}
                onClick={() => {
                    if (visible) close();
                    else {
                        set_draft(split_time(value));
                        set_open(true);
                    }
                }}
            >
                <Clock size={16} aria-hidden="true" />
            </button>
            {visible && (
                <div
                    ref={panel}
                    id={`${id}-time-popup`}
                    role="dialog"
                    aria-label={`Choose ${label.toLowerCase()}`}
                    tabIndex={-1}
                    className="cistrs-time-popover"
                >
                    <div className="cistrs-time-heading">
                        Choose time{" "}
                        <span>
                            {draft.hour}:{draft.minute} {draft.period}
                        </span>
                    </div>
                    <div className="cistrs-time-columns">
                        <TimeColumn
                            label="Hour"
                            options={hours}
                            value={draft.hour}
                            choose={(hour) =>
                                set_draft((current) => ({ ...current, hour }))
                            }
                        />
                        <TimeColumn
                            label="Minute"
                            options={minutes}
                            value={draft.minute}
                            choose={(minute) =>
                                set_draft((current) => ({ ...current, minute }))
                            }
                        />
                        <TimeColumn
                            label="AM / PM"
                            options={periods}
                            value={draft.period}
                            choose={(period) =>
                                set_draft((current) => ({ ...current, period }))
                            }
                        />
                    </div>
                    <div className="cistrs-time-actions">
                        {!required && (
                            <button
                                type="button"
                                className="cistrs-time-clear"
                                onClick={() => commit("")}
                            >
                                Clear
                            </button>
                        )}
                        <button
                            type="button"
                            className="cistrs-time-apply"
                            onClick={apply}
                        >
                            Apply
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
