import { useEffect, useState } from "react";
import ErrorState from "../../../shared/components/feedback/error_state";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import DataTable from "../../../shared/components/ui/data_table";
import {
    aircraft_status_history_service,
    type AircraftStatusHistoryRecord,
} from "../services/aircraft_status_history_service";
import AircraftStatusBadge from "./aircraft_status_badge";

const date_time_format = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Manila",
});

type HistoryState =
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; rows: AircraftStatusHistoryRecord[] };

export function AircraftStatusHistory({
    aircraft_id,
}: {
    aircraft_id: string;
}) {
    return <StatusHistoryTable key={aircraft_id} aircraft_id={aircraft_id} />;
}

function StatusHistoryTable({ aircraft_id }: { aircraft_id: string }) {
    const [state, set_state] = useState<HistoryState>({ status: "loading" });
    const [attempt, set_attempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        void aircraft_status_history_service
            .list(aircraft_id, controller.signal)
            .then((rows) => {
                if (!controller.signal.aborted)
                    set_state({ status: "ready", rows });
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) {
                    set_state({
                        status: "error",
                        message:
                            error instanceof Error
                                ? error.message
                                : "Unable to load status history.",
                    });
                }
            });
        return () => controller.abort();
    }, [aircraft_id, attempt]);

    if (state.status === "loading") {
        return <ScreenLoading compact label="Loading status history..." />;
    }
    if (state.status === "error") {
        return (
            <ErrorState
                title="Unable to load status history"
                description={state.message}
                on_retry={() => {
                    set_state({ status: "loading" });
                    set_attempt((value) => value + 1);
                }}
            />
        );
    }

    return (
        <div className="space-y-3">
            <h3 className="text-base font-semibold text-[#0b2238]">
                Aircraft status history
            </h3>
            <DataTable
                bounded
                inventory
                caption="Aircraft status history"
                rows={state.rows}
                get_row_key={(entry) => entry.history_UUID}
                empty_title="No status changes recorded"
                empty_description="Status changes will appear here automatically when the aircraft status is updated."
                columns={[
                    {
                        id: "date",
                        header: "Date and time (PHT)",
                        render: (entry) =>
                            date_time_format.format(new Date(entry.changed_at)),
                        cell_class_name: "whitespace-nowrap",
                    },
                    {
                        id: "previous",
                        header: "Previous status",
                        render: (entry) => (
                            <AircraftStatusBadge
                                status={entry.previous_status_name}
                            />
                        ),
                    },
                    {
                        id: "status",
                        header: "New status",
                        render: (entry) => (
                            <AircraftStatusBadge
                                status={entry.new_status_name}
                            />
                        ),
                    },
                    {
                        id: "actor",
                        header: "Changed by",
                        render: (entry) =>
                            entry.actor_name || entry.actor_username,
                    },
                ]}
            />
        </div>
    );
}
