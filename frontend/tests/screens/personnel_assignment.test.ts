import { describe, expect, it } from "vitest";
import {
    assignment_defaults,
    department_options,
} from "../../src/features/personnel/utils/personnel_assignment";

const defaults = {
    default_department: "Flight Operations",
    default_personnel_category_UUID: "pilot",
};
const blank = { department: "", personnel_category_UUID: "" };

describe("personnel assignment suggestions", () => {
    it("fills new-record defaults", () => {
        expect(assignment_defaults(defaults, {}, false, blank)).toEqual({
            department: "Flight Operations",
            personnel_category_UUID: "pilot",
        });
    });
    it("preserves deliberate overrides", () => {
        expect(
            assignment_defaults(defaults, { department: true }, false, blank),
        ).toEqual({ personnel_category_UUID: "pilot" });
    });
    it("does not overwrite an existing record's assignment", () => {
        expect(
            assignment_defaults(defaults, {}, true, {
                department: "Legacy",
                personnel_category_UUID: "other",
            }),
        ).toEqual({});
    });
    it("leaves an unmapped position blank", () => {
        expect(assignment_defaults(undefined, {}, false, blank)).toEqual(blank);
    });
    it("preserves an existing legacy name and deduplicates options", () => {
        expect(
            department_options(
                ["Maintenance", "maintenance", "Operations"],
                "MAINTENANCE",
            ),
        ).toEqual(["MAINTENANCE", "Operations"]);
    });
});
