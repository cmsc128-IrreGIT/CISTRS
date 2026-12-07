import { useEffect, useState } from "react";
import { availability_service } from "../services/personnel_service";
import type { AvailabilityRecord } from "../../../shared/api/client";

export interface AvailabilityRecordExtended extends Omit<
    AvailabilityRecord,
    "notes"
> {
    id: string;
    personnel: string;
    personnel_name: string;
    notes: string;
    [key: string]: string;
}

const PAGE_SIZE = 200;
const REFRESH_MS = 30_000;

async function fetch_records(employee_id?: string) {
    const records: AvailabilityRecordExtended[] = [];
    let offset = 0;
    let has_more: boolean;
    do {
        const response = await availability_service.list({
            emp_UUID: employee_id,
            limit: PAGE_SIZE,
            offset,
        });
        if (
            !Array.isArray(response.items) ||
            response.items.some(
                (item) =>
                    !item.availability_UUID || !item.emp_UUID || !item.date,
            )
        ) {
            throw new Error("Invalid availability response");
        }
        records.push(
            ...response.items.map((item) => ({
                ...item,
                id: item.availability_UUID,
                personnel: item.emp_UUID,
                personnel_name: "",
                notes: item.notes ?? "",
            })),
        );
        offset += response.items.length;
        has_more = response.items.length > 0 && offset < response.total;
    } while (has_more);
    return records;
}

export default function useAvailability(
    enabled = true,
    account_id = "",
    employee_id?: string,
) {
    const [version, set_version] = useState(0);
    const key = `${account_id}:${employee_id ?? ""}`;
    const [result, set_result] = useState<{
        key: string;
        records: AvailabilityRecordExtended[];
        error: string | null;
    }>();

    useEffect(() => {
        if (!enabled) return;
        let active = true;
        let running = false;
        async function load() {
            if (!active || running) return;
            running = true;
            try {
                const records = await fetch_records(employee_id);
                if (active) set_result({ key, records, error: null });
            } catch (err: unknown) {
                if (active)
                    set_result({
                        key,
                        records: [],
                        error:
                            err instanceof Error
                                ? err.message
                                : "Failed to load availability",
                    });
            } finally {
                running = false;
            }
        }
        function refresh_visible() {
            if (document.visibilityState !== "hidden") void load();
        }
        void load();
        const timer = window.setInterval(refresh_visible, REFRESH_MS);
        window.addEventListener("focus", refresh_visible);
        document.addEventListener("visibilitychange", refresh_visible);
        return () => {
            active = false;
            window.clearInterval(timer);
            window.removeEventListener("focus", refresh_visible);
            document.removeEventListener("visibilitychange", refresh_visible);
        };
    }, [enabled, key, version, employee_id]);

    const current = enabled && result?.key === key ? result : undefined;
    return {
        records: current?.records ?? [],
        loading: enabled && !current,
        error: current?.error ?? null,
        refresh: () => set_version((value) => value + 1),
    };
}
