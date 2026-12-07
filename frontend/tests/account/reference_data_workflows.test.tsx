import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import AdministrationWorkspace from "../../src/features/administration/pages/administration_workspace";
import ReferenceDataPage from "../../src/features/administration/pages/reference_data_page";
import SettingsPage from "../../src/features/account/pages/settings_page";
import { api } from "../../src/shared/api/client";
import {
    reference_catalogs,
    load_reference_data,
    manages_reference_status,
    reference_list_path,
    set_reference_enabled,
    add_reference_value,
} from "../../src/features/account/services/reference_data_service";

vi.mock("../../src/shared/api/client", () => ({ api: vi.fn() }));
const mock_api = vi.mocked(api);
const base_data = () => ({
    flight_types: [
        {
            flight_type_UUID: "one",
            type_name: "Charter",
            description: "Private charter",
        },
    ],
    delay_categories: [
        {
            delay_category_UUID: "two",
            category_name: "Weather",
            description: "Weather delay",
        },
    ],
    suppliers: [
        {
            organization_UUID: "three",
            organization_name: "Parts company",
            organization_location: "Cebu",
        },
    ],
    manufacturers: [],
});

// Settings uses dedicated lists that include disabled rows. Operational lookup mocks
// still use the original response shape for the protected view-only catalogs.
function status_fixture(path: string, data = base_data()) {
    if (path === "/admin/reference-status/flight_types")
        return data.flight_types.map((row) => ({
            id: row.flight_type_UUID,
            name: row.type_name,
            detail: row.description,
            enabled: true,
        }));
    if (path === "/admin/reference-status/delay_categories")
        return data.delay_categories.map((row) => ({
            id: row.delay_category_UUID,
            name: row.category_name,
            detail: row.description,
            enabled: true,
        }));
    if (path === "/admin/reference-status/suppliers")
        return data.suppliers.map((row) => ({
            id: row.organization_UUID,
            name: row.organization_name,
            detail: row.organization_location,
            enabled: true,
        }));
    if (path === "/admin/reference-status/personnel_categories") return [];
    if (path === "/lookups") return data;
    throw new Error("Unexpected reference list request");
}

