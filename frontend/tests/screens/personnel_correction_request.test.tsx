import { choose_option } from "../fixtures/select_option";
import {
    cleanup,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PersonnelCorrectionRequest from "../../src/features/personnel/components/personnel_correction_request";
import { api } from "../../src/shared/api/client";
import { toast } from "sonner";

vi.mock("../../src/shared/api/client", () => ({ api: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
// Isolate the submission flow from the custom select implementation; that control
// has its own UI tests. Retain the real FormDialog and accessible field labels.
vi.mock("../../src/shared/components/ui/styled_select", () => ({
    default: ({
        id,
        name,
        value,
        on_change,
        options,
        disabled,
    }: {
        id: string;
        name: string;
        value: string;
        on_change: (value: string) => void;
        options: { value: string; label: string }[];
        disabled?: boolean;
    }) => (
        <select
            id={id}
            name={name}
            value={value}
            disabled={disabled}
            onChange={(e) => on_change(e.target.value)}
        >
            {options.map((o) => (
                <option key={o.value} value={o.value}>
                    {o.label}
                </option>
            ))}
        </select>
    ),
}));
const person = { id: "pilot-1", name: "Demo Pilot", employee_number: "EMP-01" };
const api_mock = vi.mocked(api);
beforeEach(() => {
    // jsdom does not implement the native modal methods used by FormDialog.
    if (typeof HTMLDialogElement.prototype.showModal !== "function") {
        Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
            configurable: true,
            value: function (this: HTMLDialogElement) {
                this.setAttribute("open", "");
            },
        });
    }
    if (typeof HTMLDialogElement.prototype.close !== "function") {
        Object.defineProperty(HTMLDialogElement.prototype, "close", {
            configurable: true,
            value: function (this: HTMLDialogElement) {
                this.removeAttribute("open");
            },
        });
    }
    vi.clearAllMocks();
    api_mock.mockReset();
});
afterEach(cleanup);
async function open(pilot = true) {
    const user = userEvent.setup();
    render(<PersonnelCorrectionRequest person={person} pilot={pilot} />);
    await user.click(
        screen.getByRole("button", { name: "Request correction" }),
    );
    return {
        user,
        dialog: within(
            screen.getByRole("dialog", { name: "Request correction" }),
        ),
    };
}
it("requires a category and a correction, and hides pilot-only categories for other staff", async () => {
    const { dialog, user } = await open(false);
    const send = dialog.getByRole("button", { name: "Send request" });
    expect(send).toBeDisabled();
    await user.click(dialog.getByLabelText(/Correction category/));
    expect(
        dialog.queryByRole("option", { name: "Flight hours" }),
    ).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    await choose_option(
        user,
        dialog.getByLabelText(/Correction category/),
        "Medical",
    );
    expect(send).toBeDisabled();
    await user.type(dialog.getByLabelText(/Requested correction/), "   ");
    expect(send).toBeDisabled();
    expect(api_mock).not.toHaveBeenCalled();
});
it("sends an authenticated request for the profile owner and closes only after success", async () => {
    api_mock.mockResolvedValueOnce({ notification_UUID: "notice-1" });
    const { dialog, user } = await open();
    expect(dialog.getByText("EMP-01")).toBeInTheDocument();
    await choose_option(
        user,
        dialog.getByLabelText(/Correction category/),
        "Licenses",
    );
    await user.type(
        dialog.getByLabelText(/Requested correction/),
        "  Correct license expiry date.  ",
    );
    await user.click(dialog.getByRole("button", { name: "Send request" }));
    expect(api_mock).toHaveBeenCalledWith(
        "/personnel/record-view/pilot-1/correction-request",
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                category: "Licenses",
                correction: "Correct license expiry date.",
            }),
        },
    );
    await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(toast.success).toHaveBeenCalledWith("Correction request sent");
});
it("preserves the request and permits retry after a server failure", async () => {
    api_mock.mockRejectedValueOnce(
        new Error("No personnel administrator is currently configured"),
    );
    api_mock.mockResolvedValueOnce({ notification_UUID: "notice-2" });
    const { dialog, user } = await open();
    await choose_option(
        user,
        dialog.getByLabelText(/Correction category/),
        "Contact information",
    );
    await user.type(
        dialog.getByLabelText(/Requested correction/),
        "Update work email.",
    );
    await user.click(dialog.getByRole("button", { name: "Send request" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
        "No personnel administrator",
    );
    expect(dialog.getByLabelText(/Requested correction/)).toHaveValue(
        "Update work email.",
    );
    expect(toast.success).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Send request" }));
    await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(api_mock).toHaveBeenCalledTimes(2);
});
