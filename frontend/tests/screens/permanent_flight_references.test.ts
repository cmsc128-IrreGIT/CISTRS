// CISTRS: permanent flight references v1
import { expect, it } from "vitest";
import {
    compact_record_reference,
    find_readable_record,
    logbook_readable_reference,
    readable_record_segment,
} from "../../src/shared/utils/record_route_reference";
const a = "98000000-0000-4000-8000-000000000001";
const b = "98000000-0000-4000-8000-000000000002";
const flights = [a, b].map((sector_UUID, i) => ({
    sector_UUID,
    route: "CEB-MPH",
    flight_reference: "CEB-MPH-00" + (i + 1),
    flight_date: "2026-10-15",
    aircraft: { registration: "RP-C208" },
}));
const id = (row: (typeof flights)[number]) => row.sector_UUID;
const resolve = (rows: typeof flights, route: string) =>
    find_readable_record(rows, route, id, logbook_readable_reference);
it("uses the permanent reference without any UUID suffix and resolves a fresh direct link", () => {
    expect(logbook_readable_reference(flights[0])).toBe("CEB-MPH-001");
    expect(
        readable_record_segment(
            flights,
            flights[0],
            id,
            logbook_readable_reference,
        ),
    ).toBe("CEB-MPH-001");
    expect(resolve(flights, "CEB-MPH-001")).toEqual(flights[0]);
    expect(resolve(flights, "CEB-MPH-002")).toEqual(flights[1]);
});
it("never reassigns a deleted reference or changes it when the route is corrected", () => {
    expect(resolve([flights[1]], "CEB-MPH-001")).toBeUndefined();
    const changed = { ...flights[0], route: "BCD-MNL" };
    expect(logbook_readable_reference(changed)).toBe("CEB-MPH-001");
    expect(resolve([flights[1], changed], "CEB-MPH-001")).toEqual(changed);
});
it("still resolves old lossless URLs and rejects duplicate public references", () => {
    for (const alias of [
        a,
        compact_record_reference(a),
        "CEB-MPH" + compact_record_reference(a),
    ])
        expect(resolve(flights, alias)).toEqual(flights[0]);
    expect(
        resolve(
            [flights[0], { ...flights[1], flight_reference: "CEB-MPH-001" }],
            "CEB-MPH-001",
        ),
    ).toBeUndefined();
    expect(resolve(flights, "CEB-MPH")).toBeUndefined();
});
it("supports rollout against an older API without guessing a sequence", () => {
    const old = { ...flights[0], flight_reference: undefined };
    expect(logbook_readable_reference(old)).toBe(
        "CEB-MPH" + compact_record_reference(a),
    );
    expect(
        logbook_readable_reference({
            ...old,
            flight_reference: "invalid / value",
        }),
    ).toBe(logbook_readable_reference(old));
});
