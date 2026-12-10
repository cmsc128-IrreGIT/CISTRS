// Verify mutually exclusive deadline counts and the local calendar-month scope.
import { expect, it } from "vitest";
import {
    matches_maintenance_view,
    maintenance_due_soon,
    parse_maintenance_view,
} from "../../src/features/maintenance/utils/maintenance_record_view";
import { maintenance_summary } from "../../src/features/maintenance/utils/maintenance_summary";
import { task } from "../fixtures/maintenance_live";
const now = new Date(2026, 11, 9, 12);
const base = maintenance_summary(task({ due_date: "2026-12-09" }));
it("keeps overdue records out of the due-soon count", () => {
    const overdue = { ...base, overdue: true, hours_until_due: 0 };
    expect(matches_maintenance_view(overdue, "overdue", now)).toBe(true);
    expect(matches_maintenance_view(overdue, "soon", now)).toBe(false);
    expect(matches_maintenance_view(base, "overdue", now)).toBe(false);
    expect(matches_maintenance_view(base, "soon", now)).toBe(true);
});
it("supports 30 calendar days or 20 flight hours, including hour-only records", () => {
    const utc_now = new Date("2026-12-09T12:00:00Z");
    expect(
        maintenance_due_soon({ ...base, due_date: "2027-01-08" }, utc_now),
    ).toBe(true);
    expect(
        maintenance_due_soon({ ...base, due_date: "2027-01-09" }, utc_now),
    ).toBe(false);
    expect(
        matches_maintenance_view(
            { ...base, due_date: "", due_hours: 120, hours_until_due: 20 },
            "soon",
            now,
        ),
    ).toBe(true);
    expect(
        matches_maintenance_view(
            { ...base, due_date: "", due_hours: 120, hours_until_due: 21 },
            "soon",
            now,
        ),
    ).toBe(false);
    expect(
        matches_maintenance_view(
            { ...base, due_date: "", due_hours: null, hours_until_due: 0 },
            "soon",
            now,
        ),
    ).toBe(false);
});
it("counts only recorded accomplishments in the local current month up to today", () => {
    for (const date of ["2026-12-01", "2026-12-09"])
        expect(
            matches_maintenance_view(
                { ...base, accomplished_date: date },
                "month",
                now,
            ),
        ).toBe(true);
    for (const date of ["", "2026-11-30", "2026-12-10", "2027-12-01"])
        expect(
            matches_maintenance_view(
                { ...base, accomplished_date: date },
                "month",
                now,
            ),
        ).toBe(false);
    expect(parse_maintenance_view("invalid")).toBeNull();
});
