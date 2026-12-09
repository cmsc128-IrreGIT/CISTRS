import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import SettingsPage from "../../src/features/account/pages/settings_page";
import AppLayout from "../../src/shared/layouts/app_layout";
import { set_display_theme } from "../../src/shared/hooks/use_display_theme";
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
                        account_UUID: "theme-test",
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

const workspace = () =>
    screen.getByRole("main").closest("[data-display-theme]");
const radio = (name: string) => screen.getByRole("radio", { name });

afterEach(() => {
    cleanup();
    set_display_theme("light");
    set_display_contrast("standard");
    localStorage.removeItem("cistrs.display.theme");
    localStorage.removeItem("cistrs.display.contrast");
    vi.unstubAllGlobals();
});

it("defaults to Light, applies Dark immediately and restores it on remount", async () => {
    const user = userEvent.setup();
    const view = mount();
    expect(radio("Light")).toBeChecked();
    expect(workspace()).toHaveAttribute("data-display-theme", "light");
    await user.click(radio("Dark"));
    expect(radio("Dark")).toBeChecked();
    expect(workspace()).toHaveAttribute("data-display-theme", "dark");
    expect(localStorage.getItem("cistrs.display.theme")).toBe("dark");
    view.unmount();
    mount();
    expect(radio("Dark")).toBeChecked();
    expect(workspace()).toHaveAttribute("data-display-theme", "dark");
    await user.click(radio("Light"));
    expect(workspace()).toHaveAttribute("data-display-theme", "light");
    expect(localStorage.getItem("cistrs.display.theme")).toBe("light");
});

it("follows live device changes only in System mode", async () => {
    const user = userEvent.setup();
    const media = new EventTarget();
    let dark = false;
    vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({
            get matches() {
                return query === "(prefers-color-scheme: dark)" && dark;
            },
            media: query,
            addEventListener: media.addEventListener.bind(media),
            removeEventListener: media.removeEventListener.bind(media),
        })),
    );
    mount();
    await user.click(radio("System"));
    expect(localStorage.getItem("cistrs.display.theme")).toBe("system");
    expect(workspace()).toHaveAttribute("data-display-theme", "light");
    act(() => {
        dark = true;
        media.dispatchEvent(new Event("change"));
    });
    expect(workspace()).toHaveAttribute("data-display-theme", "dark");
    await user.click(radio("Light"));
    act(() => {
        dark = false;
        media.dispatchEvent(new Event("change"));
    });
    act(() => {
        dark = true;
        media.dispatchEvent(new Event("change"));
    });
    expect(workspace()).toHaveAttribute("data-display-theme", "light");
});

it("retains the independent high contrast preference while changing themes", async () => {
    const user = userEvent.setup();
    set_display_contrast("high");
    mount();
    await user.click(radio("Dark"));
    expect(workspace()).toHaveAttribute("data-display-theme", "dark");
    expect(workspace()).toHaveAttribute("data-display-contrast", "high");
    await user.click(radio("Light"));
    expect(workspace()).toHaveAttribute("data-display-contrast", "high");
    expect(localStorage.getItem("cistrs.display.contrast")).toBe("high");
});
