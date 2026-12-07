import { choose_option } from "../fixtures/select_option";
vi.mock("../../src/features/auth/hooks/auth_context", () => ({
    useAuth: () => ({
        user: {
            username: "test",
            account_UUID: "test-account",
            features: [
                "Inventory",
                "Aircraft",
                "Maintenance",
                "Logbook",
                "Personnel",
                "Availability",
            ],
            position: { position_name: "Accountable Manager" },
        },
    }),
}));
import {
    beforeAll,
    afterAll,
    afterEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";
import { cleanup, render, screen, renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { create_preview_store } from "../../src/shared/data/create_preview_store";
import RecordForm from "../../src/shared/components/records/record_form";
import useDashboardSummary from "../../src/features/dashboard/hooks/use_dashboard_summary";

const dashboard = vi.hoisted(() => ({
    aircraft: [{ status: "Operational" }, { status: "Under maintenance" }],
    tasks: [1, 2, 3].map((n) => ({
        cpcp_UUID: `task-${n}`,
        task_reference: `CPCP-${n}`,
        aircraft: { registration: "RP-C1234" },
        assignee: { f_name: "Pat", l_name: "Lee" },
        due_date: "2026-11-12" as string | null,
        due_hours: null,
        due_status: "Current",
        overdue: false,
        last_accomplished_date: null,
    })),
}));
vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    useAircraftData: () => ({
        aircraft: dashboard.aircraft,
        statuses: [
            { status_name: "Operational" },
            { status_name: "Under maintenance" },
        ],
    }),
}));
vi.mock("../../src/features/maintenance/hooks/use_maintenance_records", () => ({
    default: () => ({ ads: [], tasks: dashboard.tasks }),
}));
vi.mock("../../src/features/logbook/hooks/use_logbook", () => ({
    useLogbookData: () => ({ records: [] }),
}));
vi.mock("../../src/features/personnel/hooks/use_personnel", () => ({
    default: () => ({ records: [] }),
}));
vi.mock("../../src/features/personnel/hooks/use_availability", () => ({
    default: () => ({ records: [], refresh: vi.fn() }),
}));
vi.mock("../../src/features/inventory/hooks/use_inventory", () => ({
    default: () => ({
        items: [],
        is_loading: false,
        error: null,
        reload: vi.fn(),
    }),
}));
vi.mock("../../src/features/inventory/hooks/use_inventory_history", () => ({
    default: () => ({
        history: [],
        is_loading: false,
        error: null,
        reload: vi.fn(),
    }),
}));
const original_show = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal",
);
const original_close = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "close",
);
beforeAll(() => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
        configurable: true,
        value: function (this: HTMLDialogElement) {
            this.setAttribute("open", "");
        },
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
        configurable: true,
        value: function (this: HTMLDialogElement) {
            this.removeAttribute("open");
        },
    });
});
afterAll(() => {
    if (original_show)
        Object.defineProperty(
            HTMLDialogElement.prototype,
            "showModal",
            original_show,
        );
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    if (original_close)
        Object.defineProperty(
            HTMLDialogElement.prototype,
            "close",
            original_close,
        );
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});
describe("preview records", () => {
    it("adds records and updates them without changing the previous snapshot", () => {
        const store = create_preview_store([{ id: "1", name: "Original" }]);
        const previous = store.get_snapshot();
        const listener = vi.fn();
        const unsubscribe = store.subscribe(listener);
        store.save({ name: "Updated" }, "1");
        expect(previous[0].name).toBe("Original");
        expect(store.get_snapshot()[0].name).toBe("Updated");
        store.save({ name: "Added" });
        expect(store.get_snapshot()).toHaveLength(2);
        expect(listener).toHaveBeenCalledTimes(2);
        unsubscribe();
        expect(() => store.save({ name: "Missing" }, "missing")).toThrow(
            "Record not found",
        );
    });
    it("blocks whitespace and submits trimmed values with option IDs", async () => {
        const user = userEvent.setup();
        const submit = vi.fn();
        render(
            <MemoryRouter>
                <RecordForm
                    fields={[
                        { key: "name", label: "Name", required: true },
                        {
                            key: "person",
                            label: "Person",
                            required: true,
                            type: "select",
                            options: [
                                { value: "person-1", label: "Demo Person" },
                            ],
                        },
                    ]}
                    on_submit={submit}
                    cancel_to="/personnel"
                    submit_text="Save"
                />
            </MemoryRouter>,
        );
        await user.type(screen.getByLabelText(/Name/), "   ");
        await choose_option(user, screen.getByLabelText(/Person/), "person-1");
        await user.click(screen.getByRole("button", { name: "Save" }));
        expect(submit).not.toHaveBeenCalled();
        await user.clear(screen.getByLabelText(/Name/));
        await user.type(screen.getByLabelText(/Name/), " Demo ");
        await user.click(screen.getByRole("button", { name: "Save" }));
        expect(submit).toHaveBeenCalledWith({
            name: "Demo",
            person: "person-1",
        });
    });
    it("updates dashboard aircraft, pending maintenance, and due counts from loaded records", () => {
        vi.setSystemTime(new Date("2026-11-11T12:00:00"));
        const { result, rerender } = renderHook(() => useDashboardSummary());
        expect(
            result.current.aircraft_status_data.find(
                (row) => row.label === "Operational",
            )?.value,
        ).toBe(1);
        expect(result.current.pending_maintenance).toHaveLength(3);
        expect(result.current.due_count).toBe(3);
        dashboard.aircraft = dashboard.aircraft.map((row) => ({
            ...row,
            status: "Operational",
        }));
        dashboard.tasks = dashboard.tasks.map((row) => ({
            ...row,
            due_date: null,
            due_hours: null,
            overdue: false,
            due_status: "Not Scheduled",
        }));
        rerender();
        expect(
            result.current.aircraft_status_data.find(
                (row) => row.label === "Operational",
            )?.value,
        ).toBe(2);
        expect(result.current.pending_maintenance).toHaveLength(0);
        expect(result.current.due_count).toBe(0);
    });
});
