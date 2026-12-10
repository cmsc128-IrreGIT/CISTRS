import { useState } from "react";
import { Plane } from "lucide-react";
import { maintenance_deadline_label } from "../utils/maintenance_deadline_label";
import { Link } from "react-router";
import StatusBadge from "../../../shared/components/ui/status_badge";
import type { MaintenanceSummaryRecord } from "../../maintenance/utils/maintenance_summary";
import Button from "../../../shared/components/ui/button";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";
import DashboardViewHeading from "./dashboard_view_heading";
import { maintenance_due_soon } from "../utils/dashboard_alerts";

const pending_tasks_path = "/maintenance";

export default function PendingMaintenanceCard({
    maintenance,
    loading = false,
    error = "",
    on_retry,
    show_count = false,
}: {
    maintenance: MaintenanceSummaryRecord[];
    loading?: boolean;
    error?: string;
    on_retry?: () => void;
    show_count?: boolean;
}) {
    const [view, set_view] = useState("all");
    const overdue_records = maintenance.filter((row) => row.overdue);
    const due_soon = maintenance.filter((record) =>
        maintenance_due_soon(record),
    );
    const visible =
        view === "overdue"
            ? overdue_records
            : view === "soon"
              ? due_soon
              : maintenance;
    const sorted = [...visible].sort(
        (first, second) =>
            Number(second.overdue) - Number(first.overdue) ||
            Number(maintenance_due_soon(second)) -
                Number(maintenance_due_soon(first)) ||
            (first.due_date || "9999").localeCompare(second.due_date || "9999"),
    );
    return (
        <DashboardPanel
            title="Pending Maintenance"
            title_control={
                !loading && !error ? (
                    <DashboardViewHeading
                        title="Pending Maintenance"
                        value={view}
                        on_change={set_view}
                        options={[
                            {
                                value: "all",
                                label: "All pending",
                                count: maintenance.length,
                            },
                            {
                                value: "overdue",
                                label: "Overdue",
                                count: overdue_records.length,
                            },
                            {
                                value: "soon",
                                label: "Due soon",
                                count: due_soon.length,
                            },
                        ]}
                    />
                ) : undefined
            }
            header_end={
                show_count && !loading && !error ? (
                    <span className="text-xs font-semibold tabular-nums text-slate-600">
                        {visible.length}{" "}
                        {view === "all" ? "pending" : "records"}
                    </span>
                ) : undefined
            }
            footer={{
                label: "View records",
                to: pending_tasks_path,
            }}
        >
            {loading ? (
                <p className="text-sm text-slate-600">Loading maintenance...</p>
            ) : error ? (
                <div role="alert">
                    <p className="text-sm text-red-700">{error}</p>
                    <Button variant="ghost" onClick={on_retry}>
                        Retry maintenance
                    </Button>
                </div>
            ) : sorted.length ? (
                <div
                    role="region"
                    aria-label="Pending maintenance list"
                    tabIndex={0}
                    className="thin-scrollbar dashboard-scroll dashboard-maintenance-list rounded-md"
                >
                    <ul className="space-y-2">
                        {sorted.map((record) => {
                            const overdue = record.overdue;
                            const soon = maintenance_due_soon(record);
                            return (
                                <li
                                    key={record.id}
                                    data-alert-tone={
                                        overdue
                                            ? "danger"
                                            : soon
                                              ? "warning"
                                              : undefined
                                    }
                                    className="dashboard-maintenance-entry rounded-md bg-[#f4f7fa] p-2.5"
                                >
                                    <div className="min-w-0">
                                        <Link
                                            to={`/maintenance/${record.id}`}
                                            className="dashboard-maintenance-entry-title text-sm font-semibold text-link"
                                            title={record.title}
                                        >
                                            {record.title}
                                        </Link>
                                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
                                            <Plane
                                                size={13}
                                                aria-hidden="true"
                                                className="shrink-0"
                                            />
                                            <span>
                                                {record.aircraft ||
                                                    "Unassigned aircraft"}
                                            </span>
                                            {record.maintenance_type && (
                                                <>
                                                    <span aria-hidden="true">
                                                        ·
                                                    </span>
                                                    <span>
                                                        {
                                                            record.maintenance_type
                                                        }
                                                    </span>
                                                </>
                                            )}
                                        </p>
                                    </div>
                                    <div className="dashboard-maintenance-entry-meta">
                                        <div className="flex justify-end">
                                            <StatusBadge
                                                variant="prominent"
                                                tone={
                                                    overdue
                                                        ? "danger"
                                                        : soon
                                                          ? "warning"
                                                          : record.status ===
                                                              "Current"
                                                            ? "success"
                                                            : "neutral"
                                                }
                                            >
                                                {maintenance_deadline_label(
                                                    record,
                                                    soon,
                                                )}
                                            </StatusBadge>
                                        </div>
                                        <p className="text-xs text-slate-600">
                                            {record.due_date ? (
                                                <>
                                                    Due:{" "}
                                                    <DashboardDate
                                                        value={record.due_date}
                                                    />
                                                </>
                                            ) : record.due_hours != null ? (
                                                `Due at ${record.due_hours} h`
                                            ) : (
                                                "Due date not recorded"
                                            )}
                                        </p>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ) : (
                <p className="py-2 text-sm text-slate-600">
                    {view === "all"
                        ? "No pending maintenance records."
                        : "No maintenance records in this view."}
                </p>
            )}
        </DashboardPanel>
    );
}
