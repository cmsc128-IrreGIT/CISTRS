import type { ReactNode } from "react";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";
import DashboardTable from "./dashboard_table";

export type ActivitySource =
    "Inventory" | "Maintenance" | "Logbook" | "Aircraft";

const source_styles: Record<ActivitySource, string> = {
    Inventory: "bg-blue-50 text-blue-800 ring-blue-200",
    Maintenance: "bg-violet-50 text-violet-800 ring-violet-200",
    Logbook: "bg-teal-50 text-teal-800 ring-teal-200",
    Aircraft: "bg-slate-100 text-slate-700 ring-slate-300",
};

export type Activity = {
    source: ActivitySource;
    id: string;
    date: string;
    activity: ReactNode;
    reference: string;
    processed_by?: string;
};

export default function RecentActivityTable({
    rows,
    history_to,
    notice,
}: {
    rows: Activity[];
    history_to?: string;
    notice?: ReactNode;
}) {
    return (
        <DashboardPanel
            title="Recent activity"
            className="dashboard-activity"
            footer={
                history_to
                    ? { label: "View history", to: history_to }
                    : undefined
            }
        >
            {notice}
            <DashboardTable
                caption="Recent activity"
                scroll
                headers={[
                    "Date",
                    "Feature",
                    "Activity",
                    "Reference",
                    "Processed by",
                ]}
                empty="No recent activity recorded."
                rows={rows.map(
                    ({
                        id,
                        date,
                        source,
                        activity,
                        reference,
                        processed_by,
                    }) => ({
                        id,
                        cells: [
                            <DashboardDate value={date} />,
                            <span
                                className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${source_styles[source]}`}
                            >
                                {source}
                            </span>,
                            activity,
                            reference || "—",
                            processed_by?.trim() || "—",
                        ],
                    }),
                )}
            />
        </DashboardPanel>
    );
}
