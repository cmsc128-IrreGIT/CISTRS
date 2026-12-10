// CISTRS: lossless readable record routes v3
import { expect, it } from "vitest";
import {
    aircraft_readable_reference,
    inventory_readable_reference,
    logbook_readable_reference,
    maintenance_readable_reference,
    find_readable_record,
    readable_record_segment,
    compact_record_reference,
} from "../../src/shared/utils/record_route_reference";
const id = "60000000-0000-4000-8000-000000000002";
const other = "60000000-0000-4000-8000-000000000003";
const rows = [
    { id, part_number: "FLT-002", part_name: "Air Filter" },
    { id: other, part_number: "FLT-003", part_name: "Air Filter" },
];
const get_id = (row: { id: string }) => row.id;
it("keeps unique inventory and aircraft business references", () => {
    expect(
        readable_record_segment(
            rows,
            rows[0],
            get_id,
            inventory_readable_reference,
        ),
    ).toBe("FLT-002");
    for (const route of ["FLT-002", id, compact_record_reference(id)])
        expect(
            find_readable_record(
                rows,
                route,
                get_id,
                inventory_readable_reference,
            ),
        ).toEqual(rows[0]);
    expect(
        find_readable_record(
            rows,
            "Air Filter",
            get_id,
            inventory_readable_reference,
        ),
    ).toBeUndefined();
    const fleet = [
        { id, registration: "RP-C200B" },
        { id: other, registration: "RP-C208" },
    ];
    expect(
        readable_record_segment(
            fleet,
            fleet[0],
            get_id,
            aircraft_readable_reference,
        ),
    ).toBe("RP-C200B");
    const duplicates = fleet.map((row) => ({ ...row, registration: "SAME" }));
    expect(
        find_readable_record(
            duplicates,
            "SAME",
            get_id,
            aircraft_readable_reference,
        ),
    ).toBeUndefined();
    expect(
        readable_record_segment(
            duplicates,
            duplicates[0],
            get_id,
            aircraft_readable_reference,
        ),
    ).toBe(compact_record_reference(id));
    const reserved = [{ id, registration: "new" }];
    expect(
        readable_record_segment(
            reserved,
            reserved[0],
            get_id,
            aircraft_readable_reference,
        ),
    ).toBe(compact_record_reference(id));
});
const flights = [id, other].map((sector_UUID) => ({
    sector_UUID,
    route: "CEB–MPH",
    flight_date: "2026-10-15",
    aircraft: { registration: "RP-C208" },
}));
const flight_id = (row: (typeof flights)[number]) => row.sector_UUID;
it("uses a flight label and the entire reversible ID, not a truncated code", () => {
    const a = logbook_readable_reference(flights[0]);
    expect(a).toBe("CEB-MPH" + compact_record_reference(id));
    expect(a).not.toBe(logbook_readable_reference(flights[1]));
    expect(
        readable_record_segment(
            flights,
            flights[0],
            flight_id,
            logbook_readable_reference,
        ),
    ).toBe(a);
    for (const route of [a, id, id.toUpperCase(), compact_record_reference(id)])
        expect(
            find_readable_record(
                flights,
                route,
                flight_id,
                logbook_readable_reference,
            ),
        ).toEqual(flights[0]);
});
it("keeps the same flight identity when route, date, aircraft or record order changes", () => {
    const old = logbook_readable_reference(flights[0]);
    const changed = {
        ...flights[0],
        route: "BCD-MNL",
        flight_date: "2026-11-01",
        aircraft: { registration: "RP-C999" },
    };
    expect(
        find_readable_record(
            [flights[1], changed],
            old,
            flight_id,
            logbook_readable_reference,
        ),
    ).toEqual(changed);
    expect(logbook_readable_reference(changed)).toBe(
        "BCD-MNL" + compact_record_reference(id),
    );
});
it("never redirects a deleted flight link to another flight with the same route", () => {
    const old = logbook_readable_reference(flights[0]);
    expect(
        find_readable_record(
            [flights[1]],
            old,
            flight_id,
            logbook_readable_reference,
        ),
    ).toBeUndefined();
    for (const alias of [
        "CEB-MPH",
        "CEB-MPH-001",
        "CEB-MPH-u5pfgxl",
        "CEB-MPH-2026-10-15-RP-C208-odu5pfgxl",
        "CEB-MPH~bad",
    ]) {
        expect(
            find_readable_record(
                flights,
                alias,
                flight_id,
                logbook_readable_reference,
            ),
        ).toBeUndefined();
    }
});
it("keeps AD and CPCP records distinct even when their references repeat", () => {
    const a = {
        ad_UUID: id,
        faa_ad_number: "TASK-001",
        aircraft: { registration: "RP-C208" },
    };
    const b = {
        cpcp_UUID: other,
        task_reference: "TASK-001",
        aircraft: { registration: "RP-C208" },
    };
    const tasks = [a, b];
    const read_id = (row: (typeof tasks)[number]) =>
        "ad_UUID" in row ? row.ad_UUID : row.cpcp_UUID;
    expect(maintenance_readable_reference(a)).toBe(
        "AD-TASK-001" + compact_record_reference(id),
    );
    expect(maintenance_readable_reference(b)).toBe(
        "CPCP-TASK-001" + compact_record_reference(other),
    );
    for (const task of tasks) {
        const ref = maintenance_readable_reference(task);
        expect(
            find_readable_record(
                tasks,
                ref,
                read_id,
                maintenance_readable_reference,
            ),
        ).toEqual(task);
    }
    expect(
        find_readable_record(
            [b],
            maintenance_readable_reference(a),
            read_id,
            maintenance_readable_reference,
        ),
    ).toBeUndefined();
});
it("fails closed if a loaded list contains duplicate record identities", () => {
    const ref = logbook_readable_reference(flights[0]);
    expect(
        find_readable_record(
            [flights[0], { ...flights[0], route: "OTHER" }],
            ref,
            flight_id,
            logbook_readable_reference,
        ),
    ).toBeUndefined();
});
it("bounds the decorative label without truncating the UUID", () => {
    const row = { ...flights[0], route: "Very long flight route ".repeat(12) };
    const ref = logbook_readable_reference(row);
    expect(ref.length).toBeLessThanOrEqual(47);
    expect(ref.endsWith(compact_record_reference(id))).toBe(true);
    expect(
        find_readable_record([row], ref, flight_id, logbook_readable_reference),
    ).toEqual(row);
});
