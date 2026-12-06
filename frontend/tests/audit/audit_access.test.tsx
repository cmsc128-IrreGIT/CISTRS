import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import AuditTrailWorkspace from "../../src/features/audit/pages/audit_trail_workspace";
import NavigationLinks from "../../src/shared/components/navigation/navigation_links";

function render_audit_access(features: string[]) {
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
            <MemoryRouter initialEntries={["/audit"]}>
                <nav>
                    <NavigationLinks />
                </nav>
                <Routes>
                    <Route element={<AuditTrailWorkspace />}>
                        <Route
                            path="/audit"
                            element={<p>Audit trail content</p>}
                        />
                    </Route>
                    <Route path="/403" element={<p>Access denied</p>} />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>,
    );
}

describe("audit trail access", () => {
    it("hides navigation and blocks users without the feature", () => {
        render_audit_access(["User Accounts"]);

        expect(
            screen.queryByRole("link", { name: "Audit Trail" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("Access denied")).toBeInTheDocument();
    });

    it("shows navigation and allows users with the feature", () => {
        render_audit_access(["Audit Trail"]);

        expect(
            screen.getByRole("link", { name: "Audit Trail" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Audit trail content")).toBeInTheDocument();
    });
});
