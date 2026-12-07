import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import UserDetailsPage from "../../src/features/user_management/pages/user_details_page";
import UsersPage from "../../src/features/user_management/pages/users_page";
import UserFormPage from "../../src/features/user_management/pages/user_form_page";
import useUserManagement from "../../src/features/user_management/hooks/use_user_management";
import {
    change_account_position,
    list_account_access,
    list_eligible_employees,
    create_account,
    replace_position_features,
    update_account,
} from "../../src/features/user_management/services/user_account_service";
import type { UserAccount } from "../../src/features/user_management/types/user_account";

vi.mock("../../src/features/user_management/hooks/use_user_management", () => ({
    default: vi.fn(),
}));

vi.mock(
    "../../src/features/user_management/services/user_account_service",
    () => ({
        change_account_position: vi.fn(),
        create_account: vi.fn(),
        deactivate_account: vi.fn(),
        list_account_access: vi.fn(),
        list_accounts: vi.fn(),
        list_eligible_employees: vi.fn(),
        replace_position_features: vi.fn(),
        update_account: vi.fn(),
    }),
);

vi.mock("sonner", () => ({
    toast: { success: vi.fn() },
}));

const account: UserAccount = {
    account_UUID: "account-1",
    username: "marissa.santos",
    account_status: "Active",
    last_login_at: null,
    employee: {
        emp_UUID: "employee-1",
        emp_number: "SA-0002",
        f_name: "Marissa",
        l_name: "Santos",
        position: {
            position_UUID: "position-1",
            position_name: "Accountable Manager",
            features: [
                {
                    feature: {
                        feature_UUID: "feature-1",
                        feature_name: "User Accounts",
                    },
                },
            ],
        },
    },
};

const access = {
    positions: [
        {
            position_UUID: "position-1",
            position_name: "Accountable Manager",
            features: [{ feature_UUID: "feature-1" }],
        },
    ],
    features: [
        {
            feature_UUID: "feature-1",
            feature_name: "User Accounts",
            description: "Manage user accounts.",
        },
        {
            feature_UUID: "feature-2",
            feature_name: "Audit Trail",
            description: "Review audit history.",
        },
    ],
};

function render_details() {
    return render(
        <MemoryRouter initialEntries={["/users/account-1"]}>
            <Routes>
                <Route path="/users/:user_id" element={<UserDetailsPage />} />
            </Routes>
        </MemoryRouter>,
    );
}

function render_form() {
    return render(
        <MemoryRouter initialEntries={["/users/account-1/edit"]}>
            <Routes>
                <Route path="/users/:user_id/edit" element={<UserFormPage />} />
                <Route
                    path="/users/:user_id"
                    element={<p>Account details</p>}
                />
            </Routes>
        </MemoryRouter>,
    );
}

