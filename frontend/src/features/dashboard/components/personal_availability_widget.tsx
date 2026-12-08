import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { date_value } from "../../../shared/utils/local_date";
import type { AvailabilityRecordExtended } from "../../personnel/hooks/use_availability";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const month_format = new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
});

export default function PersonalAvailabilityWidget({
    today,
    employee_id,
    records,
}: {
    today: Date;
    employee_id?: string;
    records: AvailabilityRecordExtended[];
}) {
    const today_key = date_value(today);
    const [month, set_month] = useState(
        () => new Date(today.getFullYear(), today.getMonth(), 1),
    );
    const [inspected, set_inspected] = useState<string | null>(null);
    const year = month.getFullYear();
    const month_index = month.getMonth();
    const first = (month.getDay() + 6) % 7;
    const days = new Date(year, month_index + 1, 0).getDate();
    const cells = Math.ceil((first + days) / 7) * 7;
    const by_date = new Map(
        records
            .filter((row) => employee_id && row.personnel === employee_id)
            .map((row) => [row.date, row.status]),
    );

    function move_month(offset: number) {
        const next = new Date(year, month_index + offset, 1);
        set_month(next);
        set_inspected(null);
    }

    return (
        <div
            className="dashboard-availability-widget"
            role="region"
            aria-label="Personal availability calendar"
        >
            <div className="dashboard-availability-calendar-panel">
                <div className="dashboard-availability-month">
                    <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() => move_month(-1)}
                    >
                        <ChevronLeft size={18} aria-hidden="true" />
                    </button>
                    <span className="font-semibold text-sm" aria-live="polite">
                        {month_format.format(month)}
                    </span>
                    <button
                        type="button"
                        aria-label="Next month"
                        onClick={() => move_month(1)}
                    >
                        <ChevronRight size={18} aria-hidden="true" />
                    </button>
                </div>
                <div className="dashboard-availability-days">
                    {weekdays.map((day) => (
                        <span
                            key={day}
                            className="dashboard-availability-weekday"
                        >
                            {day}
                        </span>
                    ))}
                    {Array.from({ length: cells }, (_, index) => {
                        const day = index - first + 1;
                        if (day < 1 || day > days)
                            return (
                                <span
                                    key={`blank-${index}`}
                                    aria-hidden="true"
                                />
                            );
                        const key = date_value(
                            new Date(year, month_index, day),
                        );
                        const day_status = by_date.get(key) ?? "Not recorded";
                        const tone =
                            day_status === "Available"
                                ? "available"
                                : day_status === "Unavailable"
                                  ? "unavailable"
                                  : "empty";
                        return (
                            <button
                                type="button"
                                key={key}
                                className="dashboard-availability-day"
                                data-status={tone}
                                aria-label={`${key}: ${day_status}`}
                                aria-current={
                                    key === today_key ? "date" : undefined
                                }
                                onClick={() => set_inspected(key)}
                                onFocus={() => set_inspected(key)}
                                onBlur={() =>
                                    set_inspected((current) =>
                                        current === key ? null : current,
                                    )
                                }
                                onPointerEnter={(event) => {
                                    if (event.pointerType === "mouse")
                                        set_inspected(key);
                                }}
                                onPointerLeave={(event) => {
                                    if (event.pointerType === "mouse")
                                        set_inspected((current) =>
                                            current === key ? null : current,
                                        );
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === "Escape")
                                        set_inspected(null);
                                }}
                            >
                                <span>{day}</span>
                                <i aria-hidden="true" />
                                {inspected === key && (
                                    <span
                                        role="tooltip"
                                        className="dashboard-availability-tooltip"
                                        data-align={
                                            index % 7 < 2
                                                ? "start"
                                                : index % 7 > 4
                                                  ? "end"
                                                  : "center"
                                        }
                                    >
                                        {day_status}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
            <div
                className="dashboard-availability-legend"
                aria-label="Availability legend"
            >
                <span>
                    <i data-status="available" aria-hidden="true" />
                    Available
                </span>
                <span>
                    <i data-status="unavailable" aria-hidden="true" />
                    Unavailable
                </span>
                <span>
                    <i data-status="empty" aria-hidden="true" />
                    Not recorded
                </span>
            </div>
        </div>
    );
}
