import { useState } from "react";
import { Link } from "react-router";
import type { AircraftRecord } from "../../aircraft/types/aircraft_types";
import DashboardViewHeading from "./dashboard_view_heading";
import DashboardTable from "./dashboard_table";
import StatusBadge from "../../../shared/components/ui/status_badge";
import AircraftComplianceAlerts from "./aircraft_compliance_alerts";
import { aircraft_requires_attention } from "../utils/dashboard_alerts";
import DonutChart from "../../../shared/components/charts/donut_chart";
import type { DonutChartEntry } from "../../../shared/components/charts/donut_chart";
import DashboardPanel from "./dashboard_panel";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import Button from "../../../shared/components/ui/button";

export default function AircraftStatusCard({
    data,
    aircraft,
    loading = false,
    error = "",
    on_retry,
}: {
    data: DonutChartEntry[];
    aircraft: AircraftRecord[];
    loading?: boolean;
    error?: string;
    on_retry?: () => void;
}) {
    const [view, set_view] = useState("all");
    const attention = aircraft.filter((row) =>
        aircraft_requires_attention(row.status),
    );
    return (
        <DashboardPanel
            title="Aircraft status"
            title_control={
                !loading && !error ? (
                    <DashboardViewHeading
                        title="Aircraft status"
                        value={view}
                        on_change={set_view}
                        options={[
                            {
                                value: "all",
                                label: "Fleet overview",
                                count: aircraft.length,
                            },
                            {
                                value: "attention",
                                label: "Requires attention",
                                count: attention.length,
                            },
                            { value: "compliance", label: "Compliance alerts" },
                        ]}
                    />
                ) : undefined
            }
            footer={{ label: "View aircraft", to: "/aircraft" }}
        >
            {loading ? (
                <ScreenLoading compact label="Loading aircraft..." />
            ) : error ? (
                <div role="alert">
                    <p className="text-sm text-red-700">{error}</p>
                    <Button variant="ghost" onClick={on_retry}>
                        Retry aircraft
                    </Button>
                </div>
            ) : view === "attention" ? (
                <DashboardTable
                    caption="Aircraft requiring attention"
                    headers={["Aircraft", "Status"]}
                    scroll
                    empty="No aircraft requiring attention."
                    rows={attention.map((row) => ({
                        id: row.aircraft_UUID,
                        cells: [
                            <Link
                                className="text-link"
                                to={`/aircraft/${row.aircraft_UUID}`}
                            >
                                {row.registration}
                            </Link>,
                            <StatusBadge
                                tone={
                                    /aog|out of service|unairworthy/i.test(
                                        row.status,
                                    )
                                        ? "danger"
                                        : "warning"
                                }
                            >
                                {row.status}
                            </StatusBadge>,
                        ],
                    }))}
                />
            ) : view === "compliance" ? (
                <AircraftComplianceAlerts aircraft={aircraft} />
            ) : data.some((entry) => entry.value > 0) ? (
                <div className="dashboard-aircraft">
                    <DonutChart
                        data={data}
                        label="Aircraft counts by status"
                        compact
                        summary_legend
                        total_label="Total aircraft"
                    />
                </div>
            ) : (
                <p className="py-2 text-sm text-slate-600">
                    No aircraft status data yet.
                </p>
            )}
        </DashboardPanel>
    );
}
