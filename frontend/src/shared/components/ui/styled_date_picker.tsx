import useAnchoredPopup from "../../hooks/use_anchored_popup";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import MonthPicker from "./month_picker";

type Props = {
    id: string;
    value: string;
    on_change: (date: string) => void;
    disabled?: boolean;
    required?: boolean;
    name?: string;
    min_date?: string;
    max_date?: string;
    show_today?: boolean;
    value_suffix?: string;
    className?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
};
const formatter = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});
const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
function local_today() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 10);
}
function valid_date(value: string) {
    if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
}
export default function StyledDatePicker({
    id,
    value,
    on_change,
    disabled = false,
    required,
    name,
    min_date,
    max_date,
    show_today = true,
    value_suffix,
    className = "",
    "aria-describedby": described_by,
    "aria-invalid": invalid,
}: Props) {
    const today = local_today();
    // Empty bounded calendars start at the latest eligible date, not an invalid month.
    // A saved date always takes priority, including a historical value in Edit.
    const fallback =
        !show_today && max_date && valid_date(max_date) && max_date < today
            ? max_date
            : today;
    const bounded_fallback =
        min_date && valid_date(min_date) && fallback < min_date
            ? min_date
            : fallback;
    const current = valid_date(value) ? value : bounded_fallback;
    const [month, set_month] = useState(current.slice(0, 7));
    const [open, set_open] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const visible = open && !disabled;
    useAnchoredPopup(visible, trigger, panel, "date");
    const first = new Date(`${month}-01T00:00:00Z`);
    const last = new Date(first);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const leading = first.getUTCDay();
    const cells = Math.ceil((leading + last.getUTCDate()) / 7) * 7;
    useEffect(() => {
        if (!visible) return;
        panel.current?.focus({ preventScroll: true });
        // CISTRS touch-safe popup dismissal: a tap can temporarily focus an ancestor.
        function outside(event: PointerEvent) {
            const element = root.current;
            if (element && !event.composedPath().includes(element))
                set_open(false);
        }
        function focus_outside(event: FocusEvent) {
            const element = root.current;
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
    function choose(date: string) {
        if (
            date &&
            ((min_date && date < min_date) || (max_date && date > max_date))
        )
            return;
        if (date || !required) {
            on_change(date);
            close();
        }
    }
    function move(direction: number) {
        const next = new Date(`${month}-01T00:00:00Z`);
        next.setUTCMonth(next.getUTCMonth() + direction);
        if (next.getUTCFullYear() >= 1 && next.getUTCFullYear() <= 9999)
            set_month(next.toISOString().slice(0, 7));
    }
    return (
        <div
            ref={root}
            className="cistrs-date-picker relative min-w-0 w-full"
            onKeyDown={(event) => {
                if (visible && event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                }
            }}
        >
            {name && (
                <input
                    type="hidden"
                    name={name}
                    value={value}
                    disabled={disabled}
                />
            )}
            <button
                ref={trigger}
                id={id}
                type="button"
                data-date={value}
                aria-expanded={visible}
                aria-haspopup="dialog"
                aria-controls={visible ? `${id}-calendar` : undefined}
                aria-describedby={described_by}
                aria-invalid={invalid}
                disabled={disabled}
                className={`flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-sm text-[#172b3a] hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:cursor-not-allowed disabled:bg-slate-100 ${className}`}
                onClick={() => {
                    if (visible) close();
                    else {
                        set_month(current.slice(0, 7));
                        set_open(true);
                    }
                }}
            >
                <span
                    className={`${value_suffix ? "min-w-0" : "truncate"} ${valid_date(value) ? "" : "text-slate-500"}`}
                >
                    {valid_date(value) ? (
                        <>
                            {formatter.format(new Date(`${value}T00:00:00Z`))}
                            {value_suffix && (
                                <span className="text-xs text-slate-500">
                                    {" "}
                                    {value_suffix}
                                </span>
                            )}
                        </>
                    ) : (
                        "Select date"
                    )}
                </span>
                <CalendarDays
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-slate-600"
                />
            </button>
            {visible && (
                <div
                    ref={panel}
                    id={`${id}-calendar`}
                    role="dialog"
                    aria-label="Choose date"
                    tabIndex={-1}
                    className="cistrs-date-popover"
                >
                    <div className="cistrs-date-navigation">
                        <button
                            type="button"
                            aria-label="Previous month"
                            disabled={month === "0001-01"}
                            onClick={() => move(-1)}
                        >
                            <ChevronLeft size={18} aria-hidden="true" />
                        </button>
                        <MonthPicker value={month} on_change={set_month} />
                        <button
                            type="button"
                            aria-label="Next month"
                            disabled={month === "9999-12"}
                            onClick={() => move(1)}
                        >
                            <ChevronRight size={18} aria-hidden="true" />
                        </button>
                    </div>
                    <div className="cistrs-date-days">
                        {weekdays.map((day) => (
                            <span
                                key={day}
                                className="py-1 text-center text-xs font-medium text-slate-500"
                            >
                                {day}
                            </span>
                        ))}
                        {Array.from({ length: cells }, (_, index) => {
                            const day = index - leading + 1;
                            if (day < 1 || day > last.getUTCDate())
                                return (
                                    <span
                                        key={`blank-${index}`}
                                        aria-hidden="true"
                                    />
                                );
                            const date = `${month}-${String(day).padStart(2, "0")}`;
                            return (
                                <button
                                    key={date}
                                    type="button"
                                    aria-label={date}
                                    disabled={Boolean(
                                        (min_date && date < min_date) ||
                                        (max_date && date > max_date),
                                    )}
                                    className="disabled:pointer-events-none disabled:opacity-40"
                                    aria-current={
                                        date === today ? "date" : undefined
                                    }
                                    aria-pressed={date === value}
                                    onClick={() => choose(date)}
                                >
                                    {day}
                                </button>
                            );
                        })}
                    </div>
                    {(!required || show_today) && (
                        <div className="mt-2 flex items-center justify-end gap-2 border-t border-slate-200 pt-2">
                            {!required && (
                                <button
                                    type="button"
                                    className="cistrs-date-shortcut mr-auto"
                                    onClick={() => choose("")}
                                >
                                    Clear
                                </button>
                            )}
                            {show_today && (
                                <button
                                    type="button"
                                    className="cistrs-date-shortcut"
                                    onClick={() => choose(today)}
                                    disabled={Boolean(
                                        (min_date && today < min_date) ||
                                        (max_date && today > max_date),
                                    )}
                                >
                                    Today
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
