import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { NotificationItem } from "../../../shared/api/client";
import type { AvailabilityRecordExtended } from "../../personnel/hooks/use_availability";
import type usePilotReminders from "../hooks/use_pilot_reminders";
import type { useFlightReminders } from "../hooks/use_recent_system_activity";
import { personal_qualification_alerts } from "../utils/dashboard_role_alerts";
import StatusBadge from "../../../shared/components/ui/status_badge";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";
import DashboardViewHeading from "./dashboard_view_heading";
import PersonalAvailabilityWidget from "./personal_availability_widget";

export function ReminderNotice({
    loading,
    error,
    reload,
    label,
}: {
    loading: boolean;
    error: boolean | string;
    reload: () => void;
    label: string;
}) {
    if (loading)
        return (
            <p role="status" className="text-sm text-slate-600">
                Loading {label}…
            </p>
        );
    if (error)
        return (
            <p role="alert" className="text-sm text-slate-600">
                Could not load {label}.{" "}
                <button
                    type="button"
                    className="text-link font-semibold"
                    onClick={reload}
                >
                    Retry {label}
                </button>
            </p>
        );
    return null;
}

export function ReminderNotificationRows({
    rows,
}: {
    rows: NotificationItem[];
}) {
    return (
        <ul className="divide-y divide-[#dbe3ed]">
            {rows.map((row) => (
                <li key={row.recipient_UUID} className="py-2 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-1">
                        <span className="font-medium">{row.title}</span>
                        <StatusBadge
                            tone={
                                row.severity === "Critical"
                                    ? "danger"
                                    : row.severity === "Warning"
                                      ? "warning"
                                      : "info"
                            }
                        >
                            {row.severity}
                        </StatusBadge>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 wrap-anywhere">
                        {row.message}
                    </p>
                </li>
            ))}
        </ul>
    );
}

