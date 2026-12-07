import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuditHistoryPage from "../../src/features/audit/pages/audit_history_page";
import { list_audit_events } from "../../src/features/audit/services/audit_service";

vi.mock("../../src/features/audit/services/audit_service", () => ({
    list_audit_events: vi.fn(),
}));

const list_audit_events_mock = vi.mocked(list_audit_events);

const event_page = {
    total: 1,
    records: [
        {
            audit_UUID: "audit-1",
            record_type: "PositionFeatureAccess",
            record_id: "83000000-0000-4000-8000-000000000002",
            action: "UPDATE",
            summary:
                "Updated feature permissions for position Accountable Manager",
            actor_emp_UUID: "employee-1",
            actor_account_UUID: "account-1",
            actor_username: "admin",
            actor_name: "System Admin",
            created_at: "2026-03-19T12:00:00.000Z",
        },
    ],
};

function render_page() {
    return render(
        <MemoryRouter>
            <AuditHistoryPage />
        </MemoryRouter>,
    );
}

describe("audit history", () => {
    beforeEach(() => {
        list_audit_events_mock.mockReset();
    });

    it("renders persisted events and searches them through the audit API", async () => {
        list_audit_events_mock.mockResolvedValue(event_page);

        render_page();

        expect(
            await screen.findByText(
                "Updated feature permissions for position Accountable Manager",
            ),
        ).toBeInTheDocument();
        expect(screen.getByText("System Admin")).toBeInTheDocument();
        expect(screen.getByText("Updated")).toHaveClass(
            "rounded-full",
            "bg-blue-100",
        );
        expect(screen.getByText("Position Feature Access")).toBeInTheDocument();
        expect(
            screen.queryByText("83000000-0000-4000-8000-000000000002"),
        ).not.toBeInTheDocument();

        fireEvent.change(screen.getByRole("searchbox"), {
            target: { value: "position" },
        });

        await waitFor(() => {
            expect(list_audit_events_mock).toHaveBeenLastCalledWith(
                { q: "position", limit: 5, offset: 0 },
                expect.any(AbortSignal),
            );
        });
    });

    it("shows readable reference activity in a table without dropping audit fields", async () => {
        list_audit_events_mock.mockResolvedValue({
            total: 1,
            records: [
                {
                    ...event_page.records[0],
                    record_type: "ReferenceCatalog",
                    action: "DEACTIVATE",
                    summary:
                        "Disabled Beechcraft King Air 350 in aircraft_types",
                },
            ],
        });
        render_page();
        expect(
            await screen.findByRole("table", { name: "Activity log" }),
        ).toBeInTheDocument();
        expect(screen.getByText("Disabled")).toHaveClass(
            "rounded-full",
            "bg-slate-100",
        );
        expect(screen.getByText("Reference data")).toBeInTheDocument();
        expect(
            screen.getByText(
                "Disabled Beechcraft King Air 350 in Aircraft types",
            ),
        ).toBeInTheDocument();
        expect(screen.getByText("System Admin")).toBeInTheDocument();
        expect(screen.getByText("admin")).toBeInTheDocument();
        expect(
            screen.getByRole("columnheader", { name: "Date and time" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("columnheader", { name: "Changed by" }),
        ).toBeInTheDocument();
    });

    it("formats legacy reference options and uses the shared page-size dropdown", async () => {
        list_audit_events_mock.mockResolvedValue({
            total: 12,
            records: [
                {
                    ...event_page.records[0],
                    record_type: "ReferenceOption",
                    action: "CREATE",
                    summary: "Added roll to inventory_units",
                },
            ],
        });
        const user = userEvent.setup();
        render_page();
        expect(
            await screen.findByText("Added roll to Inventory units"),
        ).toBeInTheDocument();
        expect(screen.getByText("Reference data")).toBeInTheDocument();
        expect(screen.getByText("Added")).toHaveClass(
            "rounded-full",
            "bg-[#d4efdf]",
        );
        await user.click(
            screen.getByRole("combobox", { name: "Rows per page" }),
        );
        await user.click(screen.getByRole("option", { name: "10" }));
        await waitFor(() => {
            expect(list_audit_events_mock).toHaveBeenLastCalledWith(
                { q: undefined, limit: 10, offset: 0 },
                expect.any(AbortSignal),
            );
        });
    });

    it("displays API failures and provides a retry action", async () => {
        list_audit_events_mock.mockRejectedValue(
            new Error("Audit unavailable"),
        );

        render_page();

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Audit unavailable",
        );
        expect(
            screen.getByRole("button", { name: "Retry" }),
        ).toBeInTheDocument();
    });
});
