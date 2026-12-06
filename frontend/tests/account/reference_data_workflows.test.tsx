import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import SettingsPage from "../../src/features/account/pages/settings_page";
import { api } from "../../src/shared/api/client";
import {
    reference_catalogs,
    load_reference_data,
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

function mount(features: string[]) {
    return render(
        <MemoryRouter initialEntries={["/settings?tab=reference-data"]}>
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
                <SettingsPage />
            </AuthContext.Provider>
        </MemoryRouter>,
    );
}

it("hides reference data and blocks direct tab access without the administrative feature", () => {
    mount(["Inventory", "Notifications"]);
    expect(
        screen.queryByRole("link", { name: "Reference data" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Account information" }),
    ).toBeInTheDocument();
    expect(mock_api).not.toHaveBeenCalled();
});

it("loads the actual reference lists, filters and switches categories", async () => {
    mock_api.mockResolvedValue(base_data());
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
        if (path === "/lookups") return structuredClone(data);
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
        mock_api.mock.calls.filter(([path]) => path === "/lookups"),
    ).toHaveLength(2);
});

it("keeps the dialog open and reports a rejected create request", async () => {
    mock_api.mockImplementation(async (path) => {
        if (path === "/lookups") return base_data();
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
    expect(reference_catalogs).toHaveLength(21);
    expect(new Set(reference_catalogs.map((catalog) => catalog.key)).size).toBe(
        21,
    );
    expect(
        reference_catalogs.filter((catalog) => catalog.endpoint),
    ).toHaveLength(12);
});

it.each(reference_catalogs)(
    "normalizes $label using the actual endpoint shape",
    async (catalog) => {
        const raw = {
            [catalog.id]: "id-1",
            [catalog.name]: "Example",
            ...(catalog.detail ? { [catalog.detail]: "Details" } : {}),
        };
        mock_api.mockResolvedValue(
            catalog.read_path === "/lookups" ? { [catalog.key]: [raw] } : [raw],
        );
        expect(await load_reference_data(catalog)).toEqual([
            {
                id: "id-1",
                name: "Example",
                detail: catalog.detail ? "Details" : "",
            },
        ]);
        expect(mock_api).toHaveBeenCalledWith(catalog.read_path, {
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
                [catalog.detail!]: "Details",
            }),
        });
    },
);

it("loads dedicated qualification endpoints and does not offer unsupported creation", async () => {
    mock_api.mockImplementation(async (path) => {
        if (path === "/lookups") return base_data();
        if (path === "/personnel/lookup/license-types")
            return [{ id: "license-1", name: "Commercial Pilot" }];
        throw new Error("Unexpected request");
    });
    mount(["User Accounts", "Personnel"]);
    const user = userEvent.setup();
    await screen.findByText("Charter");
    await user.click(screen.getByRole("combobox", { name: "Module" }));
    await user.click(screen.getByRole("option", { name: "Qualifications" }));
    expect(await screen.findByText("Commercial Pilot")).toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: /Add license type/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/View only/)).toBeInTheDocument();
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
        if (path === "/lookups") return base_data();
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
