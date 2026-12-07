import { api } from "../../../shared/api/client";

export type AircraftStatusHistoryRecord = {
    history_UUID: string;
    aircraft_UUID: string;
    previous_status_UUID: string;
    previous_status_name: string;
    new_status_UUID: string;
    new_status_name: string;
    actor_emp_UUID: string;
    actor_account_UUID: string;
    actor_username: string;
    actor_name: string;
    changed_at: string;
};

export type RecentAircraftStatusHistoryRecord = AircraftStatusHistoryRecord & {
    aircraft: { registration: string };
};

export const aircraft_status_history_service = {
    recent(signal?: AbortSignal) {
        return api<RecentAircraftStatusHistoryRecord[]>(
            "/aircraft/status-history",
            { signal },
        );
    },
    list(aircraft_id: string, signal?: AbortSignal) {
        return api<AircraftStatusHistoryRecord[]>(
            `/aircraft/${encodeURIComponent(aircraft_id)}/status-history`,
            { signal },
        );
    },
};
