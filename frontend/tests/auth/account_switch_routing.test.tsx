// CISTRS account-switch regression coverage.
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, Outlet, Route, Routes, useLocation } from "react-router";
import AuthProvider from "../../src/features/auth/components/auth_provider";
import RequireSession from "../../src/features/auth/components/require_session";
import LoginPage from "../../src/features/auth/pages/login_page";
import {
    useAuth,
    type SessionUser,
} from "../../src/features/auth/hooks/auth_context";
import { get_sign_in_destination } from "../../src/features/auth/utils/sign_in_destination";
import { api, get_token, set_token } from "../../src/shared/api/client";

// Keep the actual authentication provider, login page and session guard;
// isolate the layout from unrelated dashboard requests.
vi.mock("../../src/shared/layouts/app_layout", () => ({
    default: function TestLayout() {
        const { user, logout } = useAuth();
        return (
            <>
                <p>{user?.username}</p>
                <button onClick={() => void logout()}>Log out</button>
                <button
                    onClick={() =>
                        void api("/session-probe").catch(() => undefined)
                    }
                >
                    Expire session
                </button>
                <Outlet />
            </>
        );
    },
}));

const admin: SessionUser = {
    account_UUID: "admin-account",
    emp_UUID: "admin-employee",
    username: "test.admin",
    full_name: "Test Administrator",
    position: {
        position_UUID: "admin-position",
        position_name: "Administrator",
    },
    features: [
        "Dashboard",
        "Personnel",
        "User Accounts",
        "Availability",
        "Audit Trail",
    ],
};
const staff: SessionUser = {
    ...admin,
    account_UUID: "staff-account",
    emp_UUID: "staff-employee",
    username: "test.mechanic",
    full_name: "Test Mechanic",
    position: {
        position_UUID: "staff-position",
        position_name: "Chief Aircraft Mechanic",
    },
    features: ["Dashboard", "Maintenance", "Availability"],
};

function LoginWithRouteProbe() {
    const location = useLocation();
    return (
        <>
            <span data-testid="resume-route">
                {location.state?.from ?? "none"}
            </span>
            <LoginPage />
        </>
    );
}

function mount(from: string, logout_status = 200) {
    set_token("admin-token");
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/auth/me")) return Response.json(admin);
        if (url.endsWith("/auth/logout"))
            return Response.json({}, { status: logout_status });
        if (url.endsWith("/session-probe"))
            return Response.json({}, { status: 401 });
        if (url.endsWith("/auth/login"))
            return Response.json({ token: "staff-token", user: staff });
        throw new Error("Unexpected request: " + url);
    });
    vi.stubGlobal("fetch", fetcher);
    render(
        <MemoryRouter initialEntries={[from]}>
            <AuthProvider>
                <Routes>
                    <Route path="/login" element={<LoginWithRouteProbe />} />
                    <Route element={<RequireSession />}>
                        <Route path="/dashboard" element={<h1>Dashboard</h1>} />
                        <Route
                            path="/personnel/availability"
                            element={<h1>Availability workspace</h1>}
                        />
                        <Route
                            path="/administration/reference-data"
                            element={<h1>Reference data workspace</h1>}
                        />
                        <Route
                            path="/maintenance"
                            element={<h1>Maintenance workspace</h1>}
                        />
                    </Route>
                    <Route path="/403" element={<h1>Access restricted</h1>} />
                </Routes>
            </AuthProvider>
        </MemoryRouter>,
    );
}

async function sign_in(person: ReturnType<typeof userEvent.setup>) {
    await person.type(screen.getByLabelText("Username"), "test.mechanic");
    await person.type(screen.getByLabelText("Password"), "test-password1");
    await person.click(screen.getByRole("button", { name: "Log in" }));
}

afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.unstubAllGlobals();
});

it.each([
    ["/personnel/availability", 200],
    ["/administration/reference-data", 200],
    ["/administration/reference-data", 401],
] as const)(
    "starts a fresh sign-in after logout from %s (HTTP %i)",
    async (from, status) => {
        mount(from, status);
        const person = userEvent.setup();
        expect(await screen.findByText("test.admin")).toBeInTheDocument();
        await person.click(screen.getByRole("button", { name: "Log out" }));
        expect(await screen.findByTestId("resume-route")).toHaveTextContent(
            /^none$/,
        );
        expect(get_token()).toBeNull();
        await sign_in(person);
        expect(
            await screen.findByRole("heading", { name: "Dashboard" }),
        ).toBeInTheDocument();
        expect(screen.getByText("test.mechanic")).toBeInTheDocument();
        expect(screen.queryByText("test.admin")).not.toBeInTheDocument();
        expect(get_token()).toBe("staff-token");
    },
);

it("preserves an allowed deep link after actual session expiry", async () => {
    mount("/maintenance?view=due");
    const person = userEvent.setup();
    await screen.findByText("test.admin");
    await person.click(screen.getByRole("button", { name: "Expire session" }));
    expect(await screen.findByTestId("resume-route")).toHaveTextContent(
        "/maintenance?view=due",
    );
    await sign_in(person);
    expect(
        await screen.findByRole("heading", { name: "Maintenance workspace" }),
    ).toBeInTheDocument();
});

it.each([
    "/administration",
    "/administration/reference-data",
    "/users",
    "/audit",
    "/aircraft/aircraft-1",
    "/logbook/entry-1/edit",
])(
    "rejects a former account’s inaccessible sign-in destination: %s",
    (from) => {
        expect(get_sign_in_destination(staff, from)).toBe("/dashboard");
    },
);

it("preserves authorized administration and module links", () => {
    expect(
        get_sign_in_destination(admin, "/administration/reference-data"),
    ).toBe("/administration/reference-data");
    expect(get_sign_in_destination(staff, "/maintenance?view=due")).toBe(
        "/maintenance?view=due",
    );
});
