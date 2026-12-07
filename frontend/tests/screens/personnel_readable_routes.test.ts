import { describe, expect, it } from "vitest";
import {
    find_personnel_route_record,
    personnel_profile_path,
} from "../../src/features/personnel/utils/personnel_routes";

const person = {
    id: "20000000-0000-4000-8000-000000000007",
    employee_number: "SA-0007",
};
const colleague = {
    id: "20000000-0000-4000-8000-000000000008",
    employee_number: "SA-0008",
};
const rows = [person, colleague];
const access = { employee_id: person.id, can_manage: false };
describe("Personnel route aliases", () => {
    it("uses /me for the signed-in non-admin and numbers for colleagues and administrators", () => {
        expect(personnel_profile_path(person, access)).toBe("/personnel/me");
        expect(personnel_profile_path(colleague, access)).toBe(
            "/personnel/SA-0008",
        );
        expect(
            personnel_profile_path(person, { ...access, can_manage: true }),
        ).toBe("/personnel/SA-0007");
    });
    it("resolves aliases to original UUID records and retains legacy UUID lookups", () => {
        expect(find_personnel_route_record(rows, "me", person.id)).toBe(person);
        expect(find_personnel_route_record(rows, "SA-0008", person.id)).toBe(
            colleague,
        );
        expect(find_personnel_route_record(rows, person.id)).toBe(person);
        expect(
            find_personnel_route_record(rows, "SA-9999", person.id),
        ).toBeUndefined();
    });
    it("does not treat reserved routes, duplicate aliases or UUID-shaped numbers as record aliases", () => {
        expect(
            find_personnel_route_record(rows, "new", person.id),
        ).toBeUndefined();
        expect(
            find_personnel_route_record(rows, "availability", person.id),
        ).toBeUndefined();
        expect(
            find_personnel_route_record(
                [
                    person,
                    { ...colleague, employee_number: person.employee_number },
                ],
                person.employee_number,
            ),
        ).toBeUndefined();
        expect(
            personnel_profile_path(
                { ...colleague, employee_number: "availability" },
                access,
            ),
        ).toBe("/personnel/" + colleague.id);
        expect(
            personnel_profile_path(
                { ...colleague, employee_number: person.id },
                access,
            ),
        ).toBe("/personnel/" + colleague.id);
    });
});
