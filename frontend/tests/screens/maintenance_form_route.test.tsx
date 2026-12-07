import { choose_option } from "../fixtures/select_option";
import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import MaintenanceFormPage from "../../src/features/maintenance/pages/maintenance_form_page";
import MaintenancePage from "../../src/features/maintenance/pages/maintenance_page";
import { api, api_fetch } from "../../src/shared/api/client";

vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    default: () => [
        {
            aircraft_UUID: "aircraft-1",
            registration: "RP-C0001",
            status: "Active",
            current_aircraft_hours: "100",
        },
    ],
}));

vi.mock("../../src/features/maintenance/hooks/use_maintenance_records", () => ({
    default: () => ({
        ads: [],
        tasks: [
            {
                cpcp_UUID: "task-1",
                task_reference: "CPCP-001",
                description: "Saved description",
                aircraft: {
                    aircraft_UUID: "aircraft-1",
                    registration: "RP-C0001",
                    status: "Active",
                    current_hours: 100,
                },
                assignee: {
                    emp_UUID: "employee-1",
                    emp_number: "001",
                    f_name: "Pat",
                    l_name: "Lee",
                },
                due_status: "Current",
                overdue: false,
            },
        ],
        loading: false,
        error: "",
        reload: vi.fn(),
    }),
}));

vi.mock("../../src/shared/api/client", async (import_original) => ({
    ...(await import_original<typeof import("../../src/shared/api/client")>()),
    api: vi.fn().mockResolvedValue([]),
    api_fetch: vi.fn(),
    API_BASE_URL: "/api",
}));

function LocationOutput() {
    const location = useLocation();
    return (
        <output data-testid="location">
            {location.pathname}
            {location.search}
        </output>
    );
}

function MaintenanceRoutes() {
    return (
        <>
            <LocationOutput />
            <Routes>
                <Route path="/maintenance" element={<MaintenancePage />} />
                <Route
                    path="/maintenance/new"
                    element={<MaintenancePage create_on_load />}
                />
                <Route
                    path="/maintenance/:maintenance_id/edit"
                    element={<MaintenanceFormPage />}
                />
            </Routes>
        </>
    );
}

beforeEach(() => {
    Object.defineProperties(HTMLDialogElement.prototype, {
        showModal: {
            configurable: true,
            value(this: HTMLDialogElement) {
                this.setAttribute("open", "");
            },
        },
        close: {
            configurable: true,
            value(this: HTMLDialogElement) {
                this.removeAttribute("open");
            },
        },
    });
});

afterEach(cleanup);

it("shows inline maintenance validation and keeps raw save errors out of the dialog", async () => {
    vi.mocked(api).mockResolvedValueOnce([
        {
            emp_UUID: "employee-1",
            emp_number: "001",
            f_name: "Pat",
            l_name: "Lee",
        },
    ]);
    vi.mocked(api_fetch).mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Raw backend failure" }), {
            status: 500,
        }),
    );
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/maintenance/new?tab=cpcp&kind=cpcp"]}>
            <MaintenanceRoutes />
        </MemoryRouter>,
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Add CPCP task" }),
    );
    await waitFor(() =>
        expect(
            dialog.getByRole("combobox", { name: /Assigned to/ }),
        ).toBeEnabled(),
    );
    const save = dialog.getByRole("button", { name: "Save" });
    const aircraft = dialog.getByRole("combobox", { name: /Aircraft/ });
    const assignee = dialog.getByRole("combobox", { name: /Assigned to/ });
    const task = dialog.getByRole("textbox", { name: /Task reference/ });

    await user.click(save);
    expect(aircraft).toHaveAccessibleDescription("Select an aircraft.");
    expect(assignee).toHaveAccessibleDescription("Select an assignee.");
    expect(task).toHaveAccessibleDescription("Enter task reference.");

    await choose_option(user, aircraft, "aircraft-1");
    await choose_option(user, assignee, "employee-1");
    await user.type(task, "cpcp-001");
    await user.click(save);
    expect(task).toHaveAccessibleDescription(
        "This task reference is already used for this aircraft.",
    );
    await user.clear(task);
    await user.type(task, "CPCP-002");
    expect(task).not.toHaveAttribute("aria-invalid");
    await user.click(save);
    expect(await dialog.findByRole("alert")).toHaveTextContent(
        "Could not save the maintenance record. Please try again.",
    );
    expect(screen.queryByText("Raw backend failure")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
});

it("keeps an AD form open at a refreshable route", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
        <MemoryRouter initialEntries={["/maintenance?tab=ad-records"]}>
            <MaintenanceRoutes />
        </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Add AD record" }));
    expect(screen.getByTestId("location")).toHaveTextContent(
        "/maintenance/new?tab=ad-records&kind=ad",
    );
    expect(
        screen.getByRole("dialog", { name: "Add AD record" }),
    ).toBeInTheDocument();

    unmount();
    render(
        <MemoryRouter
            initialEntries={["/maintenance/new?tab=ad-records&kind=ad"]}
        >
            <MaintenanceRoutes />
        </MemoryRouter>,
    );

    expect(
        screen.getByRole("dialog", { name: "Add AD record" }),
    ).toBeInTheDocument();
});

it("restores a CPCP form from its refreshable route", () => {
    render(
        <MemoryRouter initialEntries={["/maintenance/new?tab=cpcp&kind=cpcp"]}>
            <MaintenanceRoutes />
        </MemoryRouter>,
    );

    expect(
        screen.getByRole("dialog", { name: "Add CPCP task" }),
    ).toBeInTheDocument();
});

it("reopens a maintenance edit form with its unsaved changes on refresh", async () => {
    vi.mocked(api).mockClear();
    const user = userEvent.setup();
    const open = (url: string) =>
        render(
            <MemoryRouter initialEntries={[url]}>
                <MaintenanceRoutes />
            </MemoryRouter>,
        );

    const first = open("/maintenance?tab=cpcp");
    await user.click(screen.getByRole("button", { name: "View details" }));
    expect(api).not.toHaveBeenCalledWith(
        "/personnel/staff-lookup",
        expect.anything(),
    );
    await user.click(screen.getByRole("button", { name: "Edit", exact: true }));
    expect(api).toHaveBeenCalledWith(
        "/personnel/staff-lookup",
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    const url = "/maintenance/task-1/edit?tab=cpcp";
    expect(screen.getByTestId("location")).toHaveTextContent(url);
    const description = screen.getByLabelText("Description");
    await user.clear(description);
    await user.type(description, "Unsaved description");
    first.unmount();

    open(url);
    expect(
        screen.getByRole("dialog", { name: "Edit CPCP task" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Description")).toHaveValue(
        "Unsaved description",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByTestId("location")).toHaveTextContent(
        "/maintenance?tab=cpcp",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
});
