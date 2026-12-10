import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import LogbookForm from "../../src/features/logbook/components/logbook_form";
import { sector } from "../fixtures/logbook_sectors";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});
async function setup() {
    const save = vi.fn().mockResolvedValue(undefined);
    render(
        <MemoryRouter>
            <LogbookForm
                initial_values={sector}
                aircraft_options={[sector.aircraft]}
                flight_status_options={[
                    {
                        id: sector.flight_status.flight_status_UUID,
                        name: sector.flight_status.status_name,
                    },
                ]}
                flight_type_options={[
                    {
                        id: sector.flight_type.flight_type_UUID,
                        name: sector.flight_type.type_name,
                    },
                ]}
                delay_category_options={[]}
                on_submit={save}
            />
        </MemoryRouter>,
    );
    const user = userEvent.setup();
    await waitFor(() =>
        expect(screen.getByRole("button", { name: "Next" })).toBeEnabled(),
    );
    return { save, user };
}
vi.mock("../../src/shared/api/client", async (original) => ({
    ...(await original<typeof import("../../src/shared/api/client")>()),
    api: vi.fn(async () => [
        {
            emp_UUID: "pilot-1",
            emp_number: "EMP-01",
            f_name: "Demo",
            l_name: "Pilot",
        },
    ]),
}));
it("reviews and saves a trimmed flight route with its aircraft and crew IDs", async () => {
    const { save, user } = await setup();
    const route = screen.getByRole("textbox", { name: /Route/ });
    await user.clear(route);
    await user.type(route, " RPLL-RPVM updated ");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Review entry" }));
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Update entry" }));
    await waitFor(() =>
        expect(save).toHaveBeenCalledWith(
            expect.objectContaining({
                aircraft_UUID: sector.aircraft.aircraft_UUID,
                pic_emp_UUID: sector.pic.emp_UUID,
                flight_date: sector.flight_date,
                route: "RPLL-RPVM updated",
            }),
        ),
    );
});
it("rejects a whitespace route and preserves the other entered fields", async () => {
    const { save, user } = await setup();
    const route = screen.getByRole("textbox", { name: /Route/ });
    await user.clear(route);
    await user.type(route, "   ");
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(route).toHaveAccessibleDescription("Enter a route.");
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: /Aircraft/ })).toHaveAttribute(
        "data-value",
        sector.aircraft.aircraft_UUID,
    );
    await user.clear(route);
    await user.type(route, "Corrected route");
    expect(route).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(
        screen.getByRole("heading", { name: /Step 2 of 4/ }),
    ).toBeInTheDocument();
});
