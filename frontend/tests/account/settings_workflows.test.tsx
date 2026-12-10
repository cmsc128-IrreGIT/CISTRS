import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import AppLayout from "../../src/shared/layouts/app_layout";
import { afterEach, expect, it, vi } from "vitest";
import SettingsPage from "../../src/features/account/pages/settings_page";
import NotificationsPage from "../../src/features/notifications/pages/notifications_page";
import {
    get_default_inbox_view,
    save_default_inbox_view,
} from "../../src/features/notifications/config/inbox_preference";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import useSidebarPreference, {
    set_sidebar_collapsed,
    set_sidebar_position,
    set_back_button_position,
    useSidebarPosition,
} from "../../src/shared/hooks/use_sidebar_preference";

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

async function choose_setting(
    user: ReturnType<typeof userEvent.setup>,
    control: HTMLElement,
    value: string,
) {
    await user.click(control);
    const option = screen
        .getAllByRole("option")
        .find((item) => item.getAttribute("data-value") === value);
    if (!option) throw new Error("Missing option: " + value);
    await user.click(option);
    expect(control).toHaveAttribute("aria-expanded", "false");
}

function SidebarPreview() {
    const collapsed = useSidebarPreference();
    const position = useSidebarPosition();
    return (
        <button
            data-position={position}
            onClick={() => set_sidebar_collapsed(!collapsed)}
        >
            {collapsed ? "Expand sidebar" : "Collapse sidebar"}
        </button>
    );
}

function mount(path: string, features: string[] = [], account_id = "account") {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <AuthContext
                value={{
                    user: {
                        account_UUID: account_id,
                        emp_UUID: "employee",
                        username: "pilot",
                        position: {
                            position_UUID: "position",
                            position_name: "Pilot",
                        },
                        features,
                    },
                    loading: false,
                    error: "",
                    retry: vi.fn(),
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <SidebarPreview />
                <SettingsPage />
            </AuthContext>
        </MemoryRouter>,
    );
}

afterEach(() => {
    cleanup();
    set_sidebar_collapsed(false);
    localStorage.removeItem("cistrs.sidebar.collapsed");
    set_sidebar_position("left");
    localStorage.removeItem("cistrs.sidebar.position");
    set_back_button_position("right");
    localStorage.removeItem("cistrs.back-button.position");
    localStorage.removeItem("cistrs.notifications.default-view.account");
    localStorage.removeItem("cistrs.notifications.default-view.other");
});

it.each([
    { features: ["User Accounts", "Notifications"] },
    { features: ["Notifications"] },
])(
    "keeps all personal settings tabs inside the workspace card (%j)",
    async ({ features }) => {
        const user = userEvent.setup();
        mount("/settings", features);
        const tabs = screen.getByRole("navigation", {
            name: "Settings sections",
        });
        const card = tabs.closest(".rounded-xl.border.bg-white");
        expect(card).not.toBeNull();
        expect(card).toContainElement(
            screen.getByRole("heading", { name: "Account information" }),
        );
        expect(card).not.toContainElement(
            screen.getByRole("navigation", { name: "Breadcrumb" }),
        );

        await user.click(screen.getByRole("link", { name: "Display" }));
        expect(card).toContainElement(
            screen.getByRole("heading", { name: "Workspace display" }),
        );
        await user.click(screen.getByRole("link", { name: "Notifications" }));
        expect(card).toContainElement(
            screen.getByRole("heading", { name: "Inbox preferences" }),
        );
    },
);

it("keeps sidebar preference in sync and persists it across remounts", async () => {
    const user = userEvent.setup();
    const view = mount("/settings?tab=display");
    const select = screen.getByRole("combobox", { name: "Sidebar view" });
    await choose_setting(user, select, "collapsed");
    expect(
        screen.getByRole("button", { name: "Expand sidebar" }),
    ).toBeInTheDocument();
    expect(localStorage.getItem("cistrs.sidebar.collapsed")).toBe("true");
    view.unmount();
    mount("/settings?tab=display");
    expect(
        screen.getByRole("combobox", { name: "Sidebar view" }),
    ).toHaveAttribute("data-value", "collapsed");
    await user.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(
        screen.getByRole("combobox", { name: "Sidebar view" }),
    ).toHaveAttribute("data-value", "expanded");
});

it("shows personal settings without claiming unavailable capabilities", async () => {
    const user = userEvent.setup();
    mount("/settings");
    expect(
        screen.getByRole("heading", { name: "Password assistance" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "View my profile" }),
    ).toHaveAttribute("href", "/profile");
    await user.click(screen.getByRole("link", { name: "Notifications" }));
    expect(screen.getByText("Not assigned")).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Open notifications" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Reference Data" }),
    ).not.toBeInTheDocument();
});

