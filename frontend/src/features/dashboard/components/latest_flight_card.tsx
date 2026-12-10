import { Plane } from "lucide-react";
import { Link } from "react-router";
import LogbookStatusBadge from "../../logbook/components/logbook_status_badge";
import type { LogbookEntry } from "../../logbook/types/logbook_types";
import { latest_assigned_flight } from "../utils/latest_assigned_flight";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";

export default function LatestFlightCard({
    records,
    employee_id,
    loading,
    error,
    reload,
}: {
    records: readonly LogbookEntry[];
    employee_id: string;
    loading: boolean;
    error: string | null;
    reload: () => void;
}) {
    const latest = latest_assigned_flight(records, employee_id);
    return (
        <DashboardPanel
            title="Latest flight"
            className="dashboard-pilot-latest-flight"
            footer={{ label: "View logbook", to: "/logbook" }}
        >
            {loading ? (
                <p role="status" className="text-sm text-slate-600">
                    Loading flight records…
                </p>
            ) : error ? (
                <p role="alert" className="text-sm text-slate-600">
                    Could not load flight records.{" "}
                    <button
                        type="button"
                        className="text-link font-semibold"
                        onClick={reload}
                    >
                        Retry logbook
                    </button>
                </p>
            ) : latest ? (
                <div className="dashboard-latest-flight-summary space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                            <Link
                                to={`/logbook/${encodeURIComponent(latest.record.sector_UUID)}`}
                                className="text-link flex w-fit max-w-full items-center gap-2 text-lg font-semibold"
                            >
                                <Plane
                                    size={18}
                                    className="shrink-0"
                                    aria-hidden="true"
                                />
                                <span className="min-w-0 wrap-anywhere">
                                    {latest.record.route || "Not recorded"}
                                </span>
                            </Link>
                            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-600">
                                <span className="wrap-anywhere">
                                    {latest.record.aircraft.registration}
                                </span>
                                <span aria-hidden="true">·</span>
                                <DashboardDate
                                    value={latest.record.flight_date}
                                />
                            </p>
                        </div>
                        <LogbookStatusBadge
                            status={latest.record.flight_status.status_name}
                        />
                    </div>
                    <dl className="dashboard-latest-flight-fields grid grid-cols-2 gap-3 border-t border-[#dbe3ed] pt-3 text-sm">
                        <div className="min-w-0">
                            <dt className="text-xs text-slate-600">
                                Flight type
                            </dt>
                            <dd className="mt-1 font-medium wrap-anywhere">
                                {latest.record.flight_type?.type_name ||
                                    "Not recorded"}
                            </dd>
                        </div>
                        <div className="min-w-0">
                            <dt className="text-xs text-slate-600">
                                Crew assignment
                            </dt>
                            <dd className="mt-1 font-medium wrap-anywhere">
                                {latest.assignment}
                            </dd>
                        </div>
                    </dl>
                </div>
            ) : (
                <p className="text-sm text-slate-600">
                    No assigned flights recorded.
                </p>
            )}
        </DashboardPanel>
    );
}
