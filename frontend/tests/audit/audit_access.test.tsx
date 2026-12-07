import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import AdministrationWorkspace from "../../src/features/administration/pages/administration_workspace";
import AuditTrailWorkspace from "../../src/features/audit/pages/audit_trail_workspace";
import NavigationLinks from "../../src/shared/components/navigation/navigation_links";

function render_audit_access(features: string[], entry = "/audit") {
    return render(
        <AuthContext.Provider
            value={{
                user: {
                    account_UUID: "account-1",
                    emp_UUID: "employee-1",
                    username: "admin",
                    position: {
                        position_UUID: "position-1",
                        position_name: "Administrator",
                    },
                    features,
                },
                loading: false,
                error: "",
                retry: () => {},
                login: async () => {},
                logout: async () => {},
            }}
        >
            <MemoryRouter initialEntries={[entry]}>
                <nav>
                    <NavigationLinks />
                </nav>
                <Routes>
                    <Route element={<AdministrationWorkspace />}>
                        <Route path="/administration" element={<></>} />
                        <Route
                            path="/users"
                            element={<p>Accounts content</p>}
                        />
                        <Route
                            path="/users/:account_id"
                            element={<p>Account details content</p>}
                        />
                        <Route
                            path="/administration/reference-data"
                            element={<p>Reference data content</p>}
                        />
                        <Route element={<AuditTrailWorkspace />}>
                            <Route
                                path="/audit"
                                element={<p>Audit trail content</p>}
                            />
                        </Route>
                    </Route>
                    <Route
                        path="/dashboard"
                        element={<p>Dashboard content</p>}
                    />
                    <Route path="/403" element={<p>Access denied</p>} />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>,
    );
}

describe("audit trail access", () => {
    it("hides the audit tab and blocks users without the feature", () => {
        render_audit_access(["User Accounts"]);

        expect(
            screen.queryByRole("link", { name: "Activity Log" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "System Management" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Access denied")).toBeInTheDocument();
    });

    it("shows navigation and allows users with the feature", () => {
        render_audit_access(["Audit Trail"]);

        expect(
            screen.getByRole("link", { name: "Activity Log" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Audit trail content")).toBeInTheDocument();
    });
});

it("opens the first permitted tab for audit-only users", () => {
    render_audit_access(["Audit Trail"], "/administration");
    expect(screen.getByText("Audit trail content")).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "User Accounts" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Reference data" }),
    ).not.toBeInTheDocument();
});

it("opens User Accounts first when both permissions are assigned", () => {
    render_audit_access(["User Accounts", "Audit Trail"], "/administration");
    expect(screen.getByText("Accounts content")).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Reference data" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Activity Log" }),
    ).toBeInTheDocument();
});

it.each(["/users", "/administration"])(
    "returns from the User Accounts list to Dashboard at %s",
    async (entry) => {
        render_audit_access(["Dashboard", "User Accounts"], entry);
        expect(screen.getByText("Accounts content")).toBeInTheDocument();
        const back = within(
            screen.getByRole("navigation", { name: "Back navigation" }),
        ).getByRole("link", { name: "Back to Dashboard" });
        expect(back).toHaveAttribute("href", "/dashboard");
        await userEvent.setup().click(back);
        expect(screen.getByText("Dashboard content")).toBeInTheDocument();
    },
);

it("returns from account details to the User Accounts list", async () => {
    render_audit_access(["Dashboard", "User Accounts"], "/users/account-1");
    expect(screen.getByText("Account details content")).toBeInTheDocument();
    const back = within(
        screen.getByRole("navigation", { name: "Back navigation" }),
    ).getByRole("link", { name: "Back to User Accounts" });
    expect(back).toHaveAttribute("href", "/users");
    await userEvent.setup().click(back);
    expect(screen.getByText("Accounts content")).toBeInTheDocument();
});

it("renders the administration breadcrumb before the activity tabs", () => {
    render_audit_access(["Audit Trail"]);
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    const tabs = screen.getByRole("navigation", {
        name: "System Management sections",
    });
    expect(within(breadcrumb).getByText("Activity Log")).toBeInTheDocument();
    expect(
        within(tabs).getByRole("link", { name: "Activity Log" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
        breadcrumb.compareDocumentPosition(tabs) &
            Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
});

it("uses the shared workspace tab styling and icons", () => {
    render_audit_access(["User Accounts", "Audit Trail"], "/users");
    const tabs = screen.getByRole("navigation", {
        name: "System Management sections",
    });
    expect(
        within(tabs).getByRole("link", { name: "User Accounts" }),
    ).toHaveClass("bg-[#152e45]", "text-white");
    for (const name of ["Reference data", "Activity Log"]) {
        expect(within(tabs).getByRole("link", { name })).toHaveClass(
            "bg-[#f3f6f9]",
            "text-slate-700",
        );
    }
});

it.each([
    ["/users", "Accounts content"],
    ["/administration/reference-data", "Reference data content"],
    ["/audit", "Audit trail content"],
])(
    "keeps administration content and tabs in the same workspace card at %s",
    (entry, content) => {
        render_audit_access(["User Accounts", "Audit Trail"], entry);
        const tabs = screen.getByRole("navigation", {
            name: "System Management sections",
        });
        const card = tabs.closest(".rounded-xl.border.bg-white");
        expect(card).not.toBeNull();
        expect(card).toContainElement(screen.getByText(content));
        expect(card).not.toContainElement(
            screen.getByRole("navigation", { name: "Breadcrumb" }),
        );
    },
);