it("persists sidebar position independently of the collapsed state", async () => {
    const user = userEvent.setup();
    const view = mount("/settings?tab=display");
    const position = screen.getByRole("combobox", { name: "Sidebar position" });
    expect(position).toHaveAttribute("data-value", "left");
    await choose_setting(user, position, "right");
    expect(localStorage.getItem("cistrs.sidebar.position")).toBe("right");
    expect(
        screen.getByRole("button", { name: "Collapse sidebar" }),
    ).toHaveAttribute("data-position", "right");
    await choose_setting(
        user,
        screen.getByRole("combobox", { name: "Sidebar view" }),
        "collapsed",
    );
    expect(
        screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("data-position", "right");
    view.unmount();
    mount("/settings?tab=display");
    expect(
        screen.getByRole("combobox", { name: "Sidebar position" }),
    ).toHaveAttribute("data-value", "right");
    expect(
        screen.getByRole("combobox", { name: "Sidebar view" }),
    ).toHaveAttribute("data-value", "collapsed");
    await choose_setting(
        user,
        screen.getByRole("combobox", { name: "Sidebar position" }),
        "left",
    );
    expect(
        screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("data-position", "left");
    expect(localStorage.getItem("cistrs.sidebar.position")).toBe("left");
});

it("moves the actual desktop sidebar and workspace together", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/settings?tab=display"]}>
            <AuthContext
                value={{
                    user: {
                        account_UUID: "layout-account",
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
    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    const workspace = screen.getByRole("main").parentElement!;
    expect(sidebar).toHaveClass("md:col-start-1");
    expect(workspace).toHaveClass("md:col-start-2");
    await choose_setting(
        user,
        screen.getByRole("combobox", { name: "Sidebar position" }),
        "right",
    );
    expect(sidebar).toHaveClass("md:col-start-2");
    expect(workspace).toHaveClass("md:col-start-1");
    expect(sidebar.parentElement).toHaveClass(
        "md:grid-cols-[minmax(0,1fr)_auto]",
    );
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(sidebar).toHaveClass("w-[72px]");
    expect(sidebar).toHaveClass("md:col-start-2");
});

it("shows Settings help on focus and dismisses it with Escape", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/settings"]}>
            <AuthContext
                value={{
                    user: {
                        account_UUID: "help-account",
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
    const help = screen.getByRole("button", { name: "About Settings" });
    expect(help).toHaveAccessibleDescription(
        "Manage your account and workspace preferences.",
    );
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.hover(help);
    expect(screen.getByRole("tooltip")).toBeVisible();
    await user.unhover(help);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.click(help);
    expect(screen.getByRole("tooltip")).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(help).toHaveFocus();
    const account = screen.getByRole("link", { name: "Account" });
    const display = screen.getByRole("link", { name: "Display" });
    expect(account).toHaveAttribute("aria-current", "page");
    expect(display).toHaveClass("bg-[#f3f6f9]");
    await user.click(display);
    expect(display).toHaveAttribute("aria-current", "page");
    expect(account).toHaveClass("bg-[#f3f6f9]");
    expect(
        screen.getByRole("combobox", { name: "Sidebar position" }),
    ).toBeInTheDocument();
});

it("shows the signed-in account and links to existing password assistance", () => {
    mount("/settings");
    expect(
        screen.getByRole("heading", { name: "Account information" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Signed in")).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Request password assistance" }),
    ).toHaveAttribute("href", "/forgot-password");
    expect(
        screen.queryByRole("button", { name: "Change password" }),
    ).not.toBeInTheDocument();
});

it("distinguishes managed delivery from editable inbox preferences", async () => {
    const user = userEvent.setup();
    mount("/settings?tab=notifications", ["Notifications"]);
    expect(
        screen.getByRole("heading", { name: "Notification delivery" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Managed", { exact: true })).toHaveLength(2);
    const help = screen.getByRole("button", {
        name: "About notification delivery",
    });
    expect(help).toHaveAccessibleDescription(
        "Personal delivery changes are not available. Required operational and compliance alerts are managed by the system.",
    );
    await user.click(help);
    const tooltip = document.getElementById(
        help.getAttribute("aria-describedby")!,
    );
    expect(tooltip).toHaveClass("group-focus-within/help:visible");
    await user.keyboard("{Escape}");
    expect(tooltip).not.toHaveClass("group-focus-within/help:visible");
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(
        screen.getByRole("combobox", { name: "Default notification view" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Open notifications" }),
    ).toHaveAttribute("href", "/notifications");
});

it("saves the inbox default independently for each account", async () => {
    const user = userEvent.setup();
    const view = mount("/settings?tab=notifications", ["Notifications"]);
    const select = screen.getByRole("combobox", {
        name: "Default notification view",
    });
    expect(select).toHaveAttribute("data-value", "all");
    await choose_setting(user, select, "unread");
    expect(select).toHaveAttribute("data-value", "unread");
    expect(get_default_inbox_view("account")).toBe("unread");
    expect(screen.getByRole("status")).toHaveTextContent("Preference saved");
    view.unmount();
    const other = mount(
        "/settings?tab=notifications",
        ["Notifications"],
        "other",
    );
    expect(
        screen.getByRole("combobox", { name: "Default notification view" }),
    ).toHaveAttribute("data-value", "all");
    other.unmount();
    mount("/settings?tab=notifications", ["Notifications"]);
    expect(
        screen.getByRole("combobox", { name: "Default notification view" }),
    ).toHaveAttribute("data-value", "unread");
    expect(screen.queryByText("Email and SMS")).not.toBeInTheDocument();
});

it("applies the saved inbox default without changing the saved preference when filtering manually", async () => {
    expect(save_default_inbox_view("account", "unread")).toBe(true);
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/notifications"]}>
            <AuthContext
                value={{
                    user: {
                        account_UUID: "account",
                        emp_UUID: "employee",
                        username: "pilot",
                        position: {
                            position_UUID: "position",
                            position_name: "Pilot",
                        },
                        features: ["Notifications"],
                    },
                    loading: false,
                    error: "",
                    retry: vi.fn(),
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <NotificationsPage />
            </AuthContext>
        </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Unread (0)" })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    await user.click(screen.getByRole("button", { name: "All (0)" }));
    expect(screen.getByRole("button", { name: "All (0)" })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    expect(get_default_inbox_view("account")).toBe("unread");
});

it("supports keyboard selection and Escape dismissal in Settings", async () => {
    const user = userEvent.setup();
    mount("/settings?tab=display");
    const control = screen.getByRole("combobox", { name: "Sidebar position" });
    control.focus();
    await user.keyboard("{Enter}");
    expect(control).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("option", { name: "Left" })).toHaveAttribute(
        "aria-selected",
        "true",
    );
    await user.keyboard("{ArrowDown}{Enter}");
    expect(control).toHaveAttribute("data-value", "right");
    expect(control).toHaveAttribute("aria-expanded", "false");
    expect(control).toHaveFocus();
    await user.keyboard("{Enter}{ArrowUp}{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(control).toHaveAttribute("data-value", "right");
    expect(localStorage.getItem("cistrs.sidebar.position")).toBe("right");
});

it("defaults Back to the right and persists an independent left or right preference", async () => {
    const user = userEvent.setup();
    const first = mount("/settings?tab=display");
    const back = screen.getByRole("navigation", { name: "Back navigation" });
    expect(back).toHaveClass("justify-end");
    const position = screen.getByRole("combobox", {
        name: "Back button position",
    });
    expect(position).toHaveTextContent("Right");
    await choose_setting(user, position, "left");
    expect(back).toHaveClass("justify-start");
    expect(
        screen.getByRole("combobox", { name: "Sidebar position" }),
    ).toHaveTextContent("Left");
    expect(localStorage.getItem("cistrs.back-button.position")).toBe("left");
    first.unmount();
    mount("/settings?tab=display");
    const restored = screen.getByRole("combobox", {
        name: "Back button position",
    });
    expect(restored).toHaveTextContent("Left");
    await choose_setting(user, restored, "right");
    expect(
        screen.getByRole("navigation", { name: "Back navigation" }),
    ).toHaveClass("justify-end");
});
