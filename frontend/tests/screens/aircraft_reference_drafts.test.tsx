import { choose_option } from "../fixtures/select_option";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import AircraftCreateDialog from "../../src/features/aircraft/components/aircraft_create_dialog";
import { aircraft_service } from "../../src/features/aircraft/services/aircraft_service";
import ReferenceDataDialog from "../../src/features/user_management/components/reference_data_dialog";
import AircraftPage from "../../src/features/aircraft/pages/aircraft_page";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import ReferenceDataPage from "../../src/features/administration/pages/reference_data_page";
import * as client from "../../src/shared/api/client";

vi.mock("../../src/shared/components/ui/form_dialog", () => ({
    default: ({
        children,
        on_close,
    }: {
        children: ReactNode;
        on_close: () => void;
    }) => (
        <>
            <button type="button" aria-label="Close form" onClick={on_close}>
                X
            </button>
            {children}
        </>
    ),
}));

vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    useAircraftData: () => ({
        aircraft: [],
        statuses: [],
        types: [],
        loading: false,
    }),
}));
vi.mock("../../src/features/user_management/hooks/use_user_management", () => ({
    default: () => ({ accounts: [] }),
}));

afterEach(() => vi.restoreAllMocks());

function CurrentUrl() {
    const { pathname, search } = useLocation();
    return <output aria-label="Current URL">{pathname + search}</output>;
}

it.each([
    [
        "/aircraft",
        "Add aircraft",
        "add-aircraft",
        /Registration/,
        /Registration/,
        "Close form",
        AircraftPage,
    ],
] as const)(
    "reopens the form after refreshing %s and discards it on explicit close",
    async (path, label, form, field, input, close, Page) => {
        const open = (url: string) =>
            render(
                <AuthContext.Provider
                    value={{
                        user: {
                            account_UUID: "owner",
                            emp_UUID: "employee",
                            username: "owner",
                            position: {
                                position_UUID: "position",
                                position_name: "Admin",
                            },
                            features: ["User Accounts"],
                        },
                        loading: false,
                        error: "",
                        retry: vi.fn(),
                        login: vi.fn(),
                        logout: vi.fn(),
                    }}
                >
                    <MemoryRouter initialEntries={[url]}>
                        <Page />
                        <CurrentUrl />
                    </MemoryRouter>
                </AuthContext.Provider>,
            );
        const user = userEvent.setup();
        const first = open(path + "?keep=1");
        await user.click(screen.getByRole("button", { name: label }));
        expect(screen.getByLabelText(field)).toBeInTheDocument();
        const url = screen.getByLabelText("Current URL").textContent ?? "";
        expect(url).toBe(path + "?keep=1&form=" + form);
        first.unmount();

        open(url);
        expect(screen.getByLabelText(field)).toBeInTheDocument();
        await user.type(screen.getByLabelText(input), "Unfinished draft");
        await user.click(screen.getByRole("button", { name: close }));
        expect(screen.queryByLabelText(field)).toBeNull();
        expect(screen.getByLabelText("Current URL")).toHaveTextContent(
            path + "?keep=1",
        );
        await user.click(screen.getByRole("button", { name: label }));
        expect(screen.getByLabelText(input)).toHaveValue("");
    },
);

