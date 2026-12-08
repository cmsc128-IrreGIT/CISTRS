import { useCallback, useEffect, useState } from "react";
import {
    list_audit_events,
    type AuditEvent,
} from "../../audit/services/audit_service";
import { api, type NotificationItem } from "../../../shared/api/client";
import type { InventoryRequestPreview } from "../../inventory/types/inventory_types";

type RestockResponse = Omit<InventoryRequestPreview, "status"> & {
    status: "PENDING" | "APPROVED" | "REJECTED";
};

function useRecentFeed<T>(
    account_id: string | undefined,
    load: (signal: AbortSignal) => Promise<T[]>,
) {
    const [attempt, set_attempt] = useState(0);
    const [result, set_result] = useState<{
        key: string;
        rows: T[];
        error: boolean;
    }>();
    const key = `${account_id ?? ""}:${attempt}`;
    useEffect(() => {
        if (!account_id) return;
        const controller = new AbortController();
        void load(controller.signal)
            .then((rows) => {
                if (!controller.signal.aborted)
                    set_result({ key, rows, error: false });
            })
            .catch(() => {
                if (!controller.signal.aborted)
                    set_result({ key, rows: [], error: true });
            });
        return () => controller.abort();
    }, [account_id, key, load]);
    const current = account_id && result?.key === key ? result : undefined;
    return {
        rows: current?.rows ?? [],
        loading: Boolean(account_id && !current),
        error: Boolean(current?.error),
        reload: () => set_attempt((value) => value + 1),
    };
}

async function load_audit(signal: AbortSignal): Promise<AuditEvent[]> {
    const page = await list_audit_events({ limit: 200, offset: 0 }, signal);
    if (!Array.isArray(page.records))
        throw new Error("Invalid audit activity response");
    return page.records;
}

async function load_restock(
    signal: AbortSignal,
): Promise<InventoryRequestPreview[]> {
    const page = await api<{ records: RestockResponse[] }>(
        "/inventory/requests?limit=100&offset=0",
        { signal },
    );
    if (!Array.isArray(page.records))
        throw new Error("Invalid restock activity response");
    return page.records.map((row) => ({
        ...row,
        status: row.status === "REJECTED" ? "RETURNED" : row.status,
    }));
}

export function useRecentAuditActivity(account_id?: string) {
    return useRecentFeed(account_id, load_audit);
}

export function useRecentRestockActivity(account_id?: string) {
    return useRecentFeed(account_id, load_restock);
}

async function load_flight_reminders(
    signal: AbortSignal,
): Promise<NotificationItem[]> {
    const page = await api<{ items: NotificationItem[] }>(
        "/notifications?category=System&unread=true&limit=100",
        { signal },
    );
    if (!Array.isArray(page.items))
        throw new Error("Invalid notification response");
    return page.items.filter((row) =>
        ["FLT_QA_PENDING", "FUEL_DISCREPANCY"].includes(row.event_code),
    );
}

async function load_qualification_reminders(
    signal: AbortSignal,
): Promise<NotificationItem[]> {
    const page = await api<{ items: NotificationItem[] }>(
        "/notifications?category=Personnel&unread=true&limit=100",
        { signal },
    );
    if (!Array.isArray(page.items))
        throw new Error("Invalid notification response");
    return page.items.filter((row) =>
        /^(PER_LIC_|PER_MED_|PER_TRN_)/.test(row.event_code),
    );
}

export function useFlightReminders(account_id?: string) {
    return useRecentFeed(account_id, load_flight_reminders);
}

export function useQualificationReminders(account_id?: string) {
    return useRecentFeed(account_id, load_qualification_reminders);
}

// Query the selected status on the server: older pending requests must not be
// hidden by newer approved/returned entries in the general activity feed.
export function useRestockMonitor(
    account_id: string | undefined,
    view: string,
) {
    const status =
        view === "all"
            ? "PENDING"
            : view === "RETURNED"
              ? "REJECTED"
              : "APPROVED";
    const load = useCallback(
        async (signal: AbortSignal) => {
            const page = await api<{ records: RestockResponse[] }>(
                `/inventory/requests?status=${status}&limit=100&offset=0`,
                { signal },
            );
            if (!Array.isArray(page.records))
                throw new Error("Invalid restock response");
            return page.records.map((row): InventoryRequestPreview => ({
                ...row,
                status: row.status === "REJECTED" ? "RETURNED" : row.status,
            }));
        },
        [status],
    );
    return useRecentFeed(
        account_id ? `${account_id}:${status}` : undefined,
        load,
    );
}
