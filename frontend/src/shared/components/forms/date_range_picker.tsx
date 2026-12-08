import { CalendarDays, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";
import useAnchoredPopup from "../../hooks/use_anchored_popup";
import { today_local } from "../../utils/local_date";
import DateRangeCalendar from "./date_range_calendar";

type Props = {
    id: string;
    from: string;
    to: string;
    max_date?: string;
    allow_all_dates?: boolean;
    trigger_ref?: RefObject<HTMLButtonElement | null>;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    className: string;
    on_change: (from: string, to: string) => void;
};

const presets = [
    "All dates",
    "Today",
    "Last 7 days",
    "Last 30 days",
    "This month",
    "Last month",
] as const;
type Preset = (typeof presets)[number];

function shift_date(value: string, days: number) {
    const date = new Date(value + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

function preset_range(preset: Preset, today: string): [string, string] {
    if (preset === "All dates") return ["", ""];
    if (preset === "Today") return [today, today];
    if (preset === "Last 7 days") return [shift_date(today, -6), today];
    if (preset === "Last 30 days") return [shift_date(today, -29), today];
    const first = today.slice(0, 7) + "-01";
    if (preset === "This month") return [first, today];
    const last = shift_date(first, -1);
    return [last.slice(0, 7) + "-01", last];
}

function format_day(value: string, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat("en-US", {
        ...options,
        timeZone: "UTC",
    }).format(new Date(value + "T00:00:00Z"));
}

function range_label(from: string, to: string) {
    const full = { month: "short", day: "numeric", year: "numeric" } as const;
    if (!from && !to) return "All dates";
    if (!from) return "Until " + format_day(to, full);
    if (!to) return "From " + format_day(from, full);
    if (from === to) return format_day(from, full);
    return (
        format_day(
            from,
            from.slice(0, 4) === to.slice(0, 4)
                ? { month: "short", day: "numeric" }
                : full,
        ) +
        " – " +
        format_day(to, full)
    );
}

export default function DateRangePicker({
    id,
    from,
    to,
    max_date = today_local(),
    allow_all_dates = true,
    trigger_ref,
    "aria-describedby": described_by,
    "aria-invalid": invalid,
    className,
    on_change,
}: Props) {
    const [open, set_open] = useState(false);
    const [custom_open, set_custom_open] = useState(false);
    const [draft_start, set_draft_start] = useState("");
    const [draft_end, set_draft_end] = useState<string | null>(null);
    const wrapper = useRef<HTMLDivElement>(null);
    const own_trigger = useRef<HTMLButtonElement>(null);
    const trigger = trigger_ref ?? own_trigger;
    const popup = useRef<HTMLDivElement>(null);
    const popup_id = useId();
    const text =
        !allow_all_dates && (!from || !to)
            ? "Choose date range"
            : range_label(from, to);
    const available_presets = allow_all_dates
        ? presets
        : presets.filter((preset) => preset !== "All dates");
    const active_preset = available_presets.find((preset) => {
        const [start, end] = preset_range(preset, max_date);
        return start === from && end === to;
    });
    useAnchoredPopup(open, trigger, popup, "date");

    useEffect(() => {
        if (!open) return;
        popup.current?.focus({ preventScroll: true });
        function outside(event: PointerEvent) {
            if (
                wrapper.current &&
                !event.composedPath().includes(wrapper.current)
            )
                set_open(false);
        }
        document.addEventListener("pointerdown", outside);
        return () => document.removeEventListener("pointerdown", outside);
    }, [open]);

    useEffect(() => {
        if (open) popup.current?.focus({ preventScroll: true });
    }, [open, custom_open]);

    function close() {
        set_open(false);
        trigger.current?.focus({ preventScroll: true });
    }

    function apply(start: string, end: string) {
        if (
            (!allow_all_dates && (!start || !end)) ||
            (start && start > max_date) ||
            (end && end > max_date) ||
            (start && end && start > end)
        )
            return;
        if (start !== from || end !== to) on_change(start, end);
        close();
    }

    return (
        <div
            ref={wrapper}
            className="cistrs-date-range-picker relative min-w-0"
            onKeyDown={(event) => {
                if (open && event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                }
            }}
        >
            <button
                ref={trigger}
                id={id}
                type="button"
                aria-label="Date range"
                aria-describedby={[id + "-value", described_by]
                    .filter(Boolean)
                    .join(" ")}
                aria-invalid={invalid}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? popup_id : undefined}
                title={text}
                className={
                    className +
                    " cistrs-date-range-trigger flex items-center justify-between gap-2 text-left"
                }
                onClick={() => {
                    if (open) {
                        close();
                        return;
                    }
                    set_draft_start(from && to ? from : "");
                    set_draft_end(from && to ? to : null);
                    set_custom_open(false);
                    set_open(true);
                }}
            >
                <span id={id + "-value"} className="min-w-0 truncate">
                    {text}
                </span>
                <CalendarDays
                    size={17}
                    className="shrink-0 text-slate-500"
                    aria-hidden="true"
                />
            </button>
            {open && (
                <div
                    ref={popup}
                    id={popup_id}
                    role="dialog"
                    aria-label="Choose date range"
                    tabIndex={-1}
                    className="cistrs-date-range-popover fixed z-50 rounded-lg border border-slate-200 bg-white p-2 shadow-lg outline-none"
                >
                    {custom_open ? (
                        <>
                            <div className="flex items-center gap-2 px-1 pb-1">
                                <button
                                    type="button"
                                    aria-label="Back to date ranges"
                                    className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
                                    onClick={() => set_custom_open(false)}
                                >
                                    <ChevronLeft size={18} aria-hidden="true" />
                                </button>
                                <span className="text-sm font-semibold text-slate-800">
                                    Custom range
                                </span>
                            </div>
                            <p
                                role="status"
                                className="px-2 pb-2 text-xs text-slate-600"
                            >
                                {draft_start && !draft_end
                                    ? "Select end date (same day for one day)."
                                    : "Select start date."}
                            </p>
                            <DateRangeCalendar
                                start={draft_start}
                                end={draft_end}
                                max_date={max_date}
                                on_change={(start, end) => {
                                    set_draft_start(start);
                                    set_draft_end(end);
                                    if (end) apply(start, end);
                                }}
                            />
                        </>
                    ) : (
                        <>
                            <div
                                className="grid grid-cols-2 gap-1"
                                role="group"
                                aria-label="Quick date ranges"
                            >
                                {available_presets.map((preset) => {
                                    const [start, end] = preset_range(
                                        preset,
                                        max_date,
                                    );
                                    const selected = active_preset === preset;
                                    return (
                                        <button
                                            key={preset}
                                            type="button"
                                            aria-pressed={selected}
                                            className="cistrs-range-option flex min-h-11 items-center justify-between gap-1 rounded-md px-2 text-left text-sm text-slate-700 hover:bg-slate-100 aria-pressed:bg-blue-50 aria-pressed:font-medium aria-pressed:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                                            onClick={() => apply(start, end)}
                                        >
                                            <span>{preset}</span>
                                            {selected && (
                                                <Check
                                                    size={14}
                                                    className="shrink-0"
                                                    aria-hidden="true"
                                                />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="mt-1 border-t border-slate-200 pt-1">
                                <button
                                    type="button"
                                    aria-label="Custom range"
                                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
                                    onClick={() => {
                                        // Required export ranges open at the existing selection.
                                        const complete =
                                            !allow_all_dates &&
                                            Boolean(from && to);
                                        set_draft_start(complete ? from : "");
                                        set_draft_end(complete ? to : null);
                                        set_custom_open(true);
                                    }}
                                >
                                    <CalendarDays
                                        size={16}
                                        className="shrink-0 text-slate-500"
                                        aria-hidden="true"
                                    />
                                    <span className="flex-1">Custom range</span>
                                    {!active_preset && (
                                        <Check
                                            size={14}
                                            className="shrink-0 text-blue-700"
                                            aria-hidden="true"
                                        />
                                    )}
                                    <ChevronRight
                                        size={16}
                                        className="shrink-0 text-slate-500"
                                        aria-hidden="true"
                                    />
                                </button>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
