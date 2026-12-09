import { cleanup, render, screen } from "@testing-library/react";
import { TriangleAlert, Package } from "lucide-react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it } from "vitest";
import StatusBadge from "../../src/shared/components/ui/status_badge";
import DashboardOverview from "../../src/features/dashboard/components/dashboard_overview";
import DashboardTable from "../../src/features/dashboard/components/dashboard_table";

afterEach(cleanup);

it("keeps regular badges compact and allows an explicit prominent alert variant", () => {
    render(
        <>
            <StatusBadge tone="danger">Out of stock</StatusBadge>
            <StatusBadge tone="warning" variant="prominent">
                Due soon
            </StatusBadge>
        </>,
    );
    const standard = screen.getByText("Out of stock");
    expect(standard).toHaveAttribute("data-status-tone", "danger");
    expect(standard).toHaveAttribute("data-status-variant", "default");
    expect(standard).toHaveClass("bg-red-100", "text-red-800");
    expect(screen.getByText("Due soon")).toHaveAttribute(
        "data-status-variant",
        "prominent",
    );
});

it("marks only the supplied overview alert tones and keeps destinations and counts", () => {
    render(
        <MemoryRouter>
            <DashboardOverview
                today={new Date(2026, 11, 10)}
                summaries={[
                    {
                        label: "Active inventory items",
                        value: 10,
                        icon: Package,
                        to: "/inventory",
                    },
                    {
                        label: "Maintenance due",
                        value: 2,
                        icon: TriangleAlert,
                        to: "/maintenance",
                        tone: "danger",
                    },
                    {
                        label: "Due soon",
                        value: 3,
                        icon: TriangleAlert,
                        tone: "warning",
                    },
                ]}
            />
        </MemoryRouter>,
    );
    const ordinary = screen.getByText("Active inventory items").closest("a");
    const urgent = screen.getByText("Maintenance due").closest("a");
    expect(ordinary).toHaveAttribute("data-overview-tone", "neutral");
    expect(urgent).toHaveAttribute("data-overview-tone", "danger");
    expect(urgent).toHaveAttribute("href", "/maintenance");
    expect(urgent).toHaveTextContent("2");
    expect(
        screen.getByText("Due soon").closest("[data-overview-tone]"),
    ).toHaveAttribute("data-overview-tone", "warning");
});

it("allows explicit alert severity on monitoring rows without changing ordinary rows", () => {
    render(
        <DashboardTable
            caption="Example alerts"
            headers={["Item"]}
            empty="Empty"
            rows={[
                { id: "normal", cells: ["Normal"] },
                { id: "urgent", cells: ["Urgent"], alert_tone: "danger" },
            ]}
        />,
    );
    expect(screen.getByText("Normal").closest("tr")).not.toHaveAttribute(
        "data-alert-tone",
    );
    expect(screen.getByText("Urgent").closest("tr")).toHaveAttribute(
        "data-alert-tone",
        "danger",
    );
});
