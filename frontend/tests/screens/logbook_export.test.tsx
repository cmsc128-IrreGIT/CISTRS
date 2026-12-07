import { choose_option } from "../fixtures/select_option";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LogbookPage from "../../src/features/logbook/pages/logbook_page";
import { logbook_service } from "../../src/features/logbook/services/logbook_service";
import { ApiError } from "../../src/shared/api/client";
vi.mock("../../src/features/logbook/hooks/use_logbook", async () => {
    const { sectors } = await import("../fixtures/logbook_sectors");
    return {
        useLogbookData: () => ({
            records: sectors,
            is_loading: false,
            error: null,
            reload: vi.fn(),
        }),
    };
});
vi.mock("../../src/features/aircraft/hooks/use_aircraft", () => ({
    default: () => [],
}));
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
    vi.restoreAllMocks();
});
const report = () => ({
    blob: new Blob(["route\nRPLL-RPVM"], { type: "text/csv" }),
    filename: "logbook.csv",
    total: "1",
});
async function open_export() {
    const user = userEvent.setup();
    render(
        <MemoryRouter>
            <LogbookPage />
        </MemoryRouter>,
    );
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Aircraft" }),
        "RP-C1738",
    );
    await user.click(screen.getByRole("button", { name: "Export records" }));
    const dialog = screen.getByRole("dialog", {
        name: "Export logbook records",
    });
    expect(within(dialog).getByLabelText("Aircraft")).toHaveAttribute(
        "data-value",
        "RP-C1738",
    );
    return { user, dialog };
}
function choose_october_date(dialog: HTMLElement, label: string, date: string) {
    fireEvent.click(within(dialog).getByRole("button", { name: label }));
    const calendar = within(dialog).getByRole("dialog", {
        name: `Choose ${label.toLowerCase()}`,
    });
    const day = calendar.querySelector<HTMLButtonElement>(
        `[data-date="${date}"]`,
    );
    expect(day).toBeEnabled();
    fireEvent.click(day!);
}
it("prepares the selected aircraft and downloads the returned CSV", async () => {
    const result = report();
    const prepare = vi
        .spyOn(logbook_service, "prepare_export")
        .mockResolvedValue(result);
    const download = vi
        .spyOn(logbook_service, "download_export")
        .mockImplementation(() => {});
    const { user, dialog } = await open_export();
    await user.click(
        within(dialog).getByRole("button", { name: "Prepare report" }),
    );
    const ready = await screen.findByRole("dialog", { name: "Report ready" });
    expect(prepare).toHaveBeenCalledWith({
        aircraft_UUID: "aircraft-1",
        from: "2026-10-08",
        to: "2026-10-08",
    });
    await user.click(
        within(ready).getByRole("button", { name: "Download CSV" }),
    );
    expect(download).toHaveBeenCalledWith(result);
    await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
});
it("validates the date range and preserves criteria after an empty response", async () => {
    const prepare = vi
        .spyOn(logbook_service, "prepare_export")
        .mockRejectedValue(
            new ApiError(404, "No logbook records match the export request"),
        );
    const { user, dialog } = await open_export();
    choose_october_date(dialog, "From date", "2026-10-10");
    await user.click(
        within(dialog).getByRole("button", { name: "Prepare report" }),
    );
    expect(
        screen.getByText("End date must be on or after the start date."),
    ).toBeInTheDocument();
    expect(prepare).not.toHaveBeenCalled();
    choose_october_date(dialog, "To date", "2026-10-11");
    await user.click(
        within(dialog).getByRole("button", { name: "Prepare report" }),
    );
    const empty = await screen.findByRole("dialog", {
        name: "No records to export",
    });
    await user.click(
        within(empty).getByRole("button", { name: "Change criteria" }),
    );
    const returned = screen.getByRole("dialog", {
        name: "Export logbook records",
    });
    expect(returned.querySelector('[name="from"]')).toHaveValue("2026-10-10");
    expect(returned.querySelector('[name="to"]')).toHaveValue("2026-10-11");
});
it("retries a failed preparation without discarding the selected criteria", async () => {
    const result = report();
    const prepare = vi
        .spyOn(logbook_service, "prepare_export")
        .mockRejectedValueOnce(new Error("Test failure"))
        .mockResolvedValueOnce(result);
    const download = vi
        .spyOn(logbook_service, "download_export")
        .mockImplementation(() => {});
    const { user, dialog } = await open_export();
    await user.click(
        within(dialog).getByRole("button", { name: "Prepare report" }),
    );
    const failed = await screen.findByRole("dialog", {
        name: "Export could not be prepared",
    });
    await user.click(within(failed).getByRole("button", { name: "Try again" }));
    const ready = await screen.findByRole("dialog", { name: "Report ready" });
    expect(prepare.mock.calls[1][0]).toEqual(prepare.mock.calls[0][0]);
    await user.click(
        within(ready).getByRole("button", { name: "Download CSV" }),
    );
    expect(download).toHaveBeenCalledWith(result);
});
