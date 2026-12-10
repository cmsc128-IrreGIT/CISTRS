import { choose_option } from "../fixtures/select_option";
import { afterEach, expect, it, vi } from "vitest";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import LogbookDetailsPage from "../../src/features/logbook/pages/logbook_details_page";
import LogbookPage from "../../src/features/logbook/pages/logbook_page";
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
afterEach(cleanup);
function choose_range_day(calendar: HTMLElement, value: string) {
    const custom = within(calendar).queryByRole("button", {
        name: "Custom range",
    });
    if (custom) fireEvent.click(custom);
    const target_month = value.slice(0, 7);
    const month_button = within(calendar).getByRole("button", {
        name: "Calendar month",
    });
    for (
        let i = 0;
        i < 120 && month_button.getAttribute("data-month") !== target_month;
        i++
    ) {
        const current = month_button.getAttribute("data-month")!;
        fireEvent.click(
            within(calendar).getByRole("button", {
                name:
                    current > target_month
                        ? "Previous range month"
                        : "Next range month",
            }),
        );
    }
    const day = calendar.querySelector<HTMLButtonElement>(
        `[data-date="${value}"]`,
    );
    expect(day).toBeEnabled();
    fireEvent.click(day!);
}
it("opens the selected flight sector and filters by date and aircraft", async () => {
    const user = userEvent.setup();
    render(
        <MemoryRouter initialEntries={["/logbook"]}>
            <Routes>
                <Route path="/logbook" element={<LogbookPage />} />
                <Route
                    path="/logbook/:entry_id"
                    element={<LogbookDetailsPage />}
                />
            </Routes>
        </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Date range" }));
    const calendar = screen.getByRole("dialog", { name: "Choose date range" });
    choose_range_day(calendar, "2026-10-07");
    expect(
        screen.getByRole("link", { name: /View RPLL-RPVM flight/ }),
    ).toBeInTheDocument();
    choose_range_day(calendar, "2026-10-07");
    expect(screen.getByText("No matching entries")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await choose_option(
        user,
        screen.getByRole("combobox", { name: "Aircraft" }),
        "RP-C1738",
    );
    expect(
        screen.queryByRole("link", { name: /View RPVM-RPLL flight/ }),
    ).not.toBeInTheDocument();
    await user.click(
        screen.getByRole("link", { name: /View RPLL-RPVM flight/ }),
    );
    expect(
        screen.getByRole("heading", { name: "RPLL-RPVM" }),
    ).toBeInTheDocument();
    expect(
        within(
            screen.getByRole("region", { name: "Flight summary" }),
        ).getAllByText(/Demo Pilot/)[0],
    ).toBeInTheDocument();
});
