import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { date_value, today_local } from "../../utils/local_date";

type Props = {
    id: string;
    name: string;
    label: string;
    value: string;
    min_date?: string;
    max_date?: string;
    clearable?: boolean;
    required?: boolean;
    disabled?: boolean;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
    className: string;
    on_change: (value: string) => void;
    trigger_ref?: RefObject<HTMLButtonElement | null>;
};

function parse_date(value: string) {
    if (!value) return null;
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
}

function month_start(date: Date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
}

function calendar_days(month: Date) {
    const first_day = month_start(month);
    const first_visible_day = new Date(
        first_day.getFullYear(),
        first_day.getMonth(),
        1 - first_day.getDay(),
    );
    return Array.from(
        { length: 42 },
        (_, index) =>
            new Date(
                first_visible_day.getFullYear(),
                first_visible_day.getMonth(),
                first_visible_day.getDate() + index,
            ),
    );
}

function format_date(date: Date, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat(undefined, options).format(date);
}

export default function DatePicker({
    id,
    name,
    label,
    value,
    min_date,
    max_date,
    clearable = false,
    required = false,
    disabled = false,
    className,
    on_change,
    trigger_ref: external_trigger_ref,
    ...accessibility
}: Props) {
    const internal_trigger_ref = useRef<HTMLButtonElement>(null);
    const trigger_ref = external_trigger_ref ?? internal_trigger_ref;
    const selected_date = parse_date(value);
    const min_date_value = parse_date(min_date ?? "");
    const max_date_value = parse_date(max_date ?? "");
    const [is_open, set_is_open] = useState(false);
    const [visible_month, set_visible_month] = useState(() =>
        month_start(selected_date ?? max_date_value ?? new Date()),
    );
    const container_ref = useRef<HTMLDivElement>(null);
    const calendar_ref = useRef<HTMLDivElement>(null);
    const days = calendar_days(visible_month);
    const next_month = new Date(
        visible_month.getFullYear(),
        visible_month.getMonth() + 1,
        1,
    );
    const can_go_to_next_month =
        !max_date_value || next_month <= max_date_value;
    const previous_month = new Date(
        visible_month.getFullYear(),
        visible_month.getMonth() - 1,
        1,
    );

    useEffect(() => {
        if (!is_open) return;

        function close_on_outside_click(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !container_ref.current?.contains(event.target)
            ) {
                set_is_open(false);
            }
        }

        document.addEventListener("pointerdown", close_on_outside_click);
        return () =>
            document.removeEventListener("pointerdown", close_on_outside_click);
    }, [is_open]);

    useLayoutEffect(() => {
        const calendar = calendar_ref.current;
        const trigger = trigger_ref.current;
        if (!is_open || disabled || !calendar || !trigger) return;

        if (typeof calendar.showPopover === "function") {
            calendar.setAttribute("popover", "manual");
            calendar.showPopover();
        }

        const place_calendar = () => {
            const anchor = trigger.getBoundingClientRect();
            const { clientWidth, clientHeight } = document.documentElement;
            const { offsetWidth, offsetHeight } = calendar;
            const margin = 8;
            const gap = 4;
            const left = Math.min(
                anchor.left,
                clientWidth - offsetWidth - margin,
            );
            const bottom = anchor.bottom + gap;
            const top =
                bottom + offsetHeight <= clientHeight - margin
                    ? bottom
                    : anchor.top - offsetHeight - gap;

            calendar.style.left = `${Math.max(margin, left)}px`;
            calendar.style.top = `${Math.max(margin, top)}px`;
        };

        place_calendar();
        calendar.focus({ preventScroll: true });
        window.addEventListener("resize", place_calendar);
        window.addEventListener("scroll", place_calendar, true);
        return () => {
            window.removeEventListener("resize", place_calendar);
            window.removeEventListener("scroll", place_calendar, true);
        };
    }, [disabled, is_open, trigger_ref]);

    function open_calendar() {
        const initial_date = selected_date ?? max_date_value ?? new Date();
        set_visible_month(
            month_start(
                min_date_value && initial_date < min_date_value
                    ? min_date_value
                    : initial_date,
            ),
        );
        set_is_open(true);
    }

    function choose_date(date: Date | null) {
        on_change(date ? date_value(date) : "");
        set_is_open(false);
        trigger_ref.current?.focus();
    }

    return (
        <div ref={container_ref} className="relative">
            <input type="hidden" name={name} value={value} />
            <button
                {...accessibility}
                ref={trigger_ref}
                id={id}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={is_open}
                aria-required={required || undefined}
                aria-label={label}
                disabled={disabled}
                onClick={open_calendar}
                className={`${className} flex items-center justify-between gap-3 text-left`}
            >
                <span className={selected_date ? undefined : "text-slate-500"}>
                    {selected_date
                        ? format_date(selected_date, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                          })
                        : "Choose a date"}
                </span>
                <CalendarDays
                    size={17}
                    className="shrink-0 text-slate-500"
                    aria-hidden="true"
                />
            </button>
            {is_open && !disabled && (
                <div
                    ref={calendar_ref}
                    role="dialog"
                    tabIndex={-1}
                    aria-label={`Choose ${label.toLowerCase()}`}
                    onKeyDown={(event) => {
                        if (event.key === "Escape") {
                            event.preventDefault();
                            event.stopPropagation();
                            set_is_open(false);
                            trigger_ref.current?.focus();
                        }
                    }}
                    className="fixed inset-auto z-30 m-0 max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 shadow-lg outline-none"
                >
                    <div className="mb-2 flex items-center justify-between">
                        <button
                            type="button"
                            aria-label="Previous month"
                            disabled={
                                !!min_date_value &&
                                previous_month < month_start(min_date_value)
                            }
                            onClick={() => set_visible_month(previous_month)}
                            className="flex size-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                            <ChevronLeft size={18} aria-hidden="true" />
                        </button>
                        <h2 className="text-sm font-semibold text-[#0b2238]">
                            {format_date(visible_month, {
                                month: "long",
                                year: "numeric",
                            })}
                        </h2>
                        <button
                            type="button"
                            aria-label="Next month"
                            disabled={!can_go_to_next_month}
                            onClick={() => set_visible_month(next_month)}
                            className="flex size-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                            <ChevronRight size={18} aria-hidden="true" />
                        </button>
                    </div>
                    <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500">
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                            (day) => (
                                <span
                                    key={day}
                                    aria-hidden="true"
                                    className="py-2"
                                >
                                    {day}
                                </span>
                            ),
                        )}
                    </div>
                    <div className="grid grid-cols-7 text-center">
                        {days.map((day) => {
                            const value_for_day = date_value(day);
                            const is_selected = value_for_day === value;
                            const is_outside_month =
                                day.getMonth() !== visible_month.getMonth();
                            const is_disabled =
                                (!!min_date_value && day < min_date_value) ||
                                (!!max_date_value && day > max_date_value);
                            const day_style = is_outside_month
                                ? "font-medium text-slate-500 hover:bg-slate-100"
                                : is_selected
                                  ? "bg-[#1d4ed8] font-semibold text-white"
                                  : "font-medium text-slate-800 hover:bg-slate-100";

                            return (
                                <button
                                    key={value_for_day}
                                    type="button"
                                    data-date={value_for_day}
                                    aria-label={format_date(day, {
                                        weekday: "long",
                                        month: "long",
                                        day: "numeric",
                                        year: "numeric",
                                    })}
                                    aria-pressed={is_selected}
                                    aria-current={
                                        value_for_day === today_local()
                                            ? "date"
                                            : undefined
                                    }
                                    disabled={is_disabled}
                                    onClick={() => choose_date(day)}
                                    className={`mx-auto flex size-9 max-w-full items-center justify-center rounded-full text-sm focus-visible:outline-2 focus-visible:outline-[#1d4ed8] ${day_style} disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent`}
                                >
                                    {day.getDate()}
                                </button>
                            );
                        })}
                    </div>
                    {clearable && value && (
                        <button
                            type="button"
                            onClick={() => choose_date(null)}
                            className="mt-2 rounded-md px-2 py-1 text-sm text-slate-700 hover:bg-slate-100"
                        >
                            Clear date
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
