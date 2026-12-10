import { useEffect, useState } from "react";
import { get_open_restock_request_count } from "../../inventory/services/inventory_services";

type Result = { key: string; count: number | null; error: boolean };

export default function useOpenRestockCount(account_id?: string) {
    const [attempt, set_attempt] = useState(0);
    const [result, set_result] = useState<Result>();
    const key = `${account_id ?? ""}:${attempt}`;

    useEffect(() => {
        if (!account_id) return;
        const controller = new AbortController();
        void get_open_restock_request_count(controller.signal)
            .then((count) => {
                if (!controller.signal.aborted)
                    set_result({ key, count, error: false });
            })
            .catch(() => {
                if (!controller.signal.aborted)
                    set_result({ key, count: null, error: true });
            });
        return () => controller.abort();
    }, [account_id, key]);

    const current = account_id && result?.key === key ? result : undefined;
    return {
        count: current?.count ?? null,
        loading: Boolean(account_id && !current),
        error: Boolean(current?.error),
        reload: () => set_attempt((value) => value + 1),
    };
}
