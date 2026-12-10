import { afterEach, expect, it, vi } from "vitest";
import {
    cleanup,
    render,
    screen,
    within,
    waitFor,
} from "@testing-library/react";
import MaintenanceRecordDialog from "../../src/features/maintenance/components/maintenance_record_dialog";
import {
    ad_fields,
    cpcp_fields,
} from "../../src/features/maintenance/utils/maintenance_field_validation";
import type { MaintenanceAdRecord } from "../../src/features/maintenance/types/maintenance_types";
import {
    employee,
    fleet,
    mockMaintenance,
    task,
} from "../fixtures/maintenance_live";

const ad: MaintenanceAdRecord = {
    ad_UUID: "ad-one",
    aircraft: fleet[0],
    mechanic: employee,
    faa_ad_number: "2023-14-05",
    subject: "Wing flap inspection",
    ad_category: "Emergency AD",
    effective_date: "2023-08-15",
    compliance_method: "Visual inspection",
    mechanic_license_number: "LICENSE-001",
    amendment_number: "39-22490",
    frequency: "500 Hours",
    date_of_compliance: "2026-02-10",
    next_due_date: "2027-02-10",
    next_due_hours: 600,
    remarks: "Review findings",
    pdf_link: null,
    due_status: "Current",
    overdue: false,
    days_until_due: 64,
    hours_until_due: 500,
};
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("groups AD record details and shows both deadlines without an extra expansion", () => {
    mockMaintenance();
    render(
        <MaintenanceRecordDialog
            kind="ad"
            record={ad}
            aircraft={fleet}
            records={[ad]}
            view
            on_close={vi.fn()}
            on_edit={vi.fn()}
            on_saved={vi.fn()}
        />,
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "View AD record" }),
    );
    expect(
        dialog.getByRole("heading", { name: "Maintenance schedule" }),
    ).toBeInTheDocument();
    expect(
        dialog.getByRole("heading", { name: "Directive information" }),
    ).toBeInTheDocument();
    expect(
        dialog.getByRole("heading", { name: "Accomplishment information" }),
    ).toBeInTheDocument();
    for (const value of [
        "Wing flap inspection",
        "2023-14-05",
        "64 days",
        "500 hours",
        "10 Feb 2027",
        "600",
        "15 Aug 2023",
        "LICENSE-001",
        "10 Feb 2026",
        "Review findings",
        "Not recorded",
    ]) {
        expect(dialog.getByText(value, { exact: true })).toBeInTheDocument();
    }
    for (const field of ad_fields)
        expect(
            dialog.getByText(field.label, { exact: true }),
        ).toBeInTheDocument();
});

it.each(["ad", "cpcp"] as const)(
    "keeps every %s edit field present exactly once",
    async (kind) => {
        mockMaintenance();
        const record = kind === "ad" ? ad : task();
        const { container } = render(
            <MaintenanceRecordDialog
                kind={kind}
                record={record}
                aircraft={fleet}
                records={[record]}
                on_close={vi.fn()}
                on_edit={vi.fn()}
                on_saved={vi.fn()}
            />,
        );
        const dialog = within(
            screen.getByRole("dialog", {
                name: kind === "ad" ? "Edit AD record" : "Edit CPCP task",
            }),
        );
        await waitFor(() =>
            expect(
                dialog.getByRole("combobox", {
                    name: kind === "ad" ? /Mechanic/ : /Assigned to/,
                }),
            ).toBeEnabled(),
        );
        const form = container.querySelector("form")!;
        const data = new FormData(form);
        for (const field of kind === "ad" ? ad_fields : cpcp_fields) {
            expect(data.getAll(field.name)).toHaveLength(1);
        }
        expect(data.get("employee")).toBe(employee.emp_UUID);
        expect(dialog.getByRole("button", { name: "Save" })).toBeEnabled();
    },
);
