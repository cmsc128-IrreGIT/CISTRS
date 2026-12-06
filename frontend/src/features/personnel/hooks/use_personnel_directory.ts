import { useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import { ApiError } from "../../../shared/api/client";
import useAvailability from "./use_availability";
import {
    create_personnel,
    update_personnel,
    list_personnel,
    list_staff_directory,
    list_recordable_staff,
    get_personnel_record_view,
} from "../services/personnel_service";
import type { PersonnelInput, PersonnelRecord } from "../types/personnel_types";
import { latest_availability } from "../utils/personnel_records";

export function usePersonnelRecords(
    account_id: string,
    enabled = true,
    full_access = true,
    can_read_availability = full_access,
    availability_employee_id?: string,
    personal_roster = false,
    record_view_id?: string,
) {
    const [records, set_records] = useState<PersonnelRecord[]>();
    const [error, set_error] = useState<Error>();
    const [attempt, set_attempt] = useState(0);
    // Only the personal register uses employee-scoped availability; the Directory
    // retains the authorized staff-wide status view from PER-02.
    const availability = useAvailability(
        enabled && can_read_availability,
        account_id,
        availability_employee_id,
    );

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        // Never load the complete private employee list for a non-admin detail view.
        const request = record_view_id
            ? get_personnel_record_view(record_view_id, controller.signal).then(
                  (person) => [person],
              )
            : (full_access
                  ? list_personnel
                  : personal_roster
                    ? list_recordable_staff
                    : list_staff_directory)(controller.signal);
        request
            .then((response) => {
                if (!controller.signal.aborted) set_records(response);
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) {
                    set_error(
                        cause instanceof Error
                            ? cause
                            : new Error("Unable to load personnel."),
                    );
                }
            });
        return () => controller.abort();
    }, [
        account_id,
        attempt,
        enabled,
        full_access,
        personal_roster,
        record_view_id,
    ]);

    const rows = records ?? [];

    async function save(values: PersonnelInput, id?: string, photo?: File) {
        if (!full_access) throw new Error("Staff directory is read-only.");
        if (
            values.emp_number &&
            rows.some(
                (row) =>
                    row.id !== id &&
                    row.employee_number.trim().toLowerCase() ===
                        values.emp_number.toLowerCase(),
            )
        ) {
            throw new Error("This employee ID is already in use.");
        }
        const current_row = rows.find((row) => row.id === id);
        const current = current_row?.employee;
        const changes = Object.fromEntries(
            Object.entries(values).filter(
                ([key, value]) =>
                    value !==
                    (key === "work_email"
                        ? current_row?.email || null
                        : key === "contact_number"
                          ? current_row?.phone || null
                          : (current?.[key as keyof PersonnelInput] ?? null)),
            ),
        ) as Partial<PersonnelInput>;
        if (id && !Object.keys(changes).length && !photo) return id;
        const saved = id
            ? await update_personnel(id, changes, photo)
            : await create_personnel(values, photo);
        set_records((previous) =>
            [
                ...(previous ?? []).filter((row) => row.id !== saved.id),
                saved,
            ].sort((first, second) =>
                first.employee_number.localeCompare(second.employee_number),
            ),
        );
        return saved.id;
    }

    return {
        rows,
        availability: latest_availability(availability.records),
        availability_records: availability.records,
        availability_loading: availability.loading,
        availability_error: availability.error,
        refresh_availability: availability.refresh,
        save,
        error,
        loading: enabled && !records && !error,
        denied: error instanceof ApiError && error.status === 403,
        reload: () => {
            set_error(undefined);
            set_attempt((value) => value + 1);
        },
    };
}

export type PersonnelDirectoryContext = ReturnType<
    typeof usePersonnelRecords
> & {
    can_manage: boolean;
    full_access: boolean;
    can_view_availability: boolean;
    can_read_availability: boolean;
    employee_id: string;
    can_view_qualifications: boolean;
    qualification_only: boolean;
};

export function usePersonnelDirectory() {
    return useOutletContext<PersonnelDirectoryContext>();
}
