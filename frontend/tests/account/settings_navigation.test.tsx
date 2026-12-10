import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import MobileNavbar from "../../src/shared/components/navigation/mobile_navbar";
import Sidebar from "../../src/shared/components/navigation/sidebar";

function mount(
    position_name: string,
    features: string[],
    children: ReactNode,
    entry = "/settings?tab=display",
) {
    return render(
        <MemoryRouter initialEntries={[entry]}>
            <AuthContext.Provider
                value={{
                    user: {
                        account_UUID: "settings-navigation-account",
                        emp_UUID: "settings-navigation-employee",
                        username: "staff",
                        position: { position_UUID: "position", position_name },
                        features,
                    },
                    loading: false,
                    error: "",
                    login: vi.fn(),
                    logout: vi.fn(),
                    retry: vi.fn(),
                }}
            >
                {children}
            </AuthContext.Provider>
        </MemoryRouter>,
    );
}

afterEach(() => {
    cleanup();
    localStorage.removeItem("cistrs.sidebar.collapsed");
    localStorage.removeItem("cistrs.sidebar.position");
});

it.each([
    [
        "President / CEO",
        ["Dashboard", "Inventory", "User Accounts", "Audit Trail"],
    ],
    ["Inventory Officer", ["Dashboard", "Inventory"]],
    ["Maintenance Personnel", ["Dashboard", "Maintenance"]],
    ["Pilot", ["Dashboard", "Aircraft", "Logbook"]],
    ["Inventory and Maintenance", ["Dashboard", "Inventory", "Maintenance"]],
    ["Staff", []],
] as [string, string[]][])(
    "shows Settings once in the support navigation for %s",
    (position_name, features) => {
        mount(position_name, features, <Sidebar />);
        const sidebar = within(
            screen.getByRole("complementary", { name: "Sidebar" }),
        );
        const main = within(
            sidebar.getByRole("navigation", { name: "Main navigation" }),
        );
        const support = within(
            sidebar.getByRole("navigation", { name: "Help navigation" }),
        );
        expect(
            main.queryByRole("link", { name: "Settings" }),
        ).not.toBeInTheDocument();
        expect(
            support
                .getAllByRole("link")
                .map((link) => link.getAttribute("href")),
        ).toEqual(["/settings", "/help"]);
        expect(support.getByRole("link", { name: "Settings" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(sidebar.getAllByRole("link", { name: "Settings" })).toHaveLength(
            1,
        );
    },
);

it("keeps the Settings link accessible in the collapsed sidebar", async () => {
    localStorage.setItem("cistrs.sidebar.collapsed", "true");
    mount("Pilot", ["Dashboard", "Aircraft"], <Sidebar />);
    const settings = screen.getByRole("link", { name: "Settings" });
    expect(settings).toHaveAttribute("href", "/settings");
    expect(settings).toHaveAttribute("title", "Settings");
    expect(settings).toHaveAttribute("aria-current", "page");
    await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
});

it("includes Settings in the mobile More menu and closes it when selected", async () => {
    const proto = HTMLDialogElement.prototype;
    const show = Object.getOwnPropertyDescriptor(proto, "showModal");
    const close = Object.getOwnPropertyDescriptor(proto, "close");
    Object.defineProperties(proto, {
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
    try {
        mount("Pilot", ["Dashboard", "Aircraft"], <MobileNavbar />);
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: "More" }));
        const dialog = screen.getByRole("dialog", {
            name: "CISTRS Navigation",
        });
        const link = within(dialog).getByRole("link", { name: "Settings" });
        expect(link).toHaveAttribute("href", "/settings");
        await user.click(link);
        expect(dialog).not.toHaveAttribute("open");
    } finally {
        if (show) Object.defineProperty(proto, "showModal", show);
        else Reflect.deleteProperty(proto, "showModal");
        if (close) Object.defineProperty(proto, "close", close);
        else Reflect.deleteProperty(proto, "close");
    }
});

it.each([
    { features: ["User Accounts"] },
    { features: ["Audit Trail"] },
    { features: ["User Accounts", "Audit Trail"] },
])("groups administrative navigation for $features", ({ features }) => {
    mount("Staff", features, <Sidebar />);
    expect(
        screen.getByRole("link", { name: "System Management" }),
    ).toHaveAttribute("href", "/administration");
    expect(
        screen.queryByRole("link", { name: "User Accounts" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Audit Trail" }),
    ).not.toBeInTheDocument();
});

it("does not show administration without either permission", () => {
    mount("Staff", ["Inventory"], <Sidebar />);
    expect(
        screen.queryByRole("link", { name: "System Management" }),
    ).not.toBeInTheDocument();
});

it.each([
    "/users",
    "/users/account/edit",
    "/audit",
    "/administration/reference-data",
])("keeps administration active at %s", (entry) => {
    mount("Staff", ["User Accounts", "Audit Trail"], <Sidebar />, entry);
    expect(
        screen.getByRole("link", { name: "System Management" }),
    ).toHaveAttribute("aria-current", "page");
});
