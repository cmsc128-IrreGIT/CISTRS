import { choose_option } from "../fixtures/select_option";
import AircraftStatusPage from "../../src/features/aircraft/pages/aircraft_status_page";
import AircraftDetailsPage from "../../src/features/aircraft/pages/aircraft_details_page";
import PageHeader from "../../src/shared/components/ui/page_header";
import StatCard from "../../src/shared/components/ui/stat_card";
import { Package } from "lucide-react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router";
import AircraftPage from "../../src/features/aircraft/pages/aircraft_page";
import RecordFormPage from "../../src/shared/components/records/record_form_page";
import {
    AuthContext,
    type SessionUser,
} from "../../src/features/auth/hooks/auth_context";
import ForbiddenPage from "../../src/shared/pages/forbidden_page";
import NotFoundPage from "../../src/shared/pages/not_found_page";
import { aircraft_config } from "../../src/features/aircraft/config/aircraft_config";

vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => {
    const statuses = [
        {
            aircraft_status_UUID: "active",
            status_name: "Operational",
            description: "",
        },
        {
            aircraft_status_UUID: "maintenance",
            status_name: "Maintenance",
            description: "",
        },
    ];
    const aircraft = statuses.map((status, index) => ({
        id: `aircraft-demo-${index === 0 ? "a" : "b"}`,
        aircraft_UUID: `aircraft-demo-${index === 0 ? "a" : "b"}`,
        registration: index === 0 ? "RP-C8333" : "RP-C1738",
        model: "Cessna 172",
        current_aircraft_hours: "100",
        status: status.status_name,
        aircraft_status_UUID: status.aircraft_status_UUID,
        status_description: "",
        hours_updated_at: "",
        photo_url: null,
    }));
    return {
        default: () => aircraft,
        useAircraftData: () => ({
            aircraft,
            statuses,
            types: [],
            loading: false,
            error: "",
            reload: vi.fn(),
        }),
        useAircraftStatusHistory: () => [],
    };
});

