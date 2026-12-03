import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import UserFormPage from "../../src/features/user_management/pages/user_form_page";
import useUserManagement from "../../src/features/user_management/hooks/use_user_management";
import {
    change_account_position,
    list_account_access,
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

function render_form() {
    return render(
        <MemoryRouter initialEntries={["/users/account-1/edit"]}>
            <Routes>
                <Route
                    path="/users/:user_id/edit"
                    element={<UserFormPage />}
                />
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

    it("only updates the account fields that changed", async () => {
        render_form();

        const save_button = await screen.findByRole("button", {
            name: "Save changes",
        });
        expect(save_button).toBeDisabled();

        fireEvent.change(
            screen.getByRole("textbox", { name: /Username/ }),
            { target: { value: "marissa.new" } },
        );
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

    it("only replaces permissions when the selected permission set changes", async () => {
        render_form();

        await screen.findByRole("checkbox", { name: "Audit Trail" });
        fireEvent.click(screen.getByRole("checkbox", { name: "Audit Trail" }));
        fireEvent.click(
            screen.getByRole("button", { name: "Save changes" }),
        );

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
