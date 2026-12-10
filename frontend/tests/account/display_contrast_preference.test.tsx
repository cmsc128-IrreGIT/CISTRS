import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import SettingsPage from "../../src/features/account/pages/settings_page";
import AppLayout from "../../src/shared/layouts/app_layout";
import { set_display_contrast } from "../../src/shared/hooks/use_display_contrast";

vi.mock("../../src/features/notifications/hooks/use_notifications", () => ({
    default: () => ({
        notifications: [],
        loading: false,
        error: null,
        setRead: vi.fn(),
        markAllRead: vi.fn(),
        refresh: vi.fn(),
    }),
}));

function mount() {
    return render(
        <MemoryRouter initialEntries={["/settings?tab=display"]}>
            <AuthContext
                value={{
                    user: {
                        account_UUID: "contrast-test",
                        emp_UUID: "employee",
                        username: "pilot",
                        position: {
                            position_UUID: "position",
                            position_name: "Pilot",
                        },
                        features: ["Dashboard"],
                    },
                    loading: false,
                    error: "",
                    retry: vi.fn(),
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <Routes>
                    <Route element={<AppLayout />}>
                        <Route path="/settings" element={<SettingsPage />} />
                    </Route>
                </Routes>
            </AuthContext>
        </MemoryRouter>,
    );
}

afterEach(() => {
    cleanup();
    set_display_contrast("standard");
    localStorage.removeItem("cistrs.display.contrast");
});

it("defaults to Standard, applies High contrast immediately, persists and restores Standard", async () => {
    const user = userEvent.setup();
    localStorage.removeItem("cistrs.display.contrast");
    const view = mount();
    const select = () =>
        screen.getByRole("combobox", { name: "Display contrast" });
    const workspace = () =>
        screen.getByRole("main").closest("[data-display-contrast]");
    expect(select()).toHaveAttribute("data-value", "standard");
    expect(workspace()).toHaveAttribute("data-display-contrast", "standard");
    await user.click(select());
    await user.click(screen.getByRole("option", { name: "High contrast" }));
    expect(workspace()).toHaveAttribute("data-display-contrast", "high");
    expect(localStorage.getItem("cistrs.display.contrast")).toBe("high");
    view.unmount();
    mount();
    expect(select()).toHaveAttribute("data-value", "high");
    expect(workspace()).toHaveAttribute("data-display-contrast", "high");
    await user.click(select());
    await user.click(screen.getByRole("option", { name: "Standard" }));
    expect(workspace()).toHaveAttribute("data-display-contrast", "standard");
    expect(localStorage.getItem("cistrs.display.contrast")).toBe("standard");
});
