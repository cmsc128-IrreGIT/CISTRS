import {
    act,
    cleanup,
    fireEvent,
    render,
    waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import AuthProvider from "../../src/features/auth/components/auth_provider";
import AppHeader from "../../src/shared/components/header/app_header";
import ProfilePage from "../../src/features/account/pages/profile_page";
import SettingsPage from "../../src/features/account/pages/settings_page";
import { set_token } from "../../src/shared/api/client";
import { publish_account_photo } from "../../src/features/auth/utils/account_photo";

const initial = "/api/profile/photos/file/first.jpg?token=first";
const replacement = "/api/profile/photos/file/second.jpg?token=second";
const user = {
    account_UUID: "account-1",
    emp_UUID: "employee-1",
    username: "test",
    full_name: "Test Employee",
    position: { position_UUID: "position-1", position_name: "Pilot" },
    features: ["Dashboard"],
    photo_url: initial,
};
afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.unstubAllGlobals();
});
it("uses the signed-in photo in all account views and updates only the matching employee", async () => {
    set_token("test-token");
    const fetcher = vi.fn(async (url: string) => {
        if (url.endsWith("/auth/me")) return Response.json(user);
        throw new Error(`Unexpected API request: ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    const { container } = render(
        <MemoryRouter>
            <AuthProvider>
                <AppHeader />
                <ProfilePage />
                <SettingsPage />
            </AuthProvider>
        </MemoryRouter>,
    );
    const images = () => Array.from(container.querySelectorAll("img"));
    await waitFor(() => expect(images()).toHaveLength(3));
    expect(images().every((img) => img.src.endsWith(initial))).toBe(true);
    act(() => publish_account_photo("other-employee", replacement));
    expect(images().every((img) => img.src.endsWith(initial))).toBe(true);
    act(() => publish_account_photo("employee-1", replacement));
    expect(images().every((img) => img.src.endsWith(replacement))).toBe(true);
    fireEvent.error(images()[0]);
    expect(images()).toHaveLength(2);
    act(() => publish_account_photo("employee-1", null));
    expect(images()).toHaveLength(0);
    expect(fetcher).toHaveBeenCalledTimes(1);
});
