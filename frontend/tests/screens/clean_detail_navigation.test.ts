// CISTRS: clean detail navigation v1
import { expect, it } from "vitest";
import {
    compact_record_reference,
    detail_navigation_id,
    detail_navigation_segment,
    detail_navigation_state,
    find_detail_navigation_record,
    logbook_navigation_label,
    logbook_readable_reference,
    maintenance_navigation_label,
    maintenance_readable_reference,
} from "../../src/shared/utils/record_route_reference";
const a = "98000000-0000-4000-8000-000000000001";
const b = "98000000-0000-4000-8000-000000000002";
const flights = [a, b].map((sector_UUID) => ({
    sector_UUID,
    route: "CEB-MPH",
    flight_date: "2026-10-15",
    aircraft: { registration: "RP-C208" },
}));
const id = (row: (typeof flights)[number]) => row.sector_UUID;
const label = logbook_navigation_label(flights[0]);
const state = detail_navigation_state(
    { from_inventory: true },
    "logbook",
    label,
    a,
);
const resolve = (rows: typeof flights, route: string, nav: unknown) =>
    find_detail_navigation_record(
        rows,
        route,
        nav,
        "logbook",
        id,
        logbook_readable_reference,
    );
it("uses a clean route label while retaining the entire UUID in navigation state", () => {
    expect(label).toBe("CEB-MPH");
    expect(detail_navigation_segment(a, label)).toBe(label);
    expect(state).toMatchObject({ from_inventory: true });
    expect(detail_navigation_id(state, "logbook", label)).toBe(a);
    expect(resolve(flights, label, state)).toEqual(flights[0]);
    expect(resolve([...flights].reverse(), label, state)).toEqual(flights[0]);
});
it("does not guess when a route-only link is pasted or the selected flight is deleted", () => {
    expect(resolve(flights, label, null)).toBeUndefined();
    expect(resolve([flights[1]], label, null)).toBeUndefined();
    expect(resolve([flights[1]], label, state)).toBeUndefined();
    expect(resolve([flights[0], flights[0]], label, state)).toBeUndefined();
});
it("supports exact legacy links without letting unrelated state override them", () => {
    for (const link of [
        b,
        compact_record_reference(b),
        logbook_readable_reference(flights[1]),
    ])
        expect(resolve(flights, link, state)).toEqual(flights[1]);
    expect(resolve(flights, "OTHER", state)).toBeUndefined();
    expect(
        resolve(
            flights,
            label,
            detail_navigation_state(null, "maintenance", label, b),
        ),
    ).toBeUndefined();
});
it("keeps the selected UUID when the route is edited and avoids reserved paths", () => {
    const changed = { ...flights[0], route: "BCD-MNL" };
    expect(resolve([changed, flights[1]], label, state)).toEqual(changed);
    expect(logbook_navigation_label(changed)).toBe("BCD-MNL");
    expect(logbook_navigation_label({ ...changed, route: "new" })).toBe(
        "flight",
    );
    expect(detail_navigation_segment(a, "report")).toBeUndefined();
});
it("distinguishes same-reference maintenance records using exact navigation state", () => {
    const tasks = [a, b].map((cpcp_UUID) => ({
        cpcp_UUID,
        task_reference: "TASK-001",
        aircraft: { registration: "RP-C208" },
    }));
    const ref = maintenance_navigation_label(tasks[0]);
    const nav = detail_navigation_state(null, "maintenance", ref, b);
    const resolveTask = (state: unknown) =>
        find_detail_navigation_record(
            tasks,
            ref,
            state,
            "maintenance",
            (row) => row.cpcp_UUID,
            maintenance_readable_reference,
        );
    expect(ref).toBe("CPCP-TASK-001");
    expect(resolveTask(nav)).toEqual(tasks[1]);
    expect(resolveTask(null)).toBeUndefined();
});