it("recovers a reference data draft on refresh and discards it on cancel or successful save", async () => {
    const api = vi.spyOn(client, "api").mockResolvedValue([]);
    const user = userEvent.setup();
    const base = "/administration/reference-data?keep=1";
    const open = (url: string) =>
        render(
            <AuthContext.Provider
                value={{
                    user: {
                        account_UUID: "reference-draft-owner",
                        emp_UUID: "employee",
                        username: "owner",
                        position: {
                            position_UUID: "position",
                            position_name: "Admin",
                        },
                        features: ["User Accounts"],
                    },
                    loading: false,
                    error: "",
                    retry: vi.fn(),
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <MemoryRouter initialEntries={[url]}>
                    <ReferenceDataPage />
                    <CurrentUrl />
                </MemoryRouter>
            </AuthContext.Provider>,
        );
    async function open_form() {
        const button = await screen.findByRole("button", {
            name: "Add flight type",
        });
        await waitFor(() => expect(button).toBeEnabled());
        await user.click(button);
    }
    const current_url = () =>
        screen.getByLabelText("Current URL").textContent ?? "";
    const first = open(base);
    await open_form();
    await user.type(screen.getByLabelText(/Type name/), "Unfinished draft");
    await user.type(screen.getByLabelText("Description"), "Draft description");
    const url = current_url();
    expect(url).toBe(base + "&catalog=flight_types&form=add-reference-data");
    first.unmount();

    const refreshed = open(url);
    expect(await screen.findByLabelText(/Type name/)).toHaveValue(
        "Unfinished draft",
    );
    expect(screen.getByLabelText("Description")).toHaveValue(
        "Draft description",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText(/Type name/)).not.toBeInTheDocument();
    expect(current_url()).toBe(base + "&catalog=flight_types");
    await open_form();
    expect(screen.getByLabelText(/Type name/)).toHaveValue("");
    await user.type(screen.getByLabelText(/Type name/), "New charter");
    api.mockRejectedValueOnce(new Error("Request failed"));
    const submit = screen
        .getAllByRole("button", { name: "Add flight type" })
        .find((button) => button.getAttribute("type") === "submit")!;
    await user.click(submit);
    expect(await screen.findByRole("alert")).toHaveTextContent(
        "Request failed",
    );
    const failed_url = current_url();
    refreshed.unmount();

    const retried = open(failed_url);
    expect(await screen.findByLabelText(/Type name/)).toHaveValue(
        "New charter",
    );
    const retry_submit = screen
        .getAllByRole("button", { name: "Add flight type" })
        .find((button) => button.getAttribute("type") === "submit")!;
    await user.click(retry_submit);
    await waitFor(() =>
        expect(screen.queryByLabelText(/Type name/)).not.toBeInTheDocument(),
    );
    expect(api).toHaveBeenCalledWith(
        "/admin/flight-types",
        expect.objectContaining({
            method: "POST",
            body: JSON.stringify({ type_name: "New charter", description: "" }),
        }),
    );
    retried.unmount();
    open(base);
    await open_form();
    expect(screen.getByLabelText(/Type name/)).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
});

it("restores add-aircraft fields after closing and clears the draft after saving", async () => {
    const create = vi.spyOn(aircraft_service, "create").mockResolvedValue({
        id: "aircraft-1",
        aircraft_UUID: "aircraft-1",
        registration: "RP-C001",
        model: "Cessna 172",
        current_aircraft_hours: "12.5",
        status: "Active",
        aircraft_status_UUID: "active",
        status_description: "",
        hours_updated_at: null,
    });
    const close = vi.fn();
    const open = () =>
        render(
            <MemoryRouter>
                <AircraftCreateDialog
                    types={[
                        {
                            aircraft_type_UUID: "cessna",
                            type_name: "Cessna 172",
                        },
                    ]}
                    statuses={[
                        {
                            aircraft_status_UUID: "active",
                            status_name: "Active",
                            description: "",
                        },
                    ]}
                    on_close={close}
                />
            </MemoryRouter>,
        );
    const user = userEvent.setup();
    const first = open();
    await user.type(screen.getByLabelText(/Registration/), "rp-c001");
    await choose_option(user, screen.getByLabelText(/Aircraft type/), "cessna");
    await choose_option(user, screen.getByLabelText(/^Status/), "active");
    await user.type(screen.getByLabelText("Current aircraft hours"), "12.5");
    first.unmount();

    const reopened = open();
    expect(screen.getByLabelText(/Registration/)).toHaveValue("rp-c001");
    expect(screen.getByLabelText("Current aircraft hours")).toHaveValue(12.5);
    await user.click(screen.getByRole("button", { name: "Save aircraft" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(create).toHaveBeenCalledWith({
        registration: "RP-C001",
        aircraft_type_UUID: "cessna",
        aircraft_status_UUID: "active",
        current_hours: 12.5,
        photo: null,
    });
    reopened.unmount();
    open();
    expect(screen.getByLabelText(/Registration/)).toHaveValue("");
});

it("restores the reference data type and fields after a failed save", async () => {
    const save = vi
        .spyOn(client, "api")
        .mockRejectedValueOnce(new Error("Request failed"))
        .mockResolvedValueOnce(undefined);
    const close = vi.fn();
    const open = () => render(<ReferenceDataDialog on_close={close} />);
    const user = userEvent.setup();
    const first = open();
    await choose_option(user, screen.getByLabelText("Entry type"), "locations");
    await user.type(screen.getByLabelText(/Inventory location name/), "Hangar");
    await user.type(screen.getByLabelText(/Storage area/), "Shelf");
    await user.click(screen.getByRole("button", { name: "Save entry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
        "Request failed",
    );
    first.unmount();

    const reopened = open();
    expect(screen.getByLabelText("Entry type")).toHaveAttribute(
        "data-value",
        "locations",
    );
    expect(screen.getByLabelText(/Inventory location name/)).toHaveValue(
        "Hangar",
    );
    expect(screen.getByLabelText(/Storage area/)).toHaveValue("Shelf");
    await user.click(screen.getByRole("button", { name: "Save entry" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(save).toHaveBeenLastCalledWith(
        "/admin/locations",
        expect.objectContaining({
            body: JSON.stringify({
                location_name: "Hangar",
                storage_area: "Shelf",
            }),
        }),
    );
    reopened.unmount();
    open();
    expect(screen.getByLabelText("Entry type")).toHaveAttribute(
        "data-value",
        "flight-types",
    );
});
