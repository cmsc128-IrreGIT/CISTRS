import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import MonthPicker from "../ui/month_picker";
import { today_local } from "../../utils/local_date";

function format_range_date(value: string) {
    return new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeZone: "UTC",
    }).format(new Date(value + "T00:00:00Z"));
}

function range_day_count(start: string, end: string) {
    return (
        (Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) /
            86_400_000 +
        1
    );
}

type Props = {
    label?: string;
    max_date?: string;
    format_date?: (value: string) => string;
    blocked_dates?: readonly string[];
    disabled?: boolean;
    start: string;
    end: string | null;
    on_change: (start: string, end: string | null) => void;
};

export default function DateRangeCalendar({
    start,
    end,
    blocked_dates = [],
    disabled = false,
    label = "Date range calendar",
    max_date,
    format_date = format_range_date,
    on_change,
}: Props) {
    const [month, set_month] = useState(
        (start || max_date || today_local()).slice(0, 7),
    );
    const [choosing_start, set_choosing_start] = useState(!start);
    const first = new Date(`${month}-01T00:00:00Z`);
    const last = new Date(first);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const leading = first.getUTCDay();
    const cells = Math.ceil((leading + last.getUTCDate()) / 7) * 7;
    const blocked = new Set(blocked_dates);
    const max_month = max_date?.slice(0, 7);

    function move(direction: number) {
        const next = new Date(first);
        next.setUTCMonth(next.getUTCMonth() + direction);
        if (next.getUTCFullYear() < 1 || next.getUTCFullYear() > 9999) return;
        const next_month = next.toISOString().slice(0, 7);
        if (!max_month || next_month <= max_month) set_month(next_month);
    }

    function select(day: string) {
        if (disabled || blocked.has(day) || (max_date && day > max_date))
            return;
        if (choosing_start || !start || end) {
            set_choosing_start(false);
            on_change(day, null);
        } else if (day < start) on_change(day, start);
        else on_change(start, day);
    }

    return (
        <section aria-label={label} className="availability-range-picker">
            <div className="availability-range-nav">
                <button
                    type="button"
                    aria-label="Previous range month"
                    disabled={disabled || month === "0001-01"}
                    onClick={() => move(-1)}
                >
                    <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <MonthPicker
                    value={month}
                    disabled={disabled}
                    on_change={(value) =>
                        set_month(
                            max_month && value > max_month ? max_month : value,
                        )
                    }
                />
                <button
                    type="button"
                    aria-label="Next range month"
                    disabled={
                        disabled ||
                        month === "9999-12" ||
                        Boolean(max_month && month >= max_month)
                    }
                    onClick={() => move(1)}
                >
                    <ChevronRight size={18} aria-hidden="true" />
                </button>
            </div>
            <div className="availability-range-grid">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                    (day) => (
                        <span key={day} className="availability-range-weekday">
                            {day}
                        </span>
                    ),
                )}
                {Array.from({ length: cells }, (_, index) => {
                    const day = index - leading + 1;
                    if (day < 1 || day > last.getUTCDate())
                        return (
                            <span key={`blank-${index}`} aria-hidden="true" />
                        );
                    const date = `${month}-${String(day).padStart(2, "0")}`;
                    const endpoint =
                        (!choosing_start && date === start) || date === end;
                    const included =
                        endpoint || Boolean(end && date > start && date < end);
                    const recorded = blocked.has(date);
                    return (
                        <button
                            key={date}
                            type="button"
                            disabled={
                                disabled ||
                                recorded ||
                                Boolean(max_date && date > max_date)
                            }
                            data-date={date}
                            aria-label={`${date}${recorded ? ": Already recorded" : ""}`}
                            aria-pressed={included}
                            data-endpoint={endpoint}
                            data-included={included}
                            data-recorded={recorded}
                            onClick={() => select(date)}
                        >
                            {day}
                        </button>
                    );
                })}
            </div>
            <div className="availability-range-tools flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pb-2">
                {blocked_dates.some((day) => day.slice(0, 7) === month) && (
                    <div className="flex min-w-0 items-center gap-1.5 text-xs text-slate-600">
                        <span
                            aria-hidden="true"
                            className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm border border-slate-200 bg-slate-100"
                        >
                            <span className="h-px w-2.5 bg-slate-500" />
                        </span>
                        <span>Recorded dates</span>
                    </div>
                )}
                <button
                    type="button"
                    disabled={disabled || choosing_start}
                    aria-label="Reset date range"
                    title="Select a new start and end date"
                    className="ml-auto inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#152e45] hover:bg-slate-50"
                    onClick={() => {
                        on_change(start, null);
                        set_choosing_start(true);
                    }}
                >
                    <RotateCcw size={13} aria-hidden="true" />
                    Reset
                </button>
            </div>
            <div
                className="availability-range-summary bg-slate-50/60"
                aria-live="polite"
            >
                <div>
                    <span>Start date</span>
                    <strong>
                        {choosing_start ? "Not selected" : format_date(start)}
                    </strong>
                </div>
                <div>
                    <span>End date</span>
                    <strong>{end ? format_date(end) : "Not selected"}</strong>
                </div>
                <p
                    role="status"
                    className="col-span-2 text-xs font-medium text-slate-600"
                >
                    {end
                        ? `${range_day_count(start, end)} ${range_day_count(start, end) === 1 ? "date" : "dates"} selected`
                        : choosing_start
                          ? "Select start date"
                          : "Select end date"}
                </p>
            </div>
        </section>
    );
}