export default function PersonalRemindersCard({
    today,
    employee_id,
    value,
    records,
    availability_loading,
    availability_error,
    reload_availability,
    reminders,
    flight,
    show_flight,
    split = false,
    latest_flight,
}: {
    today: Date;
    employee_id?: string;
    value: ReactNode;
    records: AvailabilityRecordExtended[];
    availability_loading: boolean;
    availability_error: string | null;
    reload_availability: () => void;
    reminders: ReturnType<typeof usePilotReminders>;
    flight: ReturnType<typeof useFlightReminders>;
    show_flight: boolean;
    split?: boolean;
    latest_flight?: ReactNode;
}) {
    const [view, set_view] = useState("all");
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const upcoming = records
        .filter((row) => row.personnel === employee_id && row.date > date)
        .sort((a, b) => a.date.localeCompare(b.date));
    const alerts = personal_qualification_alerts(reminders.record, today);
    const selected = alerts.filter(
        (row) => view === "all" || row.kind === view,
    );
    const show_qualifications = [
        "all",
        "licences",
        "medical",
        "training",
    ].includes(view);
    const show_availability = !split && (view === "all" || view === "upcoming");
    const show_notifications =
        show_flight && (view === "all" || view === "flight");
    const qualification_to =
        view === "licences"
            ? "/personnel/me?tab=licenses"
            : view === "medical"
              ? "/personnel/me?tab=medical"
              : view === "training"
                ? "/personnel/me?tab=training"
                : undefined;
    const title = split ? "My reminders" : "My availability & reminders";
    const availability_panel = split && (
        <DashboardPanel
            title="My availability"
            header_end={
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    Today {value}
                </span>
            }
            footer={{
                label: "Manage availability",
                to: "/personnel/availability",
            }}
        >
            <ReminderNotice
                loading={availability_loading}
                error={availability_error ?? false}
                reload={reload_availability}
                label="availability"
            />
            {!availability_loading && !availability_error && (
                <PersonalAvailabilityWidget
                    today={today}
                    employee_id={employee_id}
                    records={records}
                />
            )}
        </DashboardPanel>
    );
    const reminder_panel = (
        <DashboardPanel
            title={title}
            className={split ? "dashboard-pilot-reminders" : ""}
            title_control={
                <DashboardViewHeading
                    title={title}
                    value={view}
                    options={[
                        { value: "all", label: "All reminders" },
                        ...(!split
                            ? [
                                  {
                                      value: "upcoming",
                                      label: "Upcoming availability",
                                  },
                              ]
                            : []),
                        { value: "licences", label: "Licence reminders" },
                        { value: "medical", label: "Medical reminders" },
                        { value: "training", label: "Training reminders" },
                        ...(show_flight
                            ? [{ value: "flight", label: "Flight reminders" }]
                            : []),
                    ]}
                    on_change={set_view}
                />
            }
            footer={
                qualification_to
                    ? { label: "View my records", to: qualification_to }
                    : view === "flight"
                      ? { label: "View notifications", to: "/notifications" }
                      : split
                        ? { label: "View my records", to: "/personnel/me" }
                        : {
                              label: "Manage availability",
                              to: "/personnel/availability",
                          }
            }
        >
            <div
                key={view}
                className="dashboard-scroll thin-scrollbar space-y-2 text-sm"
                tabIndex={0}
                role="region"
                aria-label="Personal reminders list"
            >
                {show_availability && (
                    <>
                        <ReminderNotice
                            loading={availability_loading}
                            error={availability_error ?? false}
                            reload={reload_availability}
                            label="availability"
                        />
                        {view === "all" ? (
                            <div className="rounded-md bg-[#f4f7fa] p-2.5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <span className="font-semibold">
                                        Availability
                                    </span>
                                    {value}
                                </div>
                                <p className="mt-1 text-xs text-slate-600">
                                    <DashboardDate value={date} />
                                </p>
                            </div>
                        ) : (
                            !availability_loading &&
                            !availability_error &&
                            (upcoming.length ? (
                                <ul className="divide-y divide-[#dbe3ed]">
                                    {upcoming.map((row) => (
                                        <li
                                            key={row.id}
                                            className="flex items-center justify-between gap-2 py-2"
                                        >
                                            <DashboardDate value={row.date} />
                                            <StatusBadge
                                                tone={
                                                    row.status === "Available"
                                                        ? "success"
                                                        : "warning"
                                                }
                                            >
                                                {row.status}
                                            </StatusBadge>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-slate-600">
                                    No upcoming availability recorded.
                                </p>
                            ))
                        )}
                    </>
                )}
                {show_qualifications && (
                    <>
                        <ReminderNotice
                            loading={reminders.loading}
                            error={reminders.error}
                            reload={reminders.reload}
                            label="personal reminders"
                        />
                        {!reminders.loading &&
                            !reminders.error &&
                            (selected.length ? (
                                <ul className="divide-y divide-[#dbe3ed]">
                                    {selected.map((row) => (
                                        <li
                                            key={`${row.kind}:${row.id}`}
                                            className="py-2"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-1">
                                                <Link
                                                    className="text-link font-medium"
                                                    to={`/personnel/me?tab=${row.kind === "licences" ? "licenses" : row.kind}`}
                                                >
                                                    {row.name}
                                                </Link>
                                                <StatusBadge
                                                    tone={
                                                        row.expired
                                                            ? "danger"
                                                            : "warning"
                                                    }
                                                >
                                                    {row.expired
                                                        ? "Expired"
                                                        : "Expires soon"}
                                                </StatusBadge>
                                            </div>
                                            <p className="mt-1 text-xs text-slate-600">
                                                <DashboardDate
                                                    value={row.date}
                                                />
                                            </p>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="text-xs text-slate-600">
                                    No expired or expiring qualifications
                                    recorded within the alert window.
                                </p>
                            ))}
                    </>
                )}
                {show_notifications && (
                    <>
                        <ReminderNotice
                            loading={flight.loading}
                            error={flight.error}
                            reload={flight.reload}
                            label="flight reminders"
                        />
                        {!flight.loading &&
                            !flight.error &&
                            (flight.rows.length ? (
                                <ReminderNotificationRows rows={flight.rows} />
                            ) : view === "flight" ? (
                                <p className="text-slate-600">
                                    No unread flight reminders.
                                </p>
                            ) : null)}
                    </>
                )}
            </div>
        </DashboardPanel>
    );
    return split ? (
        <>
            {availability_panel}
            <div className="dashboard-pilot-secondary">
                {reminder_panel}
                {latest_flight}
            </div>
        </>
    ) : (
        reminder_panel
    );
}
