import type {
    MaintenanceAircraft,
    MaintenanceCpcpTask,
} from "../../src/features/maintenance/types/maintenance_types";
import { vi } from "vitest";
export const fleet: MaintenanceAircraft[] = [
    {
        aircraft_UUID: "aircraft-a",
        registration: "RP-C8333",
        status: "Active",
        current_hours: 100,
    },
    {
        aircraft_UUID: "aircraft-b",
        registration: "RP-C1738",
        status: "Active",
        current_hours: 200,
    },
];
export const employee = {
    emp_UUID: "employee-1",
    emp_number: "001",
    f_name: "Pat",
    l_name: "Lee",
};
export function task(
    overrides: Partial<MaintenanceCpcpTask> = {},
): MaintenanceCpcpTask {
    return {
        cpcp_UUID: "task-1",
        aircraft: fleet[0],
        assignee: employee,
        task_reference: "100-hour inspection",
        description: "Inspect airframe",
        due_hours: null,
        due_date: "2027-01-01",
        last_accomplished_date: null,
        last_updated: "2026-12-01",
        remarks: "Review findings",
        due_status: "Current",
        overdue: false,
        days_until_due: 25,
        hours_until_due: null,
        ...overrides,
    };
}
export function mockMaintenance(initial = [task()]) {
    // jsdom dialog support for live maintenance tests.
    if (typeof HTMLDialogElement.prototype.showModal !== "function") {
        Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
            configurable: true,
            writable: true,
            value(this: HTMLDialogElement) {
                this.setAttribute("open", "");
            },
        });
    }
    if (typeof HTMLDialogElement.prototype.close !== "function") {
        Object.defineProperty(HTMLDialogElement.prototype, "close", {
            configurable: true,
            writable: true,
            value(this: HTMLDialogElement) {
                this.removeAttribute("open");
            },
        });
    }
    const tasks = [...initial];
    const fetcher = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            const path = new URL(String(input), "http://localhost").pathname;
            if (path.endsWith("/maintenance/ad-records"))
                return Response.json([]);
            if (path.endsWith("/personnel/staff-lookup"))
                return Response.json([employee]);
            if (path.endsWith("/lookups/reference-options/ad_categories"))
                return Response.json([]);
            if (path.includes("/maintenance/aircraft/")) {
                const aircraft = fleet.find(
                    (row) => row.aircraft_UUID === path.split("/").pop(),
                )!;
                return Response.json({
                    aircraft,
                    overdue_count: 0,
                    ad_records: [],
                    cpcp_tasks: tasks.filter(
                        (row) =>
                            row.aircraft.aircraft_UUID ===
                            aircraft.aircraft_UUID,
                    ),
                });
            }
            if (
                path.endsWith("/maintenance/cpcp-tasks") &&
                init?.method === "POST"
            ) {
                const body = JSON.parse(String(init.body));
                const saved = task({
                    ...body,
                    cpcp_UUID: "created-task",
                    aircraft: fleet.find(
                        (row) => row.aircraft_UUID === body.aircraft_UUID,
                    )!,
                    assignee: employee,
                });
                tasks.push(saved);
                return Response.json(saved, { status: 201 });
            }
            if (path.endsWith("/maintenance/cpcp-tasks"))
                return Response.json(tasks);
            throw new Error(`Unexpected request: ${path}`);
        },
    );
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
}
