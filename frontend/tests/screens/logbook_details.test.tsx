import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import LogbookDetails from "../../src/features/logbook/components/logbook_details";
import LogbookDetailsPage from "../../src/features/logbook/pages/logbook_details_page";
import { sector, sectors } from "../fixtures/logbook_sectors";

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
afterEach(cleanup);
it("shows the flight reference, pilot and recorded fuel data", async () => {
    render(
        <MemoryRouter>
            <LogbookDetails entry={sector} />
        </MemoryRouter>,
    );
    expect(
        screen.getByRole("heading", { name: sector.route }),
    ).toBeInTheDocument();
    expect(
        within(
            screen.getByRole("region", { name: "Flight summary" }),
        ).getAllByText(/Demo Pilot/)[0],
    ).toBeInTheDocument();
    const title = screen.getByRole("heading", { name: sector.route });
    const title_group = title.parentElement!;
    expect(
        within(title_group).getByText(sector.flight_status.status_name),
    ).toBeInTheDocument();
    expect(
        within(title_group).queryByRole("link", { name: "Edit entry" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit entry" })).toHaveAttribute(
        "href",
        "/logbook/sector-1/edit",
    );
    const summary = screen.getByText("Additional Flight Information");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    await userEvent.click(summary);
    expect(summary.closest("details")).toHaveAttribute("open");
    expect(screen.getByText("Fuel used", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Weather", { exact: true })).toBeInTheDocument();
});
it("opens the correct saved sector and its edit route", async () => {
    render(
        <MemoryRouter initialEntries={["/logbook/sector-2"]}>
            <Routes>
                <Route
                    path="/logbook/:entry_id"
                    element={<LogbookDetailsPage />}
                >
                    <Route
                        path="edit"
                        element={<h1>Edit sector destination</h1>}
                    />
                </Route>
            </Routes>
        </MemoryRouter>,
    );
    expect(
        screen.getByRole("heading", { name: sectors[1].route }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("heading", { name: sector.route }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Edit entry" }));
    expect(
        screen.getByRole("heading", { name: "Edit sector destination" }),
    ).toBeInTheDocument();
});
