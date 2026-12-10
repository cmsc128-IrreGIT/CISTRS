import type { PersonnelEmployeeResponse } from "../../personnel/types/personnel_types";
import type { InventoryRequestPreview } from "../../inventory/types/inventory_types";
import { DASHBOARD_ALERT_DAYS } from "./dashboard_alerts";

export type QualificationAlert = {
    id: string;
    kind: "licences" | "medical" | "training";
    name: string;
    date: string;
    expired: boolean;
    days: number;
};

export function personal_qualification_alerts(
    record: PersonnelEmployeeResponse | null,
    today: Date,
): QualificationAlert[] {
    const start = Date.UTC(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
    );
    const records = [
        ...(record?.licenses ?? []).map((row) => ({
            id: row.emp_license_UUID,
            kind: "licences" as const,
            name: row.license_type?.license_type_name ?? "Licence",
            date: row.expiry_date,
        })),
        ...(record?.medical_records ?? []).map((row) => ({
            id: row.medical_UUID,
            kind: "medical" as const,
            name: `Medical certificate · ${row.medical_class}`,
            date: row.expiry_date,
        })),
        ...(record?.training_records ?? []).map((row) => ({
            id: row.training_UUID,
            kind: "training" as const,
            name: row.training_type.training_name,
            date: row.expiry_date,
        })),
    ];
    return records
        .flatMap(({ date, ...row }): QualificationAlert[] => {
            if (!date) return [];
            const day = date.slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
            const days = (Date.parse(`${day}T00:00:00Z`) - start) / 86_400_000;
            return Number.isFinite(days) && days <= DASHBOARD_ALERT_DAYS
                ? [{ ...row, date: day, days, expired: days < 0 }]
                : [];
        })
        .sort((a, b) => a.days - b.days || a.name.localeCompare(b.name));
}

export function restock_monitor_rows(
    rows: InventoryRequestPreview[],
    view: string,
) {
    return rows
        .filter(
            (row) =>
                row.kind === "RESTOCK" &&
                (view === "all"
                    ? row.status === "PENDING"
                    : row.status === view),
        )
        .sort((a, b) =>
            view === "all"
                ? (a.needed_by ?? "9999-12-31").localeCompare(
                      b.needed_by ?? "9999-12-31",
                  ) || b.created_at.localeCompare(a.created_at)
                : (b.reviewed_at ?? b.created_at).localeCompare(
                      a.reviewed_at ?? a.created_at,
                  ),
        );
}