beforeEach(() => {
    mock_api.mockReset();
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
afterEach(cleanup);

function mount(features: string[], entry = "/administration/reference-data") {
    return render(
        <MemoryRouter initialEntries={[entry]}>
            <AuthContext.Provider
                value={{
                    user: {
                        account_UUID: "reference-account",
                        emp_UUID: "employee",
                        username: "staff",
                        position: {
                            position_UUID: "position",
                            position_name: "Staff",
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
                <Routes>
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route element={<AdministrationWorkspace />}>
                        <Route
                            path="/administration/reference-data"
                            element={<ReferenceDataPage />}
                        />
                    </Route>
                    <Route path="/403" element={<h1>Access denied</h1>} />
                </Routes>
            </AuthContext.Provider>
        </MemoryRouter>,
    );
}

it("hides reference data from ordinary personal settings", () => {
    mount(["Inventory", "Notifications"], "/settings");
    expect(
        screen.queryByRole("link", { name: "Reference data" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Account information" }),
    ).toBeInTheDocument();
    expect(mock_api).not.toHaveBeenCalled();
});

it("redirects unauthorized reference data deep links to the forbidden route", async () => {
    mount(["Inventory", "Notifications"]);
    expect(
        await screen.findByRole("heading", { name: "Access denied" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("heading", { name: "Account information" }),
    ).not.toBeInTheDocument();
    expect(mock_api).not.toHaveBeenCalled();
});

it("loads the actual reference lists, filters and switches categories", async () => {
    mock_api.mockImplementation(async (path) => status_fixture(path));
    mount(["User Accounts"]);
    const user = userEvent.setup();
    expect(await screen.findByText("Charter")).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Reference data" }),
    ).toHaveAttribute("aria-current", "page");
    await user.type(
        screen.getByRole("textbox", { name: "Search flight types" }),
        "missing",
    );
    expect(screen.getByText("No matching values")).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Inventory" }));
    expect(await screen.findByText("Parts company")).toBeInTheDocument();
    expect(screen.getByText("Cebu")).toBeInTheDocument();
});

it("posts the supported create payload and refreshes the database list", async () => {
    const data = base_data();
    mock_api.mockImplementation(async (path, init) => {
        if (path === "/admin/reference-status/flight_types")
            return status_fixture(path, structuredClone(data));
        if (path === "/admin/flight-types" && init?.method === "POST") {
            data.flight_types.push({
                flight_type_UUID: "new",
                type_name: "Training",
                description: "Practice flight",
            });
            return {};
        }
        throw new Error("Unexpected request");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("button", { name: "Add flight type" }));
    const dialog = within(
        screen.getByRole("dialog", { name: "Add flight type" }),
    );
    await user.type(
        dialog.getByRole("textbox", { name: "Type name" }),
        "Training",
    );
    await user.type(
        dialog.getByRole("textbox", { name: "Description" }),
        "Practice flight",
    );
    await user.click(dialog.getByRole("button", { name: "Add flight type" }));
    expect(await screen.findByText("Training")).toBeInTheDocument();
    expect(mock_api).toHaveBeenCalledWith("/admin/flight-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            type_name: "Training",
            description: "Practice flight",
        }),
    });
    expect(
        mock_api.mock.calls.filter(
            ([path]) => path === "/admin/reference-status/flight_types",
        ),
    ).toHaveLength(2);
});

it("keeps the dialog open and reports a rejected create request", async () => {
    mock_api.mockImplementation(async (path) => {
        if (
            path === "/admin/reference-status/flight_types" ||
            path === "/admin/reference-status/suppliers"
        )
            return status_fixture(path);
        throw new Error("A flight type with this name already exists");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("button", { name: "Add flight type" }));
    const dialog = within(
        screen.getByRole("dialog", { name: "Add flight type" }),
    );
    await user.type(
        dialog.getByRole("textbox", { name: "Type name" }),
        "Charter",
    );
    await user.click(dialog.getByRole("button", { name: "Add flight type" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
        "already exists",
    );
    expect(dialog.getByRole("textbox", { name: "Type name" })).toHaveValue(
        "Charter",
    );
});

it("registers existing and managed reference catalogs", () => {
    expect(reference_catalogs).toHaveLength(22);
    expect(new Set(reference_catalogs.map((catalog) => catalog.key)).size).toBe(
        22,
    );
    expect(
        reference_catalogs.filter((catalog) => catalog.endpoint),
    ).toHaveLength(18);
});

it.each(reference_catalogs)(
    "normalizes $label using the actual endpoint shape",
    async (catalog) => {
        const raw = {
            [catalog.id]: "id-1",
            [catalog.name]: "Example",
            ...(catalog.detail ? { [catalog.detail]: "Details" } : {}),
            ...(catalog.key === "bases" ? { base_status: "Active" } : {}),
        };
        const managed = manages_reference_status(catalog);
        const modern = managed && catalog.key !== "bases";
        mock_api.mockResolvedValue(
            modern
                ? [
                      {
                          id: "id-1",
                          name: "Example",
                          detail: catalog.detail ? "Details" : "",
                          enabled: true,
                      },
                  ]
                : catalog.read_path === "/lookups"
                  ? { [catalog.key]: [raw] }
                  : [raw],
        );
        expect(await load_reference_data(catalog)).toEqual([
            {
                id: "id-1",
                name: "Example",
                detail: catalog.detail ? "Details" : "",
                ...(managed ? { enabled: true } : {}),
            },
        ]);
        expect(mock_api).toHaveBeenCalledWith(reference_list_path(catalog), {
            signal: undefined,
        });
    },
);

it.each(reference_catalogs.filter((catalog) => catalog.endpoint))(
    "posts the exact create fields for $label",
    async (catalog) => {
        mock_api.mockResolvedValue({});
        await add_reference_value(catalog, " Name ", " Details ");
        expect(mock_api).toHaveBeenCalledWith(`/admin/${catalog.endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                [catalog.name]: "Name",
                ...(catalog.detail ? { [catalog.detail]: "Details" } : {}),
            }),
        });
    },
);

it("loads dedicated qualification endpoints and enables supported creation", async () => {
    mock_api.mockImplementation(async (path) => {
        if (
            path === "/admin/reference-status/flight_types" ||
            path === "/admin/reference-status/suppliers"
        )
            return status_fixture(path);
        if (path === "/admin/reference-status/license_types")
            return [
                { id: "license-1", name: "Commercial Pilot", enabled: true },
            ];
        throw new Error("Unexpected request");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Qualifications" }));
    expect(await screen.findByText("Commercial Pilot")).toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: /Add license type/i }),
    ).toBeInTheDocument();
});

it("displays database descriptions for renewal statuses without enabling management", async () => {
    mock_api.mockImplementation(async (path) => {
        if (path === "/admin/reference-status/flight_types")
            return status_fixture(path);
        if (path === "/admin/reference-status/license_types") return [];
        if (path === "/admin/reference-lists/renewal-statuses")
            return [
                {
                    id: "renewal-1",
                    name: "Current",
                    description:
                        "License is valid and not yet due for renewal.",
                },
            ];
        throw new Error("Unexpected request");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Qualifications" }));
    await user.click(screen.getByRole("combobox", { name: "Reference type" }));
    await user.click(screen.getByRole("option", { name: "Renewal statuses" }));
    expect(
        await screen.findByText(
            "License is valid and not yet due for renewal.",
        ),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("columnheader", { name: "Description" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: /Add renewal status/i }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: /^(Enable|Disable)$/ }),
    ).not.toBeInTheDocument();
});

it("rejects a create attempt for a view-only catalog without a request", async () => {
    const catalog = reference_catalogs.find(
        (item) => item.key === "aircraft_statuses",
    )!;
    await expect(add_reference_value(catalog, "Example", "")).rejects.toThrow(
        "view only",
    );
    expect(mock_api).not.toHaveBeenCalled();
});

it("isolates restricted catalog failures from other module lists", async () => {
    mock_api.mockImplementation(async (path) => {
        if (
            path === "/admin/reference-status/flight_types" ||
            path === "/admin/reference-status/suppliers"
        )
            return status_fixture(path);
        throw new Error("You do not have permission to do this");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Qualifications" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
        "You do not have permission",
    );
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Inventory" }));
    expect(await screen.findByText("Parts company")).toBeInTheDocument();
});

it("disables and re-enables a base without removing it from Settings", async () => {
    let enabled = true;
    mock_api.mockImplementation(async (path, init) => {
        if (
            path === "/admin/reference-status/flight_types" ||
            path === "/admin/reference-status/personnel_categories"
        )
            return status_fixture(path);
        if (path === "/admin/reference-lists/bases")
            return [
                {
                    base_UUID: "base-1",
                    base_name: "Iloilo Base",
                    base_location: "Iloilo",
                    base_status: enabled ? "Active" : "Inactive",
                },
            ];
        if (
            path === "/admin/reference-lists/bases/base-1/status" &&
            init?.method === "PATCH"
        ) {
            enabled = JSON.parse(String(init.body)).enabled;
            return {};
        }
        throw new Error("Unexpected request");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Personnel" }));
    await user.click(screen.getByRole("combobox", { name: "Reference type" }));
    await user.click(screen.getByRole("option", { name: "Bases" }));
    await user.click(
        await screen.findByRole("button", { name: "Disable Iloilo Base" }),
    );
    await user.click(
        within(screen.getByRole("dialog", { name: "Disable base" })).getByRole(
            "button",
            { name: "Disable" },
        ),
    );
    expect(
        await screen.findByRole("button", { name: "Enable Iloilo Base" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Disabled", { exact: true })).toBeInTheDocument();
    await user.click(
        screen.getByRole("button", { name: "Enable Iloilo Base" }),
    );
    await user.click(
        within(screen.getByRole("dialog", { name: "Enable base" })).getByRole(
            "button",
            { name: "Enable" },
        ),
    );
    expect(
        await screen.findByRole("button", { name: "Disable Iloilo Base" }),
    ).toBeInTheDocument();
});

it.each(reference_catalogs.filter(manages_reference_status))(
    "sends status changes to the admin endpoint for $label",
    async (catalog) => {
        mock_api.mockResolvedValue({});
        await set_reference_enabled(catalog, "id-1", false);
        const path =
            catalog.key === "bases"
                ? "/admin/reference-lists/bases/id-1/status"
                : `/admin/reference-status/${catalog.key}/id-1`;
        expect(mock_api).toHaveBeenCalledWith(path, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled: false }),
        });
    },
);

it("rejects status changes on protected view-only catalogs without a request", async () => {
    const catalog = reference_catalogs.find(
        (item) => item.key === "positions",
    )!;
    await expect(set_reference_enabled(catalog, "id-1", false)).rejects.toThrow(
        "view only",
    );
    expect(mock_api).not.toHaveBeenCalled();
});

it("disables and restores a regular catalog value and retains it in Settings", async () => {
    let enabled = true;
    mock_api.mockImplementation(async (path, init) => {
        if (path === "/admin/reference-status/flight_types")
            return [
                {
                    id: "one",
                    name: "Charter",
                    detail: "Private charter",
                    enabled,
                },
            ];
        if (
            path === "/admin/reference-status/flight_types/one" &&
            init?.method === "PATCH"
        ) {
            enabled = JSON.parse(String(init.body)).enabled;
            return {};
        }
        throw new Error("Unexpected request");
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    await user.click(
        await screen.findByRole("button", { name: "Disable Charter" }),
    );
    await user.click(
        within(
            screen.getByRole("dialog", { name: "Disable flight type" }),
        ).getByRole("button", { name: "Disable" }),
    );
    expect(
        await screen.findByRole("button", { name: "Enable Charter" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Disabled", { exact: true })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enable Charter" }));
    await user.click(
        within(
            screen.getByRole("dialog", { name: "Enable flight type" }),
        ).getByRole("button", { name: "Enable" }),
    );
    expect(
        await screen.findByRole("button", { name: "Disable Charter" }),
    ).toBeInTheDocument();
});

it("protects built-in workflow values and displays failed status updates", async () => {
    mock_api.mockImplementation(async (path) => {
        if (path === "/admin/reference-status/flight_types")
            return [
                {
                    id: "protected",
                    name: "Required",
                    detail: "Built-in",
                    enabled: true,
                    can_disable: false,
                },
                { id: "last", name: "Charter", detail: "", enabled: true },
            ];
        throw new Error(
            "At least one value in this catalog must remain enabled",
        );
    });
    mount(["User Accounts"]);
    const user = userEvent.setup();
    expect(
        await screen.findByRole("button", { name: "Disable Required" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Disable Charter" }));
    const dialog = within(
        screen.getByRole("dialog", { name: "Disable flight type" }),
    );
    await user.click(dialog.getByRole("button", { name: "Disable" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
        "must remain enabled",
    );
});

it("redirects the legacy Settings reference data link for authorized users", async () => {
    mock_api.mockImplementation(async (path) => status_fixture(path));
    mount(["User Accounts"], "/settings?tab=reference-data");
    expect(await screen.findByText("Charter")).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: "Reference data" }),
    ).toHaveAttribute("href", "/administration/reference-data");
});

it("blocks reference data for audit-only users", async () => {
    mount(["Audit Trail"]);
    expect(
        await screen.findByRole("heading", { name: "Access denied" }),
    ).toBeInTheDocument();
    expect(mock_api).not.toHaveBeenCalled();
});

it("blocks unauthorized legacy Settings links without requesting reference data", async () => {
    mount(["Inventory"], "/settings?tab=reference-data");
    expect(
        await screen.findByRole("heading", { name: "Access denied" }),
    ).toBeInTheDocument();
    expect(mock_api).not.toHaveBeenCalled();
});

it("keeps personal settings separate for administrators", () => {
    mount(["User Accounts", "Audit Trail"], "/settings");
    expect(
        screen.queryByRole("link", { name: "Reference data" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Account information" }),
    ).toBeInTheDocument();
    expect(mock_api).not.toHaveBeenCalled();
});