beforeEach(() => {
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
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});
it("filters aircraft by status without the development banner", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <AircraftPage />
        </MemoryRouter>,
    );
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Status" }),
        "Maintenance",
    );
    expect(
        screen.getByRole("link", { name: "View RP-C1738" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "View RP-C8333" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByText(/Fictional preview records/),
    ).not.toBeInTheDocument();
});
it("opens status editing in a labelled dialog and preserves the save callback", async () => {
    const user = userEvent.setup();
    const save = vi.fn();
    const config = {
        ...aircraft_config,
        fields: aircraft_config.fields.filter((field) =>
            ["status", "notes"].includes(field.key),
        ),
    };
    render(
        <MemoryRouter>
            <RecordFormPage
                config={config}
                background_config={aircraft_config}
                rows={[
                    {
                        id: "a",
                        registration: "RP-DEMO",
                        model: "Demo",
                        status: "Operational",
                        notes: "",
                    },
                ]}
                record_id="a"
                on_save={save}
            />
        </MemoryRouter>,
    );
    expect(
        screen.getByRole("dialog", { name: "Update aircraft status" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("button", { name: "Close form" }),
    ).toBeInTheDocument();
    await choose_option(
        user,
        screen.getByLabelText("Recorded Status *"),
        "Maintenance",
    );
    await user.click(screen.getByRole("button", { name: "Save status" }));
    expect(save).toHaveBeenCalledExactlyOnceWith(
        { status: "Maintenance", notes: "" },
        "a",
    );
});
function mount_error_page(
    path: string,
    signed_in = false,
    state?: { source: string },
    loading = false,
) {
    const user: SessionUser | null = signed_in
        ? {
              account_UUID: "account",
              emp_UUID: "employee",
              username: "pilot",
              position: { position_UUID: "position", position_name: "Pilot" },
              features: [],
          }
        : null;
    render(
        <MemoryRouter initialEntries={[{ pathname: path, state }]}>
            <AuthContext.Provider
                value={{
                    user,
                    loading,
                    error: "",
                    retry: vi.fn(),
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <Routes>
                    <Route path="/403" element={<ForbiddenPage />} />
                    <Route path="/404" element={<NotFoundPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                    <Route
                        path="/dashboard"
                        element={<h1>Dashboard destination</h1>}
                    />
                    <Route
                        path="/settings"
                        element={<h1>Settings destination</h1>}
                    />
                    <Route path="/login" element={<h1>Login destination</h1>} />
                </Routes>
            </AuthContext.Provider>
        </MemoryRouter>,
    );
}

it.each(["/403", "/404", "/missing-page"])(
    "returns signed-out users to login from %s",
    async (path) => {
        mount_error_page(path);
        expect(screen.getByRole("link", { name: "CISTRS" })).toHaveAttribute(
            "href",
            "/login",
        );
        expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Go to dashboard" }),
        ).not.toBeInTheDocument();
        await userEvent.click(
            screen.getByRole("link", { name: "Return to sign in" }),
        );
        expect(
            screen.getByRole("heading", { name: "Login destination" }),
        ).toBeInTheDocument();
    },
);

it.each(["/403", "/404", "/missing-page"])(
    "returns signed-in users to dashboard from %s",
    async (path) => {
        mount_error_page(path, true);
        expect(
            screen.getByRole("heading", {
                name: path === "/403" ? "Access restricted" : "Page not found",
            }),
        ).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "CISTRS" })).toHaveAttribute(
            "href",
            "/dashboard",
        );
        expect(
            screen.queryByRole("link", { name: "Return to sign in" }),
        ).not.toBeInTheDocument();
        await userEvent.click(
            screen.getByRole("link", { name: "Go to dashboard" }),
        );
        expect(
            screen.getByRole("heading", { name: "Dashboard destination" }),
        ).toBeInTheDocument();
    },
);

it("returns denied reference-data visitors to personal settings", async () => {
    mount_error_page("/403", true, { source: "reference-data" });
    expect(
        screen.getByRole("link", { name: "Back to Settings" }),
    ).toHaveAttribute("href", "/settings?tab=account");
    await userEvent.click(
        screen.getByRole("link", { name: "Back to Settings" }),
    );
    expect(
        screen.getByRole("heading", { name: "Settings destination" }),
    ).toBeInTheDocument();
});

it("waits for session restoration before showing navigation", () => {
    mount_error_page("/403", false, undefined, true);
    expect(screen.getByRole("status")).toHaveTextContent(
        "Checking your session",
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

it("shows help beside a heading even when no custom text is supplied", async () => {
    const user = userEvent.setup();
    render(<PageHeader title="Inventory" title_id="inventory_title" />);
    await user.click(
        screen.getByRole("button", { name: "Help for Inventory" }),
    );
    expect(
        screen.getByRole("dialog", { name: "Inventory guide" }),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/Search by item name or part number/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("shows a text-sized loading placeholder for a pending summary value", () => {
    render(
        <StatCard
            label="Inventory Items"
            value="Loading…"
            description="Item records"
            icon={Package}
        />,
    );
    expect(
        screen.getByRole("status", { name: "Loading inventory items" }),
    ).toBeInTheDocument();
});

it("keeps aircraft details behind its status dialog and returns to those details on close", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/aircraft/aircraft-demo-a/status"]}>
            <Routes>
                <Route
                    path="/aircraft/:aircraft_id/status"
                    element={<AircraftStatusPage />}
                />
                <Route
                    path="/aircraft/:aircraft_id"
                    element={<AircraftDetailsPage />}
                />
            </Routes>
        </MemoryRouter>,
    );
    expect(
        screen.getByRole("heading", { name: "RP-C8333" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("heading", { name: "Aircraft" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close form" }));
    expect(
        screen.queryByRole("dialog", { name: "Update aircraft status" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "RP-C8333" }),
    ).toBeInTheDocument();
});
