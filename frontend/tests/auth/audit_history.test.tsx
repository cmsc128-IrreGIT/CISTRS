import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuditHistoryPage from "../../src/features/user_management/pages/audit_history_page";
import { list_audit_events } from "../../src/features/user_management/services/audit_service";

vi.mock("../../src/features/user_management/services/audit_service", () => ({
    list_audit_events: vi.fn(),
}));

const list_audit_events_mock = vi.mocked(list_audit_events);

const event_page = {
    total: 1,
    records: [
        {
            audit_UUID: "audit-1",
            record_type: "Aircraft",
            record_id: "aircraft-1",
            action: "STATUS_CHANGE",
            summary: "Updated aircraft status",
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
            await screen.findByText("Updated aircraft status"),
        ).toBeInTheDocument();
        expect(screen.getByText("System Admin")).toBeInTheDocument();
        expect(screen.getByText("STATUS_CHANGE")).toBeInTheDocument();

        fireEvent.change(screen.getByRole("searchbox"), {
            target: { value: "aircraft" },
        });

        await waitFor(() => {
            expect(list_audit_events_mock).toHaveBeenLastCalledWith(
                { q: "aircraft", limit: 50, offset: 0 },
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
