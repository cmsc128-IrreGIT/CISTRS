import { useEffect, useState } from "react";
import {
    aircraft_status_history_service,
    type RecentAircraftStatusHistoryRecord,
} from "../../aircraft/services/aircraft_status_history_service";

type Result = {
    key: string;
    rows: RecentAircraftStatusHistoryRecord[];
    error: boolean;
};

export default function useRecentAircraftActivity(employee_id?: string) {
    const [attempt, set_attempt] = useState(0);
    const [result, set_result] = useState<Result>();
    const key = `${employee_id ?? ""}:${attempt}`;

    useEffect(() => {
        if (!employee_id) return;
        const controller = new AbortController();
        void aircraft_status_history_service
            .recent(controller.signal)
            .then((rows) => {
                if (!Array.isArray(rows))
                    throw new Error("Invalid status history response");
                if (!controller.signal.aborted)
                    set_result({ key, rows, error: false });
            })
            .catch(() => {
                if (!controller.signal.aborted)
                    set_result({ key, rows: [], error: true });
            });
        return () => controller.abort();
    }, [employee_id, key]);

    const current = employee_id && result?.key === key ? result : undefined;
    return {
        rows: current?.rows ?? [],
        loading: Boolean(employee_id && !current),
        error: Boolean(current?.error),
        reload: () => set_attempt((value) => value + 1),
    };
}
