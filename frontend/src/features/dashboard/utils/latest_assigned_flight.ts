import type { LogbookEntry } from "../../logbook/types/logbook_types";

// Use the employee identity, not the creator of a logbook entry or the pilot's job title.
// Ties retain the ordering of the existing authorized logbook response.
export function latest_assigned_flight(
    records: readonly LogbookEntry[],
    employee_id: string,
) {
    if (!employee_id) return undefined;
    let latest: { record: LogbookEntry; assignment: string } | undefined;
    for (const record of records) {
        const assignment =
            record.pic?.emp_UUID === employee_id
                ? "Pilot in command"
                : record.sic?.emp_UUID === employee_id
                  ? "Second in command"
                  : record.observer?.emp_UUID === employee_id
                    ? "Observer"
                    : undefined;
        if (
            assignment &&
            (!latest || record.flight_date > latest.record.flight_date)
        ) {
            latest = { record, assignment };
        }
    }
    return latest;
}
