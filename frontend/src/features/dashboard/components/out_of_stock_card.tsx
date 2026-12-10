import { useState } from "react";
import { Link } from "react-router";
import StatusBadge from "../../../shared/components/ui/status_badge";
import type { InventoryItem } from "../../inventory/types/inventory_types";
import { get_stock_status } from "../../inventory/utils/stock_status";
import { expiry_alert } from "../utils/dashboard_alerts";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";
import DashboardTable from "./dashboard_table";
import DashboardViewHeading from "./dashboard_view_heading";

export default function StockAlertsCard({
    items,
    show_count = false,
}: {
    items: InventoryItem[];
    show_count?: boolean;
}) {
    const [view, set_view] = useState("all");
    const out = items.filter(
        (item) => get_stock_status(item) === "out_of_stock",
    );
    const low = items.filter((item) => get_stock_status(item) === "low_stock");
    const expiry = items.filter((item) => expiry_alert(item.expiry_date));
    const visible =
        view === "out"
            ? out
            : view === "low"
              ? low
              : view === "expiry"
                ? expiry
                : items;
    return (
        <DashboardPanel
            title="Stock alerts"
            title_control={
                <DashboardViewHeading
                    title="Stock alerts"
                    value={view}
                    on_change={set_view}
                    options={[
                        {
                            value: "all",
                            label: "All alerts",
                            count: items.length,
                        },
                        {
                            value: "out",
                            label: "Out of stock",
                            count: out.length,
                        },
                        { value: "low", label: "Low stock", count: low.length },
                        {
                            value: "expiry",
                            label: "Expiry alerts",
                            count: expiry.length,
                        },
                    ]}
                />
            }
            header_end={
                show_count ? (
                    <span className="text-xs font-semibold tabular-nums text-slate-600">
                        {visible.length}{" "}
                        {visible.length === 1 ? "alert" : "alerts"}
                    </span>
                ) : undefined
            }
            footer={{ label: "View inventory", to: "/inventory" }}
        >
            <DashboardTable
                caption="Stock alerts"
                scroll
                headers={["Item", "Available", "Status"]}
                empty={
                    view === "all"
                        ? "No stock alerts."
                        : "No alerts in this view."
                }
                rows={visible.map((item) => {
                    const status = get_stock_status(item);
                    const expires = expiry_alert(item.expiry_date);
                    return {
                        id: item.part_UUID,
                        alert_tone:
                            status === "out_of_stock" || expires === "expired"
                                ? ("danger" as const)
                                : status === "low_stock" || expires
                                  ? ("warning" as const)
                                  : undefined,
                        cells: [
                            <Link
                                to={`/inventory/${item.part_UUID}`}
                                className="text-link"
                            >
                                {item.part_name}
                            </Link>,
                            `${item.total_quantity} ${item.unit_of_measure || (item.total_quantity === 1 ? "unit" : "units")}`,
                            <div className="flex flex-col items-start gap-1">
                                {status !== "in_stock" && (
                                    <StatusBadge
                                        variant="prominent"
                                        tone={
                                            status === "out_of_stock"
                                                ? "danger"
                                                : "warning"
                                        }
                                    >
                                        {status === "out_of_stock"
                                            ? "Out of stock"
                                            : "Low stock"}
                                    </StatusBadge>
                                )}
                                {expires && (
                                    <>
                                        <StatusBadge
                                            variant="prominent"
                                            tone={
                                                expires === "expired"
                                                    ? "danger"
                                                    : "warning"
                                            }
                                        >
                                            {expires === "expired"
                                                ? "Expired"
                                                : "Expiring"}
                                        </StatusBadge>
                                        <span className="text-xs text-slate-600">
                                            <DashboardDate
                                                value={item.expiry_date ?? ""}
                                            />
                                        </span>
                                    </>
                                )}
                            </div>,
                        ],
                    };
                })}
            />
        </DashboardPanel>
    );
}