describe("user account audit changes", () => {
    beforeEach(() => {
        Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
            configurable: true,
            value: function (this: HTMLDialogElement) {
                this.setAttribute("open", "");
            },
        });
        Object.defineProperty(HTMLDialogElement.prototype, "close", {
            configurable: true,
            value: function (this: HTMLDialogElement) {
                this.removeAttribute("open");
            },
        });
        vi.clearAllMocks();
        vi.mocked(useUserManagement).mockReturnValue({
            accounts: [account],
            previews: new Map(),
            loading: false,
            error: undefined,
            reload: vi.fn(),
            save_preview: vi.fn(),
            owner: "owner-account",
        });
        vi.mocked(list_account_access).mockResolvedValue(access);
        vi.mocked(update_account).mockResolvedValue(account);
        vi.mocked(change_account_position).mockResolvedValue(account);
        vi.mocked(replace_position_features).mockResolvedValue({});
    });

    it("places system account guidance in an accessible tooltip", () => {
        render(
            <MemoryRouter initialEntries={["/users"]}>
                <UsersPage />
            </MemoryRouter>,
        );
        const heading = screen.getByRole("heading", {
            name: "System accounts",
        });
        const help = screen.getByRole("button", {
            name: "About system accounts",
        });
        const description =
            "Manage sign-in accounts and their linked personnel.";
        const tooltip = screen
            .getByText(description)
            .closest('[role="tooltip"]');
        expect(heading.parentElement).toContainElement(help);
        expect(tooltip).not.toBeNull();
        expect(help).toHaveAttribute("aria-describedby", tooltip?.id);
        expect(screen.getAllByText(description)).toHaveLength(1);
        fireEvent.focus(help);
        expect(tooltip).toHaveClass("group-focus-within/help:visible");
        fireEvent.keyDown(help, { key: "Escape" });
        expect(tooltip).not.toHaveClass("group-focus-within/help:visible");
    });

    it("organizes account details and preserves actions for another account", () => {
        render_details();
        expect(
            screen.getByRole("heading", { name: "Account details" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Marissa Santos · SA-0002"),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("list", { name: "Current feature permissions" }),
        ).toHaveTextContent("User Accounts");
        expect(
            screen.getByRole("link", { name: "Change permissions" }),
        ).toHaveAttribute("href", "/users/account-1/edit");
        expect(
            screen.getByRole("button", { name: "Deactivate account" }),
        ).toBeEnabled();
    });

    it("shows the current account as view only without management actions", () => {
        const context = vi.mocked(useUserManagement).getMockImplementation();
        if (!context) throw new Error("Missing account context fixture");
        vi.mocked(useUserManagement).mockReturnValue({
            ...context(),
            owner: account.account_UUID,
        });
        render_details();
        expect(screen.getByText("View only")).toBeInTheDocument();
        expect(
            screen.getByText("Your own access is read-only here."),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Change permissions" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Deactivate account" }),
        ).not.toBeInTheDocument();
    });

    it("creates an account using the styled employee dropdown", async () => {
        vi.mocked(list_eligible_employees).mockResolvedValue([
            {
                id: "eligible-employee",
                name: "New Employee",
                employee_number: "SA-0012",
                position: "Mechanic",
            },
        ]);
        vi.mocked(create_account).mockResolvedValue({});
        render(
            <MemoryRouter initialEntries={["/users/new"]}>
                <Routes>
                    <Route path="/users/new" element={<UserFormPage />} />
                    <Route path="/users" element={<p>Accounts</p>} />
                </Routes>
            </MemoryRouter>,
        );
        const user = userEvent.setup();
        await user.click(
            await screen.findByRole("combobox", { name: /Existing employee/ }),
        );
        await user.click(
            screen.getByRole("option", { name: "New Employee · SA-0012" }),
        );
        expect(screen.getByText("Mechanic")).toBeInTheDocument();
        await user.type(
            screen.getByRole("textbox", { name: /Username/ }),
            "new.employee",
        );
        await user.type(
            screen.getByLabelText(/Temporary password/),
            "temporary123",
        );
        await user.click(
            screen.getByRole("button", { name: "Create account" }),
        );
        await waitFor(() => {
            expect(create_account).toHaveBeenCalledExactlyOnceWith({
                emp_UUID: "eligible-employee",
                username: "new.employee",
                password: "temporary123",
            });
        });
    });

    it("filters system accounts with the styled dropdowns", async () => {
        render(
            <MemoryRouter initialEntries={["/users"]}>
                <UsersPage />
            </MemoryRouter>,
        );
        const user = userEvent.setup();
        await user.click(screen.getByRole("combobox", { name: "Position" }));
        await user.click(
            screen.getByRole("option", { name: "Accountable Manager" }),
        );
        expect(screen.getByText("marissa.santos")).toBeInTheDocument();
        await user.click(
            screen.getByRole("combobox", { name: "Account status" }),
        );
        await user.click(screen.getByRole("option", { name: "Active" }));
        expect(
            screen.getByRole("combobox", { name: "Account status" }),
        ).toHaveAttribute("data-value", "Active");
    });

    it("submits the selected account status from the styled dropdown", async () => {
        render_form();
        const user = userEvent.setup();
        await user.click(
            await screen.findByRole("combobox", { name: /Account status/ }),
        );
        await user.click(screen.getByRole("option", { name: "Locked" }));
        await user.click(screen.getByRole("button", { name: "Save changes" }));
        await waitFor(() => {
            expect(update_account).toHaveBeenCalledExactlyOnceWith(
                "account-1",
                { account_status: "Locked" },
            );
        });
        expect(replace_position_features).not.toHaveBeenCalled();
    });

    it("only updates the account fields that changed", async () => {
        render_form();

        const save_button = await screen.findByRole("button", {
            name: "Save changes",
        });
        expect(save_button).toBeDisabled();

        fireEvent.change(screen.getByRole("textbox", { name: /Username/ }), {
            target: { value: "marissa.new" },
        });
        expect(save_button).toBeEnabled();
        fireEvent.click(save_button);

        await waitFor(() => {
            expect(update_account).toHaveBeenCalledExactlyOnceWith(
                "account-1",
                { username: "marissa.new" },
            );
        });
        expect(change_account_position).not.toHaveBeenCalled();
        expect(replace_position_features).not.toHaveBeenCalled();
    });

    it("explains the position-wide impact of permission changes", async () => {
        vi.mocked(list_account_access).mockResolvedValue({
            ...access,
            positions: [
                ...access.positions,
                {
                    position_UUID: "position-2",
                    position_name: "First Officer",
                    features: [{ feature_UUID: "feature-1" }],
                },
            ],
        });
        render_form();
        const permissions = await screen.findByRole("group", {
            name: "Feature permissions",
        });
        expect(permissions).toHaveAccessibleDescription(
            /everyone assigned to Accountable Manager, not just this account/,
        );
        const user = userEvent.setup();
        await user.click(
            screen.getByRole("combobox", { name: /Employee position/ }),
        );
        await user.click(screen.getByRole("option", { name: "First Officer" }));
        expect(permissions).toHaveAccessibleDescription(
            /everyone assigned to First Officer, not just this account/,
        );
        expect(replace_position_features).not.toHaveBeenCalled();
    });

    it("only replaces permissions when the selected permission set changes", async () => {
        render_form();

        const activity = await screen.findByRole("checkbox", {
            name: "Activity Log",
        });
        expect(activity).not.toBeChecked();
        const permissions = screen.getByRole("group", {
            name: "Feature permissions",
        });
        expect(within(permissions).getByRole("status")).toHaveTextContent(
            "1 of 2 selected",
        );
        fireEvent.click(activity);
        expect(activity).toBeChecked();
        expect(screen.getByText("2 of 2 selected")).toBeInTheDocument();
        fireEvent.click(activity);
        expect(screen.getByText("1 of 2 selected")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Save changes" }),
        ).toBeDisabled();
        fireEvent.click(activity);
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        await waitFor(() => {
            expect(replace_position_features).toHaveBeenCalledExactlyOnceWith(
                "position-1",
                ["feature-1", "feature-2"],
            );
        });
        expect(update_account).not.toHaveBeenCalled();
        expect(change_account_position).not.toHaveBeenCalled();
    });
});
