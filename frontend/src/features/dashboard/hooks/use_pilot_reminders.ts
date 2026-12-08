import { useEffect, useState } from "react";
import { api } from "../../../shared/api/client";
import type { PersonnelEmployeeResponse } from "../../personnel/types/personnel_types";

export default function usePilotReminders(
    employee_id?: string,
    account_id?: string,
) {
    const [attempt, set_attempt] = useState(0);
    const [result, set_result] = useState<{
        key: string;
        record: PersonnelEmployeeResponse | null;
        error: boolean;
    }>();
    const key = `${account_id ?? ""}:${employee_id ?? ""}:${attempt}`;
    useEffect(() => {
        if (!employee_id) return;
        const controller = new AbortController();
        void api<PersonnelEmployeeResponse>(
            `/personnel/record-view/${encodeURIComponent(employee_id)}`,
            { signal: controller.signal },
        )
            .then((record) => {
                if (record.emp_UUID !== employee_id)
                    throw new Error("Invalid personal record");
                if (!controller.signal.aborted)
                    set_result({ key, record, error: false });
            })
            .catch(() => {
                if (!controller.signal.aborted)
                    set_result({ key, record: null, error: true });
            });
        return () => controller.abort();
    }, [employee_id, key]);
    const current = employee_id && result?.key === key ? result : undefined;
    return {
        record: current?.record ?? null,
        loading: Boolean(employee_id && !current),
        error: Boolean(current?.error),
        reload: () => set_attempt((value) => value + 1),
    };
}
