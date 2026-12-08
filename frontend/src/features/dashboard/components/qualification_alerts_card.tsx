import { useState } from "react";
import type { useQualificationReminders } from "../hooks/use_recent_system_activity";
import DashboardPanel from "./dashboard_panel";
import DashboardViewHeading from "./dashboard_view_heading";
import {
    ReminderNotice,
    ReminderNotificationRows,
} from "./personal_reminders_card";

export default function QualificationAlertsCard({
    feed,
}: {
    feed: ReturnType<typeof useQualificationReminders>;
}) {
    const [view, set_view] = useState("all");
    const rows = feed.rows.filter(
        (row) => view === "all" || row.event_code.startsWith(view),
    );
    return (
        <DashboardPanel
            title="Qualification alerts"
            title_control={
                <DashboardViewHeading
                    title="Qualification alerts"
                    value={view}
                    options={[
                        { value: "all", label: "All qualification alerts" },
                        { value: "PER_LIC_", label: "Licence alerts" },
                        { value: "PER_MED_", label: "Medical alerts" },
                        { value: "PER_TRN_", label: "Training alerts" },
                    ]}
                    on_change={set_view}
                />
            }
            footer={{ label: "View notifications", to: "/notifications" }}
        >
            <ReminderNotice
                loading={feed.loading}
                error={feed.error}
                reload={feed.reload}
                label="qualification alerts"
            />
            {!feed.loading &&
                !feed.error &&
                (rows.length ? (
                    <div
                        className="dashboard-scroll thin-scrollbar"
                        tabIndex={0}
                        role="region"
                        aria-label="Qualification alerts list"
                    >
                        <ReminderNotificationRows rows={rows} />
                    </div>
                ) : (
                    <p className="text-sm text-slate-600">
                        No unread qualification alerts assigned to you.
                    </p>
                ))}
        </DashboardPanel>
    );
}
