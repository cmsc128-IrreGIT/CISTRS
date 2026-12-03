import { api } from "../../../shared/api/client";

export type ComplianceRequirement = "Registration" | "Airworthiness";
export type ComplianceStatus = "Current" | "Expired" | "No expiry recorded";

export type ComplianceRecord = {
    compliance_UUID: string;
    aircraft_UUID: string;
    requirement: ComplianceRequirement;
    date_issued: string;
    expiry_date: string | null;
    remarks: string | null;
    status: ComplianceStatus;
    created_at: string;
    updated_at: string;
};

export type ComplianceFields = {
    date_issued: string;
    expiry_date: string | null;
    remarks: string | null;
};

function compliance_path(aircraft_id: string) {
    return `/aircraft/${encodeURIComponent(aircraft_id)}/compliance`;
}

export type RecentComplianceActivity = {
    audit_UUID: string;
    aircraft_UUID: string;
    registration: string;
    requirement: ComplianceRequirement;
    action: "CREATE" | "UPDATE";
    actor_name: string;
    actor_username: string;
    changed_at: string;
};

export const aircraft_compliance_service = {
    recent(signal?: AbortSignal) {
        return api<RecentComplianceActivity[]>(
            "/aircraft/compliance/activity",
            { signal },
        );
    },
    list(aircraft_id: string, signal?: AbortSignal) {
        return api<ComplianceRecord[]>(compliance_path(aircraft_id), {
            signal,
        });
    },
    create(
        aircraft_id: string,
        values: ComplianceFields & { requirement: ComplianceRequirement },
    ) {
        return api<ComplianceRecord>(compliance_path(aircraft_id), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(values),
        });
    },
    update(aircraft_id: string, record_id: string, values: ComplianceFields) {
        return api<ComplianceRecord>(
            `${compliance_path(aircraft_id)}/${encodeURIComponent(record_id)}`,
            {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            },
        );
    },
};
