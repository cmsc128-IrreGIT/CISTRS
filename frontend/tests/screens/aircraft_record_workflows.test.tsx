import { choose_option } from "../fixtures/select_option";
import {
    cleanup,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import AircraftDetailsPage from "../../src/features/aircraft/pages/aircraft_details_page";
import AircraftPage from "../../src/features/aircraft/pages/aircraft_page";
import AircraftStatusPage from "../../src/features/aircraft/pages/aircraft_status_page";
import type { AircraftResponse } from "../../src/features/aircraft/types/aircraft_types";
import type { AircraftStatusHistoryRecord } from "../../src/features/aircraft/services/aircraft_status_history_service";
import type { AircraftDocument } from "../../src/features/aircraft/services/aircraft_document_service";
import { API_BASE_URL } from "../../src/shared/api/client";

beforeEach(() => {
    Object.defineProperties(HTMLDialogElement.prototype, {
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
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("updates the selected aircraft through the API and keeps its status history and document metadata available", async () => {
    const active = {
        aircraft_status_UUID: "active",
        status_name: "Operational",
        description: "",
    };
    const maintenance = {
        aircraft_status_UUID: "maintenance",
        status_name: "Maintenance",
        description: "",
    };
    const type = { aircraft_type_UUID: "cessna", type_name: "Cessna 172" };
    const first = "aircraft-demo-a";
    const second = "aircraft-demo-b";
    const records: AircraftResponse[] = [
        {
            aircraft_UUID: first,
            registration: "RP-C8333",
            aircraft_type: type,
            status: active,
            current_hours: 100,
            hours_updated_at: null,
            photo_url: null,
        },
        {
            aircraft_UUID: second,
            registration: "RP-C1738",
            aircraft_type: type,
            status: active,
            current_hours: 200,
            hours_updated_at: null,
            photo_url: null,
        },
    ];
    const history: AircraftStatusHistoryRecord[] = [];
    const document: AircraftDocument = {
        document_UUID: "document-1",
        aircraft_UUID: first,
        name: "Registration certificate",
        document_type: "Certificate of Registration",
        reference: "REG-001",
        date_issued: "2026-11-12T00:00:00Z",
        original_name: "registration.pdf",
        mime_type: "application/pdf",
        size_bytes: 1200,
        uploaded_by: "employee-1",
        created_at: "2026-11-12T00:00:00Z",
        updated_at: "2026-11-12T00:00:00Z",
    };
    const updates = vi.fn();
    const fetcher = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            const path = url.slice(API_BASE_URL.length);
            const method = init?.method ?? "GET";
            if (method === "GET" && path === "/lookups/aircraft")
                return Response.json(records);
            if (method === "GET" && path === "/lookups")
                return Response.json({
                    aircraft_statuses: [active, maintenance],
                    aircraft_types: [type],
                });
            if (method === "PATCH" && path === `/aircraft/${first}/status`) {
                const values = JSON.parse(String(init?.body));
                updates(first, values);
                if (
                    values.aircraft_status_UUID !==
                        maintenance.aircraft_status_UUID ||
                    values.current_hours !== 105.5
                )
                    return Response.json(
                        { message: "Unexpected status payload" },
                        { status: 400 },
                    );
                history.push({
                    history_UUID: "history-1",
                    aircraft_UUID: first,
                    previous_status_UUID: active.aircraft_status_UUID,
                    previous_status_name: active.status_name,
                    new_status_UUID: maintenance.aircraft_status_UUID,
                    new_status_name: maintenance.status_name,
                    actor_emp_UUID: "employee-1",
                    actor_account_UUID: "account-1",
                    actor_username: "test",
                    actor_name: "Test Staff",
                    changed_at: "2026-11-12T01:30:00Z",
                });
                records[0] = {
                    ...records[0],
                    status: maintenance,
                    current_hours: values.current_hours,
                };
                return Response.json(records[0]);
            }
            if (
                method === "GET" &&
                path === `/aircraft/${first}/status-history`
            )
                return Response.json(history);
            if (
                method === "GET" &&
                path === `/aircraft/${second}/status-history`
            )
                return Response.json([]);
            if (method === "GET" && path === `/aircraft/${first}/compliance`)
                return Response.json([]);
            if (method === "GET" && path === `/aircraft/${first}/documents`)
                return Response.json([document]);
            return Response.json(
                { message: `Unexpected request: ${method} ${path}` },
                { status: 404 },
            );
        },
    );
    vi.stubGlobal("fetch", fetcher);
    const user = userEvent.setup();
    render(
        <AuthContext.Provider
            value={{
                user: {
                    account_UUID: "account-1",
                    emp_UUID: "employee-1",
                    username: "test",
                    position: {
                        position_UUID: "position-1",
                        position_name: "Administrator",
                    },
                    features: ["Aircraft"],
                },
                loading: false,
                error: "",
                retry: vi.fn(),
                login: vi.fn(),
                logout: vi.fn(),
            }}
        >
            <MemoryRouter initialEntries={["/aircraft"]}>
                <Routes>
                    <Route path="/aircraft" element={<AircraftPage />} />
                    <Route
                        path="/aircraft/:aircraft_id"
                        element={<AircraftDetailsPage />}
                    />
                    <Route
                        path="/aircraft/:aircraft_id/status"
                        element={<AircraftStatusPage />}
                    />
                </Routes>
            </MemoryRouter>
        </AuthContext.Provider>,
    );
    await user.click(
        await screen.findByRole("link", { name: "View RP-C8333" }),
    );
    await user.click(screen.getByRole("link", { name: "Update status" }));
    const dialog = within(
        await screen.findByRole("dialog", { name: "Update aircraft status" }),
    );
    await choose_option(
        user,
        dialog.getByRole("combobox", { name: /Status/ }),
        "maintenance",
    );
    const hours = dialog.getByRole("spinbutton", {
        name: /Current aircraft hours/,
    });
    await user.clear(hours);
    await user.type(hours, "105.5");
    await user.click(dialog.getByRole("button", { name: "Save status" }));
    await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(updates).toHaveBeenCalledExactlyOnceWith(first, {
        aircraft_status_UUID: "maintenance",
        current_hours: 105.5,
    });
    expect(screen.getByText("105.5 hrs")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Status History" }));
    const table = within(
        await screen.findByRole("table", { name: "Aircraft status history" }),
    );
    expect(
        table.getByRole("cell", { name: /12 Nov 2026/ }),
    ).toBeInTheDocument();
    expect(
        table.getByRole("cell", { name: "Operational" }),
    ).toBeInTheDocument();
    expect(
        table.getByRole("cell", { name: "Maintenance" }),
    ).toBeInTheDocument();
    expect(table.getByRole("cell", { name: "Test Staff" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Compliance" }));
    const compliance = within(
        await screen.findByRole("table", { name: "Aircraft compliance" }),
    );
    expect(
        compliance.getByText("Certificate of Registration"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Documents" }));
    await user.click(
        await screen.findByRole("button", {
            name: "View Registration certificate",
        }),
    );
    const details = within(
        screen.getByRole("dialog", { name: "Aircraft document details" }),
    );
    expect(details.getByText("RP-C8333")).toBeInTheDocument();
    expect(details.getByText("REG-001")).toBeInTheDocument();
    expect(details.getByText("registration.pdf")).toBeInTheDocument();
    await user.click(details.getByRole("button", { name: "Close form" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(
        within(
            screen.getByRole("navigation", { name: "Breadcrumb" }),
        ).getByRole("link", { name: "Aircraft" }),
    );
    await user.click(
        await screen.findByRole("link", { name: "View RP-C1738" }),
    );
    await user.click(screen.getByRole("link", { name: "Status History" }));
    expect(
        await screen.findByText("No status changes recorded"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Test Staff")).not.toBeInTheDocument();
    expect(
        fetcher.mock.calls.some(([url]) =>
            String(url).endsWith(`/aircraft/${second}/status-history`),
        ),
    ).toBe(true);
}, 15_000);
