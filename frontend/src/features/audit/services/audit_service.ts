import { api } from "../../../shared/api/client";

export type AuditEvent = {
    audit_UUID: string;
    record_type: string;
    record_id: string;
    action: string;
    summary: string;
    actor_emp_UUID: string;
    actor_account_UUID: string;
    actor_username: string;
    actor_name: string;
    created_at: string;
};

export type AuditEventPage = {
    total: number;
    records: AuditEvent[];
};

export function list_audit_events(
    query: { q?: string; limit: number; offset: number },
    signal: AbortSignal,
) {
    const params = new URLSearchParams({
        limit: String(query.limit),
        offset: String(query.offset),
    });
    if (query.q) params.set("q", query.q);
    return api<AuditEventPage>(`/audit?${params}`, { signal });
}
