import { describe, expect, it } from "vitest";
import {
    inventory_request_today,
    inventory_request_date_is_valid,
} from "../../src/features/inventory/utils/inventory_workflows";

const now = new Date("2026-12-08T16:00:00.000Z"); // Dec 9, midnight in Manila
const cases: [string, boolean][] = [
    ["2026-12-08", false],
    ["2026-12-09", true],
    ["2026-12-10", true],
    ["2027-02-29", false],
    ["2028-02-29", true],
    ["2026-13-01", false],
    ["2026-12-9", false],
    ["", false],
    ["0000-01-01", false],
];

describe("Required-by date", () => {
    it("uses Philippine midnight rather than the browser time zone", () => {
        expect(
            inventory_request_today(new Date("2026-12-08T15:59:59.999Z")),
        ).toBe("2026-12-08");
        expect(inventory_request_today(now)).toBe("2026-12-09");
    });
    it.each(cases)("validates %s", (value, valid) => {
        expect(inventory_request_date_is_valid(value, now)).toBe(valid);
    });
});
