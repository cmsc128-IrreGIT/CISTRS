import { describe, expect, it } from "vitest";
import {
    personnel_age,
    personnel_today,
    minimum_personnel_age,
    latest_personnel_birth_date,
    valid_personnel_date,
} from "../../src/features/personnel/utils/personnel_age";

describe("Personnel employment age", () => {
    it("uses the exact birthday, not only the birth year", () => {
        expect(personnel_age("2008-12-06", "2026-12-06")).toBe(18);
        expect(personnel_age("2008-12-07", "2026-12-06")).toBe(17);
        expect(personnel_age("2011-12-07", "2026-12-06")).toBe(14);
        expect(personnel_age("2011-12-06", "2026-12-06")).toBe(15);
    });
    it("uses completed birthdays for leap-day births", () => {
        expect(personnel_age("2008-02-29", "2026-02-28")).toBe(17);
        expect(personnel_age("2008-02-29", "2026-03-01")).toBe(18);
        expect(latest_personnel_birth_date("2028-02-29", 18)).toBe(
            "2010-02-28",
        );
    });
    it("checks age on the hire date independently of current age", () => {
        expect(personnel_age("2006-07-02", "2024-07-01")).toBe(17);
        expect(personnel_age("2006-07-02", "2024-07-02")).toBe(18);
    });
    it("rejects impossible and future birth dates", () => {
        expect(valid_personnel_date("2008-02-30")).toBe(false);
        expect(personnel_age("2026-12-07", "2026-12-06")).toBeNull();
    });
    it("uses Philippine midnight", () => {
        expect(personnel_today(new Date("2026-12-05T16:00:00Z"))).toBe(
            "2026-12-06",
        );
    });
    it("uses the stricter threshold for verified pilot and maintenance labels", () => {
        expect(minimum_personnel_age("Pilot")).toBe(18);
        expect(minimum_personnel_age("Aircraft Maintenance Technician")).toBe(
            18,
        );
        expect(
            minimum_personnel_age(undefined, "Chief Aircraft Mechanic"),
        ).toBe(18);
        expect(
            minimum_personnel_age("Operations Personnel", "First Officer"),
        ).toBe(18);
        expect(minimum_personnel_age("Inventory Personnel")).toBe(15);
    });
});
