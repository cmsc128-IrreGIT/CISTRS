import { choose_option } from "../fixtures/select_option";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import AppRoutes from "../../src/app/app_routes";
import SettingsPage from "../../src/features/account/pages/settings_page";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import NotificationPreferencesPage from "../../src/features/notifications/pages/notification_preferences_page";
import NotificationsPage from "../../src/features/notifications/pages/notifications_page";
import ToastProvider from "../../src/shared/components/feedback/toast_provider";

import {
    notificationsApi,
    type NotificationItem,
} from "../../src/shared/api/client";
import NotificationItemRow from "../../src/features/notifications/components/notification_item";

const api_rows: NotificationItem[] = [
    ["stock", "Stock review: Brake Pad Set", "Inventory", false],
    ["maintenance", "Maintenance reminder", "Maintenance", false],
    ["license", "License expiry reminder", "Personnel", false],
    ["adjustment", "Stock adjustment", "Inventory", true],
].map(([id, title, category, read]) => ({
    recipient_UUID: String(id),
    notification_UUID: `notification-${id}`,
    title: String(title),
    message: String(title) + " details",
    category: category as NotificationItem["category"],
    severity: "Info" as const,
    event_code: "TEST_EVENT",
    created_at: "2026-10-01T08:00:00Z",
    read_at: read ? "2026-10-02T08:00:00Z" : null,
    is_read: Boolean(read),
}));
function mock_inbox(rows = api_rows) {
    vi.spyOn(notificationsApi, "list").mockResolvedValue({
        items: rows,
        total: rows.length,
        unread_count: rows.filter((row) => !row.is_read).length,
        page: 1,
        limit: 100,
    });
    vi.spyOn(notificationsApi, "markRead").mockImplementation(
        async (recipient_UUID) => ({ recipient_UUID, is_read: true }),
    );
    vi.spyOn(notificationsApi, "markAllRead").mockResolvedValue({ updated: 3 });
}
beforeEach(() => mock_inbox());

