import { useState, type ReactNode } from "react";
import DashboardViewHeading from "./dashboard_view_heading";
import DashboardDate from "./dashboard_date";
import DashboardPanel from "./dashboard_panel";
import DashboardTable from "./dashboard_table";

export type ActivitySource =
    | "Inventory"
    | "Maintenance"
    | "Logbook"
    | "Aircraft"
    | "Personnel"
    | "Availability"
    | "System Management";

const source_styles: Record<ActivitySource, string> = {
    Inventory: "bg-blue-50 text-blue-800 ring-blue-200",
    Maintenance: "bg-violet-50 text-violet-800 ring-violet-200",
    Logbook: "bg-teal-50 text-teal-800 ring-teal-200",
    Aircraft: "bg-slate-100 text-slate-700 ring-slate-300",
    Personnel: "bg-indigo-50 text-indigo-800 ring-indigo-200",
    Availability: "bg-green-50 text-green-800 ring-green-200",
    "System Management": "bg-slate-100 text-slate-700 ring-slate-300",
};

export type Activity = {
    source: ActivitySource;
    id: string;
    date: string;
    activity: ReactNode;
    reference: string;
    processed_by?: string;
};

export type ActivityView = {
    source: ActivitySource;
    history_to: string;
    notice?: ReactNode;
};

export default function RecentActivityTable({
    rows,
    history_to,
    notice,
    views = [],
    history_label = "View history",
}: {
    rows: Activity[];
    history_to?: string;
    notice?: ReactNode;
    views?: ActivityView[];
    history_label?: string;
}) {
    const [selected, set_selected] = useState("all");
    const view = views.find(({ source }) => source === selected);
    const value = view ? selected : "all";
    const allowed = views.length
        ? rows.filter((row) =>
              views.some(({ source }) => source === row.source),
          )
        : rows;
    const visible = allowed
        .filter((row) => value === "all" || row.source === value)
        .sort(
            (first, second) => Date.parse(second.date) - Date.parse(first.date),
        );
    const destination = view?.history_to ?? history_to;
    return (
        <DashboardPanel
            title="Recent activity"
            className="dashboard-activity"
            title_control={
                views.length > 1 ? (
                    <DashboardViewHeading
                        title="Recent activity"
                        value={value}
                        options={[
                            { value: "all", label: "All activity" },
                            ...views.map(({ source }) => ({
                                value: source,
                                label: `${source} activity`,
                            })),
                        ]}
                        on_change={set_selected}
                    />
                ) : undefined
            }
            footer={
                destination
                    ? {
                          label: view ? "View history" : history_label,
                          to: destination,
                      }
                    : undefined
            }
        >
            {notice}
            {(view ? [view] : views).map(
                ({ source, notice: source_notice }) => (
                    <div key={source}>{source_notice}</div>
                ),
            )}
            <DashboardTable
                key={value}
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
                rows={visible.map(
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
