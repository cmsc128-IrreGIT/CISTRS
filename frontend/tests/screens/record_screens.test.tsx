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
    fireEvent.click(screen.getByRole("button", { name: "To date" }));
    const calendar = screen.getByRole("dialog", { name: "Choose to date" });
    const target = new Date("2026-10-07T12:00:00");
    const month = new Intl.DateTimeFormat(undefined, {
        month: "long",
        year: "numeric",
    }).format(target);
    for (
        let i = 0;
        i < 36 && !within(calendar).queryByRole("heading", { name: month });
        i++
    )
        fireEvent.click(
            within(calendar).getByRole("button", { name: "Previous month" }),
        );
    fireEvent.click(
        calendar.querySelector<HTMLButtonElement>('[data-date="2026-10-07"]')!,
    );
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
