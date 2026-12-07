import { createPortal } from "react-dom";
import MonthPicker from "../../../shared/components/ui/month_picker";
import { useEffect, useId, useRef, useState } from "react";
import {
    CalendarDays,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    Pencil,
} from "lucide-react";
import Button from "../../../shared/components/ui/button";
import PersonnelStatus from "./personnel_status";
import { personnel_date } from "../utils/personnel_records";

type CalendarRecord = {
    id: string;
    personnel: string;
    date: string;
    status: string;
    notes?: string | null;
    updated_at: string;
};

type Props = {
    action_host?: HTMLDivElement | null;
    person?: { id: string; name: string };
    records: readonly CalendarRecord[];
    selected_date: string;
    today: string;
    saving: boolean;
    on_select: (date: string) => void;
    on_record: () => void;
    on_change: (record: CalendarRecord) => void;
};

const updated_format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
});
const day_names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function month_start(month: string) {
    return new Date(`${month}-01T00:00:00Z`);
}

function iso_day(date: Date) {
    return date.toISOString().slice(0, 10);
}

export default function PersonalAvailabilityCalendar({
    action_host,
    person,
    records,
    selected_date,
    today,
    saving,
    on_select,
    on_record,
    on_change,
}: Props) {
    const layout_ref = useRef<HTMLElement>(null);
    const [wide_layout, set_wide_layout] = useState(false);
    const [tablet_layout, set_tablet_layout] = useState(false);
    useEffect(() => {
        const layout = layout_ref.current;
        if (!layout) return;
        // Measure the actual available content, not the viewport. This also
        // responds to expanding or collapsing the application sidebar.
        const measure = () => {
            const rem =
                Number.parseFloat(
                    getComputedStyle(document.documentElement).fontSize,
                ) || 16;
            const width = layout.getBoundingClientRect().width;
            set_wide_layout(width >= 52 * rem);
            set_tablet_layout(width >= 34 * rem);
        };
        const frame = window.setTimeout(measure, 0);
        const observer =
            typeof ResizeObserver === "undefined"
                ? undefined
                : new ResizeObserver(measure);
        observer?.observe(layout);
        window.addEventListener("resize", measure);
        return () => {
            window.clearTimeout(frame);
            observer?.disconnect();
            window.removeEventListener("resize", measure);
        };
    }, []);
    const month = selected_date.slice(0, 7);
    const first = month_start(month);
    const last = month_start(month);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const by_date = new Map(
        records
            .filter((record) => record.personnel === person?.id)
            .map((record) => [record.date, record]),
    );
    const selected = by_date.get(selected_date);
    const updated = Date.parse(selected?.updated_at ?? "");
    const leading = first.getUTCDay();
    const cell_count = Math.ceil((leading + last.getUTCDate()) / 7) * 7;

    function move_month(direction: number) {
        const target = month_start(month);
        target.setUTCMonth(target.getUTCMonth() + direction);
        if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999)
            return;
        const final_day = new Date(target);
        final_day.setUTCMonth(final_day.getUTCMonth() + 1, 0);
        target.setUTCDate(
            Math.min(Number(selected_date.slice(8)), final_day.getUTCDate()),
        );
        on_select(iso_day(target));
    }

    const compact_action = !wide_layout;
    const tablet_action =
        compact_action && tablet_layout && Boolean(action_host);
    const availability_action = (
        <Button
            variant={selected && !compact_action ? "ghost" : "primary"}
            className={
                selected
                    ? "personal-calendar-change-button"
                    : "personal-calendar-record-button"
            }
            disabled={!person || saving}
            aria-label={
                selected
                    ? `Change availability for ${person?.name}`
                    : "Record availability"
            }
            aria-describedby={
                compact_action ? "personal-availability-action-date" : undefined
            }
            onClick={selected ? () => on_change(selected) : on_record}
        >
            {selected ? (
                <Pencil size={16} aria-hidden="true" />
            ) : (
                <CalendarDays size={16} aria-hidden="true" />
            )}
            <span className="personal-calendar-action-full">
                {selected ? "Change availability" : "Record availability"}
            </span>
            <span aria-hidden="true" className="personal-calendar-action-short">
                {selected ? "Change" : "Record"}
            </span>
        </Button>
    );

    return (
        <section
            ref={layout_ref}
            data-wide={wide_layout}
            aria-label="My availability calendar"
            className="personal-calendar-layout"
        >
            {tablet_action &&
                action_host &&
                createPortal(
                    <div
                        className="personal-availability-top-action"
                        role="group"
                        aria-label="Selected date action"
                    >
                        {availability_action}
                    </div>,
                    action_host,
                )}
            {compact_action && (
                <section
                    aria-label="Personal availability record"
                    className="personal-calendar-compact-summary"
                >
                    <div className="personal-calendar-compact-main">
                        <div className="personal-calendar-compact-identity">
                            <div className="personal-calendar-compact-date-status">
                                <time
                                    id="personal-availability-action-date"
                                    dateTime={selected_date}
                                >
                                    {personnel_date(selected_date)}
                                </time>
                                {person && (
                                    <PersonnelStatus
                                        availability
                                        status={selected?.status}
                                    />
                                )}
                            </div>
                            {person ? (
                                <p className="sr-only">{person.name}</p>
                            ) : (
                                <p className="text-xs text-red-700">
                                    Personnel record unavailable.
                                </p>
                            )}
                        </div>
                        {!tablet_action && (
                            <div className="personal-calendar-compact-action">
                                {availability_action}
                            </div>
                        )}
                    </div>
                    {selected && (
                        <CompactAvailabilityNotes
                            key={selected_date}
                            notes={selected.notes?.trim()}
                            updated_label={
                                Number.isFinite(updated)
                                    ? updated_format.format(updated)
                                    : "Not recorded"
                            }
                        />
                    )}
                </section>
            )}
            <div className="personal-calendar-panel personal-calendar-main-panel">
                <div className="personal-calendar-header personal-calendar-unified-header mb-4">
                    <h2 className="sr-only">My availability</h2>
                    <div className="personal-calendar-month-controls">
                        <button
                            type="button"
                            className="personal-calendar-nav-arrow"
                            aria-label="Previous month"
                            disabled={saving || month === "0001-01"}
                            onClick={() => move_month(-1)}
                        >
                            <ChevronLeft size={20} aria-hidden="true" />
                        </button>
                        <MonthPicker
                            value={month}
                            disabled={saving}
                            on_change={(value) => on_select(`${value}-01`)}
                        />
                        <button
                            type="button"
                            className="personal-calendar-nav-arrow"
                            aria-label="Next month"
                            disabled={saving || month === "9999-12"}
                            onClick={() => move_month(1)}
                        >
                            <ChevronRight size={20} aria-hidden="true" />
                        </button>
                    </div>
                    <Button
                        variant="secondary"
                        className="personal-calendar-header-today"
                        onClick={() => on_select(today)}
                        disabled={saving}
                    >
                        Today
                    </Button>
                </div>
                <div className="personal-calendar-grid mt-3">
                    {day_names.map((name) => (
                        <span
                            key={name}
                            className="py-1 text-center text-xs font-medium text-slate-500"
                        >
                            {name}
                        </span>
                    ))}
                    {Array.from({ length: cell_count }, (_, index) => {
                        const day = index - leading + 1;
                        if (day < 1 || day > last.getUTCDate())
                            return (
                                <span
                                    key={`blank-${index}`}
                                    aria-hidden="true"
                                />
                            );
                        const date = `${month}-${String(day).padStart(2, "0")}`;
                        const status =
                            by_date.get(date)?.status || "Not recorded";
                        const tone =
                            status === "Available"
                                ? "available"
                                : status === "Unavailable"
                                  ? "unavailable"
                                  : "empty";
                        return (
                            <button
                                key={date}
                                type="button"
                                data-date={date}
                                data-status={tone}
                                aria-label={`${date}: ${status}`}
                                aria-pressed={date === selected_date}
                                aria-current={
                                    date === today ? "date" : undefined
                                }
                                disabled={saving}
                                className="personal-calendar-day"
                                onClick={() => on_select(date)}
                            >
                                <span>{day}</span>
                                <span
                                    className="personal-calendar-dot"
                                    aria-hidden="true"
                                />
                            </button>
                        );
                    })}
                </div>
                <div
                    className="personal-calendar-legend mt-4"
                    aria-label="Calendar legend"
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
            {!compact_action && (
                <section
                    aria-label="Personal availability record"
                    className="personal-calendar-panel personal-calendar-date-panel flex min-w-0 flex-col gap-4"
                >
                    <div className="personal-calendar-header personal-calendar-date-header personal-calendar-date-summary">
                        <div className="min-w-0 personal-calendar-detail-date">
                            <p className="personal-calendar-date-label text-xs font-medium">
                                Selected date
                            </p>
                            <h3 className="mt-1 text-lg font-semibold text-white">
                                <time dateTime={selected_date}>
                                    {personnel_date(selected_date)}
                                </time>
                            </h3>
                        </div>
                        {availability_action}
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <p className="min-w-0 break-words font-semibold text-slate-900">
                                {person?.name ?? "Personnel record unavailable"}
                            </p>
                            {person && (
                                <PersonnelStatus
                                    availability
                                    status={selected?.status}
                                />
                            )}
                        </div>
                        {selected && (
                            <p className="mt-1.5 text-xs text-slate-500">
                                Last updated:{" "}
                                {Number.isFinite(updated)
                                    ? updated_format.format(updated)
                                    : "Not recorded"}
                            </p>
                        )}
                    </div>
                    {selected ? (
                        selected.notes?.trim() && (
                            <div className="min-w-0 border-t border-slate-200 pt-3">
                                <p className="text-xs font-medium text-slate-500">
                                    Notes
                                </p>
                                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">
                                    {selected.notes.trim()}
                                </p>
                            </div>
                        )
                    ) : (
                        <>
                            <p className="text-sm text-slate-600">
                                {person
                                    ? "No availability has been recorded for this date."
                                    : "Your employee record could not be loaded. Contact an administrator."}
                            </p>
                        </>
                    )}
                </section>
            )}
        </section>
    );
}

function CompactAvailabilityNotes({
    notes,
    updated_label,
}: {
    notes?: string;
    updated_label: string;
}) {
    const [expanded, set_expanded] = useState(false);
    const content_id = useId();

    return (
        <div className="personal-calendar-compact-notes">
            <div className="personal-calendar-compact-meta">
                <p className="personal-calendar-compact-updated">
                    Last updated: {updated_label}
                </p>
                {notes && (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={content_id}
                        onClick={() => set_expanded((current) => !current)}
                        className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded text-xs font-medium text-[#1d4ed8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
                    >
                        {expanded ? "Hide notes" : "View notes"}
                        {expanded ? (
                            <ChevronUp size={14} aria-hidden="true" />
                        ) : (
                            <ChevronDown size={14} aria-hidden="true" />
                        )}
                    </button>
                )}
            </div>
            {notes && (
                <p
                    id={content_id}
                    hidden={!expanded}
                    className="whitespace-pre-wrap break-words text-sm text-slate-700 [overflow-wrap:anywhere]"
                >
                    {expanded ? notes : null}
                </p>
            )}
        </div>
    );
}
