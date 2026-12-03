import { api } from "../../../shared/api/client";
import { employee_name } from "../../../shared/utils/employee_name";
import type { CreateAccount, UserAccount } from "../types/user_account";

type EligibleEmployee = {
    emp_UUID: string;
    emp_number: string;
    f_name: string;
    m_name?: string | null;
    l_name: string;
    suffix?: string | null;
    position?: { position_name: string } | null;
};

export async function list_eligible_employees(signal: AbortSignal) {
    const employees = await api<EligibleEmployee[]>(
        "/users/eligible-employees",
        { signal },
    );
    return employees.map((employee) => ({
        id: employee.emp_UUID,
        employee_number: employee.emp_number,
        name: employee_name(employee),
        position: employee.position?.position_name ?? "Not recorded",
    }));
}

export function list_accounts(signal: AbortSignal) {
    return api<UserAccount[]>("/users", { signal });
}

export function create_account(values: CreateAccount) {
    return api<unknown>("/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
    });
}

export type PositionAccess = {
    position_UUID: string;
    position_name: string;
    features: { feature_UUID: string }[];
};

export type SystemFeature = {
    feature_UUID: string;
    feature_name: string;
    description: string;
};

export function list_account_access(signal: AbortSignal) {
    return api<{ positions: PositionAccess[]; features: SystemFeature[] }>(
        "/users/access",
        { signal },
    );
}

export function update_account(
    account_id: string,
    values: {
        username?: string;
        account_status?: "Active" | "Inactive" | "Locked";
    },
) {
    return api<UserAccount>(`/users/${encodeURIComponent(account_id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
    });
}

export function deactivate_account(account_id: string) {
    return api<UserAccount>(
        `/users/${encodeURIComponent(account_id)}/deactivate`,
        { method: "PATCH" },
    );
}

export function change_account_position(
    account_id: string,
    position_UUID: string,
) {
    return api<UserAccount>(
        `/users/${encodeURIComponent(account_id)}/position`,
        {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ position_UUID }),
        },
    );
}

export function replace_position_features(
    position_UUID: string,
    feature_UUIDs: string[],
) {
    return api<unknown>(
        `/users/positions/${encodeURIComponent(position_UUID)}/features`,
        {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ feature_UUIDs }),
        },
    );
}
