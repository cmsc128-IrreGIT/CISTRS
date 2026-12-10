import { useState } from "react";
import { Link } from "react-router";
import { useRestockMonitor } from "../hooks/use_recent_system_activity";
import { INVENTORY_REQUESTS_PATH } from "../../inventory/constants/inventory_constants";
import StatusBadge from "../../../shared/components/ui/status_badge";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";
import DashboardTable from "./dashboard_table";
import DashboardViewHeading from "./dashboard_view_heading";
import { restock_monitor_rows } from "../utils/dashboard_role_alerts";

export default function RestockMonitorCard({
    account_id,
}: {
    account_id?: string;
}) {
    const [view, set_view] = useState("all");
    const { rows, loading, error, reload } = useRestockMonitor(
        account_id,
        view,
    );
    const selected = restock_monitor_rows(rows, view);
    return (
        <DashboardPanel
            title="Restock requests"
            title_control={
                <DashboardViewHeading
                    title="Restock requests"
                    value={view}
                    options={[
                        { value: "all", label: "Pending requests" },
                        { value: "APPROVED", label: "Approved requests" },
                        { value: "RETURNED", label: "Returned requests" },
                    ]}
                    on_change={set_view}
                />
            }
            footer={{ label: "View requests", to: INVENTORY_REQUESTS_PATH }}
        >
            {loading ? (
                <p role="status" className="text-sm text-slate-600">
                    Loading stock requests…
                </p>
            ) : error ? (
                <div role="alert" className="text-sm text-slate-600">
                    Stock requests could not be loaded.{" "}
                    <button
                        type="button"
                        className="text-link font-semibold"
                        onClick={reload}
                    >
                        Retry requests
                    </button>
                </div>
            ) : (
                <>
                    {selected.length === 100 && (
                        <p className="mb-2 text-xs text-slate-600">
                            Latest 100 matching requests
                        </p>
                    )}
                    <DashboardTable
                        key={view}
                        caption="Restock requests"
                        scroll
                        headers={["Item", "Needed by", "Status"]}
                        empty="No requests in this view."
                        rows={selected.map((row) => ({
                            id: row.request_UUID,
                            cells: [
                                <>
                                    <Link
                                        className="text-link"
                                        to={INVENTORY_REQUESTS_PATH}
                                    >
                                        {row.part.part_name}
                                    </Link>
                                    <p className="text-xs text-slate-600">
                                        {row.quantity}{" "}
                                        {row.part.unit_of_measure}
                                    </p>
                                </>,
                                row.needed_by ? (
                                    <DashboardDate value={row.needed_by} />
                                ) : (
                                    "—"
                                ),
                                <StatusBadge
                                    tone={
                                        row.status === "PENDING"
                                            ? "warning"
                                            : row.status === "APPROVED"
                                              ? "success"
                                              : "neutral"
                                    }
                                >
                                    {row.status === "PENDING"
                                        ? "Pending"
                                        : row.status === "APPROVED"
                                          ? "Approved"
                                          : "Returned"}
                                </StatusBadge>,
                            ],
                        }))}
                    />
                </>
            )}
        </DashboardPanel>
    );
}
