import { choose_option } from "../fixtures/select_option";
import {
    cleanup,
    render,
    screen,
    within,
    waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import MaintenancePage from "../../src/features/maintenance/pages/maintenance_page";
import { fleet, mockMaintenance } from "../fixtures/maintenance_live";
vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    default: () =>
        fleet.map((row) => ({
            ...row,
            current_aircraft_hours: String(row.current_hours),
        })),
}));
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});
function mount(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <Routes>
                <Route path="/maintenance" element={<MaintenancePage />} />
                <Route
                    path="/maintenance/new"
                    element={<MaintenancePage create_on_load />}
                />
            </Routes>
        </MemoryRouter>,
    );
}
it("creates a scoped CPCP task through the API and reloads it in the fleet register", async () => {
    const fetcher = mockMaintenance([]);
    const user = userEvent.setup();
    const first = mount("/maintenance?tab=cpcp&aircraft=RP-C8333");
    const add = await screen.findByRole("button", { name: "Add CPCP task" });
    await waitFor(() => expect(add).toBeEnabled());
    await user.click(add);
    const dialog = within(
        await screen.findByRole("dialog", { name: "Add CPCP task" }),
    );
    await waitFor(() =>
        expect(
            dialog.getByRole("combobox", { name: /Assigned to/ }),
        ).toBeEnabled(),
    );
    await choose_option(
        user,
        dialog.getByRole("combobox", { name: /Aircraft/ }),
        "aircraft-a",
    );
    await choose_option(
        user,
        dialog.getByRole("combobox", { name: /Assigned to/ }),
        "employee-1",
    );
    await user.type(
        dialog.getByRole("textbox", { name: /Task reference/ }),
        "CPCP-016",
    );
    await user.type(
        dialog.getByLabelText("Description"),
        "Inspect brake assembly",
    );
    await user.click(dialog.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("CPCP-016")).toBeInTheDocument();
    const post = fetcher.mock.calls.find(
        ([url, init]) =>
            String(url).endsWith("/maintenance/cpcp-tasks") &&
            init?.method === "POST",
    );
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
        aircraft_UUID: "aircraft-a",
        assigned_to: "employee-1",
        task_reference: "CPCP-016",
        description: "Inspect brake assembly",
    });
    first.unmount();
    mount("/maintenance?tab=cpcp");
    await screen.findByText("CPCP-016");
    await user.type(
        screen.getByRole("searchbox", { name: "Search maintenance" }),
        "CPCP-016",
    );
    const row = within(screen.getByRole("row", { name: /CPCP-016/ }));
    await user.click(row.getByRole("button", { name: "View details" }));
    const view = within(
        await screen.findByRole("dialog", { name: "View CPCP task" }),
    );
    expect(view.getByText("Inspect brake assembly")).toBeInTheDocument();
    expect(view.getByText("RP-C8333")).toBeInTheDocument();
}, 15_000);