function mount(
    account: string,
    features = ["Inventory", "Maintenance", "Personnel"],
    initial_path = "/notifications",
) {
    return render(
        <MemoryRouter initialEntries={[initial_path]}>
            <AuthContext
                value={{
                    user: {
                        account_UUID: account,
                        emp_UUID: "person",
                        username: account,
                        features,
                        position: {
                            position_UUID: "position",
                            position_name: "Inventory Officer",
                        },
                    },
                    loading: false,
                    error: "",
                    retry: vi.fn(),
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <ToastProvider />
                <Routes>
                    <Route
                        path="/notifications"
                        element={<NotificationsPage />}
                    />
                    <Route
                        path="/maintenance"
                        element={<h1>Maintenance destination</h1>}
                    />
                    <Route
                        path="/inventory"
                        element={<h1>Inventory destination</h1>}
                    />
                    <Route
                        path="/personnel"
                        element={<h1>Personnel destination</h1>}
                    />
                    <Route
                        path="/notifications/preferences"
                        element={<NotificationPreferencesPage />}
                    />
                    <Route path="/settings" element={<SettingsPage />} />
                </Routes>
            </AuthContext>
        </MemoryRouter>,
    );
}

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it("filters the inbox and updates individual and bulk read states", async () => {
    mount("inbox-live");
    const user = userEvent.setup();
    expect(
        await screen.findByRole("button", { name: "All (4)" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
        screen.getByRole("link", { name: "Stock review: Brake Pad Set" }),
    ).toHaveAttribute("href", "/inventory");
    expect(
        screen.getByRole("link", { name: "License expiry reminder" }),
    ).toHaveAttribute("href", "/personnel");
    const filter = screen.getByRole("combobox", { name: "Filter by feature" });
    await choose_option(user, filter, "inventory");
    expect(
        screen.queryByText("Maintenance reminder", { exact: true }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Stock adjustment" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Unread (1)" }));
    expect(
        screen.queryByRole("link", { name: "Stock adjustment" }),
    ).not.toBeInTheDocument();
    await user.click(
        screen.getByRole("button", {
            name: "Mark as read: Stock review: Brake Pad Set",
        }),
    );
    expect(
        await screen.findByRole("heading", {
            name: "No matching notifications",
        }),
    ).toBeInTheDocument();
    expect(notificationsApi.markRead).toHaveBeenCalledWith("stock");
    await user.click(screen.getByRole("button", { name: "All (2)" }));
    expect(
        screen.queryByRole("button", { name: /Mark as unread/ }),
    ).not.toBeInTheDocument();
    await choose_option(user, filter, "all");
    await user.click(screen.getByRole("button", { name: "Unread (2)" }));
    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(
        await screen.findByRole("heading", { name: "All caught up" }),
    ).toBeInTheDocument();
    expect(notificationsApi.markAllRead).toHaveBeenCalledWith(undefined);
    expect(
        screen.getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
});

it("centralizes the legacy notification preferences route without enabling unsupported delivery controls", async () => {
    mount(
        "preferences-preview",
        ["Notifications"],
        "/notifications/preferences",
    );
    expect(
        await screen.findByRole("heading", { name: "Settings" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Notification delivery" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("button", { name: "About notification delivery" }),
    ).toHaveAccessibleDescription(
        /Personal delivery changes are not available/,
    );
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Open notifications" }),
    ).toHaveAttribute("href", "/notifications");
});

it.each([
    ["Maintenance reminder", "Maintenance destination"],
    ["Stock review: Brake Pad Set", "Inventory destination"],
    ["License expiry reminder", "Personnel destination"],
    ["Stock adjustment", "Inventory destination"],
])("opens the live module from %s", async (title, destination) => {
    mount("destination-live");
    await userEvent.click(await screen.findByRole("link", { name: title }));
    expect(
        screen.getByRole("heading", { name: destination }),
    ).toBeInTheDocument();
});

it("preserves explicit record links when a notification includes a record ID", () => {
    render(
        <MemoryRouter>
            <ul>
                <NotificationItemRow
                    notification={{
                        id: "recipient",
                        title: "Stock adjustment",
                        message: "Review movement",
                        category: "inventory",
                        to: "/inventory/history",
                        record_id: "tx-1",
                        created_at: "2026-10-01T00:00:00Z",
                        read_at: null,
                    }}
                    now={new Date()}
                    disabled={false}
                    on_mark_read={vi.fn()}
                />
            </ul>
        </MemoryRouter>,
    );
    expect(
        screen.getByRole("link", { name: "Stock adjustment" }),
    ).toHaveAttribute("href", "/inventory/history#record=tx-1");
});

it("does not link to modules the current account cannot access", async () => {
    mock_inbox([api_rows[0], api_rows[2]]);
    mount("personnel-only-live", ["Personnel", "Notifications"]);
    expect(
        await screen.findByRole("link", { name: "License expiry reminder" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Stock review: Brake Pad Set" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Stock review: Brake Pad Set" }),
    ).toBeInTheDocument();
});

it("reports a failed inbox request and recovers on retry", async () => {
    vi.mocked(notificationsApi.list).mockRejectedValueOnce(
        new Error("Inbox unavailable"),
    );
    mount("failed-inbox");
    expect(await screen.findByText("Inbox unavailable")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
        await screen.findByRole("link", { name: "License expiry reminder" }),
    ).toBeInTheDocument();
});

it.each(["/aircraft", "/maintenance", "/logbook/new"])(
    "denies direct access to %s without the required feature",
    (path) => {
        render(
            <MemoryRouter initialEntries={[path]}>
                <AuthContext
                    value={{
                        user: {
                            account_UUID: "limited",
                            emp_UUID: "person",
                            username: "limited",
                            features: ["Inventory"],
                            position: {
                                position_UUID: "position",
                                position_name: "Inventory Officer",
                            },
                        },
                        loading: false,
                        error: "",
                        retry: vi.fn(),
                        login: vi.fn(),
                        logout: vi.fn(),
                    }}
                >
                    <AppRoutes />
                </AuthContext>
            </MemoryRouter>,
        );
        expect(
            screen.getByRole("heading", { name: "Access restricted" }),
        ).toBeInTheDocument();
    },
);

it("links the inbox directly to centralized settings", async () => {
    mount("preferences-shortcut", ["Notifications"]);
    const link = screen.getByRole("link", { name: "Notification preferences" });
    expect(link).toHaveAttribute("href", "/settings?tab=notifications");
    await userEvent.setup().click(link);
    expect(
        await screen.findByRole("heading", { name: "Notification delivery" }),
    ).toBeInTheDocument();
});
