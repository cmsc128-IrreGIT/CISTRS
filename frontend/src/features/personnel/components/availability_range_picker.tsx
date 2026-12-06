import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useState } from "react";
import MonthPicker from "../../../shared/components/ui/month_picker";
import { personnel_date } from "../utils/personnel_records";

import { range_day_count } from "../utils/availability_range";

type Props = {
    start: string;
    end: string | null;
    blocked_dates: readonly string[];
    disabled: boolean;
    on_change: (start: string, end: string | null) => void;
};

export default function AvailabilityRangePicker({
    start,
    end,
    blocked_dates,
    disabled,
    on_change,
}: Props) {
    const [month, set_month] = useState(start.slice(0, 7));
    const [choosing_start, set_choosing_start] = useState(false);
    const first = new Date(`${month}-01T00:00:00Z`);
    const last = new Date(first);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const leading = first.getUTCDay();
    const cells = Math.ceil((leading + last.getUTCDate()) / 7) * 7;
    const blocked = new Set(blocked_dates);

    function move(direction: number) {
        const next = new Date(first);
        next.setUTCMonth(next.getUTCMonth() + direction);
        if (next.getUTCFullYear() < 1 || next.getUTCFullYear() > 9999) return;
        set_month(next.toISOString().slice(0, 7));
    }

    function select(day: string) {
        if (choosing_start || end) {
            set_choosing_start(false);
            on_change(day, null);
        } else if (day < start) on_change(day, start);
        else on_change(start, day);
    }

    return (
        <section
            aria-label="Availability date range"
            className="availability-range-picker"
        >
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
                    on_change={set_month}
                />
                <button
                    type="button"
                    aria-label="Next range month"
                    disabled={disabled || month === "9999-12"}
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
                            disabled={disabled || recorded}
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
                        {choosing_start
                            ? "Not selected"
                            : personnel_date(start)}
                    </strong>
                </div>
                <div>
                    <span>End date</span>
                    <strong>
                        {end ? personnel_date(end) : "Not selected"}
                    </strong>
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
