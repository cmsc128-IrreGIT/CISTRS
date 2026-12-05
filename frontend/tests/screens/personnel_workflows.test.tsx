import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthContext } from "../../src/features/auth/hooks/auth_context";
import AvailabilityPage from "../../src/features/personnel/pages/availability_page";
import PersonnelDetailsPage from "../../src/features/personnel/pages/personnel_details_page";
import PersonnelDocumentsPage from "../../src/features/personnel/pages/personnel_documents_page";
import ToastProvider from "../../src/shared/components/feedback/toast_provider";
import PersonnelFormPage from "../../src/features/personnel/pages/personnel_form_page";
import PersonnelPage from "../../src/features/personnel/pages/personnel_page";
import PersonnelWorkspace from "../../src/features/personnel/pages/personnel_workspace";

const employees = [
    {
        emp_UUID: "pilot-1",
        emp_number: "EMP-01",
        f_name: "Demo",
        l_name: "Pilot",
        photo: "/api/profile/photos/file/pilot.png?token=test-token",
        position_UUID: "83000000-0000-4000-8000-000000000007",
        department: "Pilot",
        employment_status: { status_name: "Active" },
        licenses: [
            {
                emp_license_UUID: "license-1",
                license_number: "P-100",
                license_type: { license_type_name: "Pilot license" },
                date_issued: "2025-12-01T00:00:00.000Z",
                renewal_status_UUID: "42000000-0000-4000-8000-000000000001",
            },
        ],
    },
    {
        emp_UUID: "tech-1",
        emp_number: "EMP-02",
        f_name: "Demo",
        l_name: "Technician",
        position: { position_name: "Technician" },
        position_UUID: "83000000-0000-4000-8000-000000000003",
        department: "Aircraft Maintenance Technician",
        employment_status: { status_name: "Active" },
        contacts: [
            {
                contact: {
                    contact_type: "Email",
                    contact_value: "technician@example.test",
                },
            },
        ],
    },
];

function mount(
    path: string,
    account: string,
    role = "Administrator",
    features = role === "Administrator"
        ? ["Personnel", "User Accounts"]
        : ["Personnel"],
    employee_id = "staff-1",
) {
    type MockAvailability = {
        availability_UUID: string;
        emp_UUID: string;
        date: string;
        status: "Available" | "Unavailable";
        notes: string | null;
        created_at: string;
        updated_at: string;
    };
    const availability: MockAvailability[] = [];
    let next_id = 1;
    const fetch_employees = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = new URL(String(input), "http://localhost");
            const record_view = url.pathname.match(
                /\/personnel\/record-view\/([^/]+)$/,
            );
            if (record_view) {
                const employee = employees.find(
                    (row) => row.emp_UUID === record_view[1],
                );
                if (!employee)
                    return Response.json(
                        { message: "Not found" },
                        { status: 404 },
                    );
                const basic = {
                    emp_UUID: employee.emp_UUID,
                    emp_number: employee.emp_number,
                    f_name: employee.f_name,
                    l_name: employee.l_name,
                    position: employee.position,
                    position_UUID: employee.position_UUID,
                    department: employee.department,
                    base: { base_name: "Main base" },
                    personnel_category:
                        employee.emp_UUID === "pilot-1"
                            ? "Pilot"
                            : "Aircraft Maintenance Technician",
                };
                const own = employee.emp_UUID === employee_id;
                if (!own && !features.includes("Personnel"))
                    return Response.json(basic);
                const professional = {
                    ...basic,
                    licenses: employee.licenses,
                    training_records: [
                        {
                            training_UUID: "training-1",
                            certificate_number: "TR-100",
                            date_completed: "2026-01-01",
                            expiry_date: "2027-01-01",
                            training_type: { training_name: "Safety training" },
                            training_provider: {
                                provider_name: "Training provider",
                            },
                        },
                    ],
                };
                return Response.json(
                    own
                        ? {
                              ...employee,
                              ...professional,
                              medical_records: [
                                  {
                                      medical_UUID: "medical-1",
                                      medical_class: "Class 1",
                                      date_issued: "2026-01-01",
                                      expiry_date: "2027-01-01",
                                      clinical_hospital: "Example clinic",
                                  },
                              ],
                          }
                        : professional,
                );
            }
            if (
                /\/personnel\/record-view\/[^/]+\/documents$/.test(url.pathname)
            )
                return Response.json([]);
            if (url.pathname.endsWith("/personnel/recordable-staff"))
                return Response.json(
                    features.includes("Personnel") &&
                        features.includes("User Accounts")
                        ? employees
                        : employees.filter(
                              (employee) => employee.emp_UUID === employee_id,
                          ),
                );
            if (!url.pathname.includes("/personnel/availability"))
                return Response.json(employees);
            const method = init?.method ?? "GET";
            if (method === "POST") {
                const values = JSON.parse(String(init?.body)) as Pick<
                    MockAvailability,
                    "emp_UUID" | "date" | "status" | "notes"
                >;
                const timestamp = new Date().toISOString();
                const saved = {
                    ...values,
                    availability_UUID: `availability-${next_id++}`,
                    created_at: timestamp,
                    updated_at: timestamp,
                };
                availability.push(saved);
                return Response.json(saved, { status: 201 });
            }
            if (method === "PATCH" || method === "DELETE") {
                const id = url.pathname.split("/").pop();
                const index = availability.findIndex(
                    (row) => row.availability_UUID === id,
                );
                if (index < 0)
                    return Response.json(
                        { message: "Record not found" },
                        { status: 404 },
                    );
                if (method === "DELETE") {
                    availability.splice(index, 1);
                    return Response.json({ deleted: true });
                }
                const changes = JSON.parse(
                    String(init?.body),
                ) as Partial<MockAvailability>;
                availability[index] = {
                    ...availability[index],
                    ...changes,
                    updated_at: new Date().toISOString(),
                };
                return Response.json(availability[index]);
            }
            const employee = url.searchParams.get("emp_UUID");
            const from = url.searchParams.get("from");
            const to = url.searchParams.get("to");
            const matched = availability.filter(
                (row) =>
                    (!employee || row.emp_UUID === employee) &&
                    (!from || row.date >= from) &&
                    (!to || row.date <= to),
            );
            const offset = Number(url.searchParams.get("offset") ?? 0);
            const limit = Number(url.searchParams.get("limit") ?? 100);
            return Response.json(matched.slice(offset, offset + limit), {
                headers: { "X-Total-Count": String(matched.length) },
            });
        },
    );
    vi.stubGlobal("fetch", fetch_employees);
    const session = {
        user: {
            account_UUID: account,
            emp_UUID: employee_id,
            username: "demo",
            roles: [role],
            features,
            position: {
                position_UUID: `position-${role.toLowerCase()}`,
                position_name: role,
            },
        },
        loading: false,
        error: "",
        retry: vi.fn(),
        login: vi.fn(),
        logout: vi.fn(),
    };
    render(
        <MemoryRouter initialEntries={[path]}>
            <AuthContext value={session}>
                <ToastProvider />
                <Routes>
                    <Route element={<PersonnelWorkspace />}>
                        <Route path="/personnel" element={<PersonnelPage />}>
                            <Route path="new" element={<PersonnelFormPage />} />
                        </Route>
                        <Route
                            path="/personnel/:personnel_id"
                            element={<PersonnelDetailsPage />}
                        >
                            <Route
                                path="edit"
                                element={<PersonnelFormPage />}
                            />
                        </Route>
                        <Route
                            path="/personnel/:personnel_id/documents"
                            element={<PersonnelDocumentsPage />}
                        />
                        <Route
                            path="/personnel/availability"
                            element={<AvailabilityPage />}
                        />
                    </Route>
                    <Route path="/403" element={<p>Access denied</p>} />
                </Routes>
            </AuthContext>
        </MemoryRouter>,
    );
    return fetch_employees;
}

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
    vi.unstubAllGlobals();
});

it("filters live staff and shows pilot-only Flight Hours to the administrator", async () => {
    mount("/personnel", "admin-flight-hours");
    const user = userEvent.setup();
    await screen.findByRole("link", { name: "View Demo Pilot" });
    expect(screen.getByRole("cell", { name: "Captain" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Department"), "Pilot");
    expect(
        screen.queryByRole("link", { name: "View Demo Technician" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "View Demo Pilot" }));
    await user.click(screen.getByRole("link", { name: "Licenses" }));
    expect(screen.getByText("P-100")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Flight Hours" }));
    expect(
        screen.getByText("No monthly flight hours available"),
    ).toBeInTheDocument();
});

it("displays and uploads an employee profile photo for personnel managers", async () => {
    const fetch_employees = mount("/personnel/pilot-1", "photo-manager");
    const saved_employee = {
        ...employees[0],
        photo: "/api/profile/photos/file/new-pilot.png?token=new-token",
    };
    fetch_employees.mockImplementation(async (input, init) => {
        if (
            String(input).includes("/personnel/employees/pilot-1/photo") &&
            init?.method === "PUT"
        ) {
            return Response.json(saved_employee);
        }
        return Response.json(employees);
    });

    expect(
        await screen.findByRole("img", { name: "Personnel photo" }),
    ).toHaveAttribute(
        "src",
        expect.stringContaining("/api/profile/photos/file/pilot.png"),
    );

    const photo = new File(["photo"], "pilot.png", { type: "image/png" });
    await userEvent
        .setup()
        .upload(screen.getByLabelText("Choose personnel photo"), photo);

    await waitFor(() =>
        expect(fetch_employees).toHaveBeenCalledWith(
            expect.stringContaining("/personnel/employees/pilot-1/photo"),
            expect.objectContaining({
                method: "PUT",
                body: expect.any(FormData),
            }),
        ),
    );
    const upload_call = fetch_employees.mock.calls.find(
        ([input, init]) =>
            String(input).includes("/personnel/employees/pilot-1/photo") &&
            init?.method === "PUT",
    );
    expect((upload_call?.[1]?.body as FormData | undefined)?.get("photo")).toBe(
        photo,
    );
});

it.each([
    [["Inventory"]],
    [["Availability"]],
    [["Personnel"]],
    [["Dashboard"]],
    [[]],
])(
    "shows the shared Directory with basic detail links for every employee: %j",
    async (features) => {
        const fetch_employees = mount(
            "/personnel",
            "directory-viewer",
            "Staff",
            features,
            "pilot-1",
        );
        const table = within(
            await screen.findByRole("table", { name: "Personnel directory" }),
        );
        expect(
            table.getByRole("row", { name: /Demo Pilot/ }),
        ).toBeInTheDocument();
        expect(
            table.getByRole("row", { name: /Demo Technician/ }),
        ).toBeInTheDocument();
        expect(
            table.getByRole("link", { name: "View Demo Pilot" }),
        ).toBeInTheDocument();
        expect(
            table.getByRole("link", { name: "View Demo Technician" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: "Add personnel" }),
        ).not.toBeInTheDocument();
        expect(fetch_employees).toHaveBeenCalledWith(
            expect.stringContaining("/personnel/directory"),
            expect.anything(),
        );
        expect(fetch_employees).not.toHaveBeenCalledWith(
            expect.stringContaining("/personnel/employees"),
            expect.anything(),
        );
    },
);

it("shows only the signed-in employee in Availability for non-admins", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "availability-recorder",
        "Records Staff",
        ["Availability"],
        "pilot-1",
    );
    const register = within(
        await screen.findByRole("table", { name: "Personnel availability" }),
    );
    expect(
        register.getByRole("row", { name: /Demo Pilot/ }),
    ).toBeInTheDocument();
    expect(
        register.queryByRole("row", { name: /Demo Technician/ }),
    ).not.toBeInTheDocument();
    expect(register.getAllByRole("row")).toHaveLength(2);
    expect(
        screen.getByRole("heading", { name: /My availability/ }),
    ).toBeInTheDocument();
    expect(fetch_employees).toHaveBeenCalledWith(
        expect.stringContaining("/personnel/recordable-staff"),
        expect.anything(),
    );
    expect(fetch_employees).not.toHaveBeenCalledWith(
        expect.stringContaining("/personnel/employees"),
        expect.anything(),
    );
    expect(
        screen.getByRole("button", { name: "Record availability" }),
    ).toBeEnabled();
    expect(screen.getByRole("link", { name: "Directory" })).toHaveAttribute(
        "href",
        "/personnel",
    );
    const person = userEvent.setup();
    await person.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    const personnel = dialog.getByRole("combobox", { name: /Personnel/ });
    expect(personnel).toHaveValue("pilot-1");
    expect(personnel).toBeDisabled();
    expect(
        within(personnel).queryByRole("option", { name: "Demo Technician" }),
    ).not.toBeInTheDocument();
    expect(
        dialog.queryByRole("option", { name: "Not recorded" }),
    ).not.toBeInTheDocument();
    expect(
        register.queryByRole("columnheader", { name: "Actions" }),
    ).not.toBeInTheDocument();
    await person.selectOptions(
        dialog.getByRole("combobox", { name: /Availability/ }),
        "Unavailable",
    );
    await person.click(
        dialog.getByRole("button", { name: "Save availability" }),
    );
    await waitFor(() =>
        expect(
            register.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Unavailable"),
    );
    const create = fetch_employees.mock.calls.find(
        ([input, init]) =>
            String(input).includes("/personnel/availability") &&
            init?.method === "POST",
    );
    expect(JSON.parse(String(create?.[1]?.body))).toMatchObject({
        emp_UUID: "pilot-1",
        status: "Unavailable",
    });
    await person.click(screen.getByRole("link", { name: "Directory" }));
    const directory = within(
        await screen.findByRole("table", { name: "Personnel directory" }),
    );
    expect(
        directory.getByRole("row", { name: /Demo Technician/ }),
    ).toBeInTheDocument();
    await waitFor(() =>
        expect(
            directory.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Unavailable"),
    );
});

it("redirects staff without Availability permission from the recording tab", async () => {
    mount(
        "/personnel/availability",
        "inventory-availability-direct",
        "Inventory Officer",
        ["Inventory"],
    );
    // The recording page is closed, while the directory remains available.
    expect(
        screen.queryByRole("button", { name: "Record availability" }),
    ).not.toBeInTheDocument();
    expect(
        await screen.findByRole("table", { name: "Personnel directory" }),
    ).toBeInTheDocument();
});

it("rejects private Personnel URLs for staff with directory-only access", async () => {
    mount(
        "/personnel/pilot-1/documents",
        "inventory-direct",
        "Inventory Officer",
        ["Inventory"],
    );
    expect(await screen.findByText("Access denied")).toBeInTheDocument();
});

it("blocks direct edit routes for read-only personnel viewers", async () => {
    mount("/personnel/tech-1/edit", "viewer-direct", "Mechanic");
    expect(await screen.findByText("Access denied")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("adds and edits previews over the correct background without writing to the API", async () => {
    const fetch_employees = mount("/personnel", "admin-preview");
    const user = userEvent.setup();
    await screen.findByRole("link", { name: "Add personnel" });
    await user.click(
        screen.getByRole("link", { name: "View Demo Technician" }),
    );
    expect(
        screen.queryByRole("link", { name: "Flight Hours" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Edit personnel" }));
    const edit = within(
        screen.getByRole("dialog", { name: "Edit personnel record" }),
    );
    expect(edit.getByLabelText(/Full name/)).toHaveValue("Demo Technician");
    const department = edit.getByRole("combobox", { name: /Department/ });
    expect(department).toHaveValue("Aircraft Maintenance Technician");
    expect(
        within(department).getAllByRole("option", {
            name: "Aircraft Maintenance Technician",
        }),
    ).toHaveLength(1);
    expect(
        within(department).queryByRole("option", { name: "Maintenance" }),
    ).not.toBeInTheDocument();
    expect(edit.getByRole("combobox", { name: /Position/ })).toHaveValue(
        "Technician",
    );
    expect(edit.getByLabelText("Work email")).toHaveValue(
        "technician@example.test",
    );
    await user.clear(edit.getByLabelText(/Full name/));
    await user.type(edit.getByLabelText(/Full name/), "Updated Technician");
    await user.click(edit.getByRole("button", { name: "Save personnel" }));
    expect(
        screen.getByRole("heading", { name: "Updated Technician" }),
    ).toBeInTheDocument();

    await user.click(
        within(
            screen.getByRole("navigation", { name: "Breadcrumb" }),
        ).getByRole("link", {
            name: "Personnel",
        }),
    );
    await user.click(screen.getByRole("link", { name: "Add personnel" }));
    const add = within(
        screen.getByRole("dialog", { name: "Add personnel record" }),
    );
    await user.click(add.getByRole("button", { name: "Save personnel" }));
    expect(add.getByText("Enter the full name.")).toBeInTheDocument();
    await user.type(add.getByLabelText(/Full name/), "New Staff");
    await user.type(add.getByLabelText(/Employee ID/), "emp-02");
    await user.selectOptions(
        add.getByLabelText(/Position/),
        "Chief Aircraft Mechanic",
    );
    await user.selectOptions(
        add.getByLabelText(/Department/),
        "Aircraft Maintenance Technician",
    );
    await user.selectOptions(add.getByLabelText(/Employment status/), "Active");
    await user.click(add.getByRole("button", { name: "Save personnel" }));
    expect(
        add.getByText("This employee ID is already in use."),
    ).toBeInTheDocument();
    await user.clear(add.getByLabelText(/Employee ID/));
    await user.type(add.getByLabelText(/Employee ID/), "EMP-03");
    await user.click(add.getByRole("button", { name: "Save personnel" }));
    expect(
        screen.getByRole("heading", { name: "New Staff" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetch_employees).toHaveBeenCalledTimes(1);
    expect(fetch_employees).toHaveBeenCalledWith(
        expect.stringContaining("/personnel/employees"),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
});

it("shows a saved availability record on the matching live personnel profile", async () => {
    mount("/personnel/availability", "availability-admin", "Administrator", [
        "Personnel",
        "Availability",
        "User Accounts",
    ]);
    const user = userEvent.setup();
    const register = within(
        await screen.findByRole("table", { name: "Personnel availability" }),
    );
    expect(
        within(register.getByRole("row", { name: /Demo Pilot/ })).getByText(
            "Not recorded",
        ),
    ).toBeInTheDocument();
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    await user.selectOptions(
        dialog.getByRole("combobox", { name: /Personnel/ }),
        "pilot-1",
    );
    await user.selectOptions(
        dialog.getByRole("combobox", { name: /Availability/ }),
        "Unavailable",
    );
    await user.click(dialog.getByRole("button", { name: "Save availability" }));
    await waitFor(() =>
        expect(
            within(register.getByRole("row", { name: /Demo Pilot/ })).getByText(
                "Unavailable",
            ),
        ).toBeInTheDocument(),
    );

    await user.click(screen.getByRole("link", { name: "Directory" }));
    await user.click(
        await screen.findByRole("link", { name: "View Demo Pilot" }),
    );
    expect(screen.getByText("Last recorded availability")).toBeInTheDocument();
    expect(await screen.findByText("Unavailable")).toBeInTheDocument();
});

it("filters personnel documents and shows the browser-session save and dismissal states", async () => {
    const fetch_employees = mount("/personnel/pilot-1", "documents-admin");
    const user = userEvent.setup();
    const create_file_url = vi.fn(() => "blob:credentials");
    const revoke_file_url = vi.fn();
    vi.stubGlobal(
        "URL",
        class extends URL {
            static createObjectURL = create_file_url;
            static revokeObjectURL = revoke_file_url;
        },
    );

    await user.click(await screen.findByRole("link", { name: "Documents" }));
    expect(screen.getByText("Pilot license")).toBeInTheDocument();
    expect(screen.getByText("No file")).toBeInTheDocument();
    expect(screen.getByText("Current")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Training" }));
    expect(screen.queryByText("Pilot license")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add document" }));
    const dialog = within(
        screen.getByRole("dialog", { name: "Add personnel document" }),
    );
    expect(dialog.getByLabelText(/Document type/)).toHaveValue("Training");
    await user.type(
        dialog.getByLabelText(/Document name/),
        "Safety training certificate",
    );
    await user.type(dialog.getByLabelText("Issue date"), "2090-06-15");
    await user.type(dialog.getByLabelText("Expiry date"), "2090-06-01");
    await user.click(dialog.getByRole("button", { name: "Save" }));
    expect(
        dialog.getByText("Expiry date must be on or after the issue date."),
    ).toBeInTheDocument();

    await user.clear(dialog.getByLabelText("Expiry date"));
    await user.type(dialog.getByLabelText("Expiry date"), "2091-06-15");
    const file = new File(["certificate"], "training.pdf", {
        type: "application/pdf",
    });
    await user.upload(dialog.getByLabelText("Credential file"), file);
    await user.click(dialog.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("Document saved")).toBeInTheDocument();
    expect(
        screen.getByRole("link", {
            name: "View file for Safety training certificate",
        }),
    ).toHaveAttribute("href", "blob:credentials");
    expect(create_file_url).toHaveBeenCalledWith(file);
    expect(screen.getByText("Valid")).toBeInTheDocument();

    const notification = screen.getByText("Document saved").closest("li")!;
    fireEvent.click(
        within(notification).getByRole("button", { name: "Close toast" }),
    );
    await waitFor(() =>
        expect(screen.queryByText("Document saved")).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("link", { name: "Licenses" }));
    expect(revoke_file_url).toHaveBeenCalledWith("blob:credentials");
    expect(
        screen.queryByText("Safety training certificate"),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "All documents" }));
    expect(screen.getByText("Safety training certificate")).toBeInTheDocument();
    expect(fetch_employees).toHaveBeenCalledTimes(1);
});

it.each([
    "/personnel/pilot-1/documents",
    "/personnel/pilot-1/edit",
    "/personnel/new",
])(
    "blocks private Personnel navigation for non-admin Personnel viewers: %s",
    async (path) => {
        const fetch_employees = mount(
            path,
            "quality-private",
            "Quality Manager",
            ["Personnel"],
        );
        expect(await screen.findByText("Access denied")).toBeInTheDocument();
        expect(fetch_employees).not.toHaveBeenCalled();
    },
);

it("opens the signed-in employee's own Directory details read-only", async () => {
    const fetch_employees = mount(
        "/personnel",
        "own-record",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    await userEvent.click(
        await screen.findByRole("link", { name: "View Demo Pilot" }),
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Pilot" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Documents" })).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Edit personnel" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByLabelText("Choose personnel photo"),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Licenses" }));
    expect(screen.getByText("P-100")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Training" }));
    expect(screen.getByText("Safety training")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Medical" }));
    expect(screen.getByText("Class 1")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Documents" }));
    await waitFor(() =>
        expect(fetch_employees).toHaveBeenCalledWith(
            expect.stringContaining("/personnel/record-view/pilot-1/documents"),
            expect.anything(),
        ),
    );
    expect(
        screen.queryByRole("button", { name: "Add document" }),
    ).not.toBeInTheDocument();
});

it("shows only basic work details and availability for another employee", async () => {
    const fetch_employees = mount(
        "/personnel/tech-1?tab=medical",
        "other-record",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Technician" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Assigned base")).toBeInTheDocument();
    expect(screen.getByText("Personnel category")).toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "Availability" }),
    ).toBeInTheDocument();
    for (const name of [
        "Licenses",
        "Training",
        "Medical",
        "Competency",
        "Flight Hours",
        "Documents",
        "Edit personnel",
    ]) {
        expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByText("Date of birth")).not.toBeInTheDocument();
    expect(screen.queryByText("Contact number")).not.toBeInTheDocument();
    expect(fetch_employees).toHaveBeenCalledWith(
        expect.stringContaining("/personnel/record-view/tech-1"),
        expect.anything(),
    );
    expect(fetch_employees).not.toHaveBeenCalledWith(
        expect.stringContaining("/personnel/employees"),
        expect.anything(),
    );
});

it("shows professional qualifications without private details to the Quality Manager", async () => {
    mount(
        "/personnel/pilot-1",
        "professional-view",
        "Quality Manager",
        ["Personnel"],
        "staff-1",
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Pilot" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Licenses" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Training" })).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Medical" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Documents" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Edit personnel" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Date of birth")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Licenses" }));
    expect(screen.getByText("P-100")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Training" }));
    expect(screen.getByText("Safety training")).toBeInTheDocument();
});

it("updates the matching availability record for a different date", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "availability-date-update",
        "Accountable Manager",
        ["Availability"],
        "pilot-1",
    );
    const person = userEvent.setup();
    await screen.findByRole("table", { name: "Personnel availability" });
    const date = "2090-06-15";
    await person.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    let dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    expect(dialog.getByRole("combobox", { name: /Personnel/ })).toBeDisabled();
    fireEvent.change(dialog.getByLabelText(/Date/), {
        target: { value: date },
    });
    await person.selectOptions(
        dialog.getByRole("combobox", { name: /Availability/ }),
        "Available",
    );
    await person.click(
        dialog.getByRole("button", { name: "Save availability" }),
    );
    await waitFor(() =>
        expect(
            screen.queryByRole("dialog", { name: "Record availability" }),
        ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
        expect(
            screen.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Available"),
    );

    fireEvent.change(screen.getByLabelText("Date"), {
        target: { value: "2090-06-16" },
    });
    expect(screen.getByRole("row", { name: /Demo Pilot/ })).toHaveTextContent(
        "Not recorded",
    );
    await person.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    fireEvent.change(dialog.getByLabelText(/Date/), {
        target: { value: date },
    });
    await person.selectOptions(
        dialog.getByRole("combobox", { name: /Availability/ }),
        "Unavailable",
    );
    await person.click(
        dialog.getByRole("button", { name: "Save availability" }),
    );
    await waitFor(() =>
        expect(
            screen.queryByRole("dialog", { name: "Record availability" }),
        ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
        expect(
            screen.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Unavailable"),
    );
    const mutations = fetch_employees.mock.calls.filter(
        ([input, init]) =>
            String(input).includes("/personnel/availability") &&
            ["POST", "PATCH"].includes(init?.method ?? ""),
    );
    expect(mutations.map(([, init]) => init?.method)).toEqual([
        "POST",
        "PATCH",
    ]);
    expect(String(mutations[1][0])).toContain(
        "/personnel/availability/availability-1",
    );
    expect(JSON.parse(String(mutations[1][1]?.body))).toMatchObject({
        status: "Unavailable",
    });
});

it("refreshes staff availability for the administrator when the window regains focus", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "availability-observer",
        "Administrator",
        ["Personnel", "Availability", "User Accounts"],
        "pilot-1",
    );
    await screen.findByRole("table", { name: "Personnel availability" });
    const date = (screen.getByLabelText("Date") as HTMLInputElement).value;
    expect(
        screen.getByRole("row", { name: /Demo Technician/ }),
    ).toHaveTextContent("Not recorded");
    const original = fetch_employees.getMockImplementation()!;
    fetch_employees.mockImplementation(async (input, init) => {
        if (
            String(input).includes("/personnel/availability") &&
            (!init?.method || init.method === "GET")
        ) {
            return Response.json(
                [
                    {
                        availability_UUID: "external-availability",
                        emp_UUID: "tech-1",
                        date,
                        status: "Unavailable",
                        notes: null,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                    },
                ],
                { headers: { "X-Total-Count": "1" } },
            );
        }
        return original(input, init);
    });
    const visibility = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("visible");
    try {
        fireEvent.focus(window);
        await waitFor(() =>
            expect(
                screen.getByRole("row", { name: /Demo Technician/ }),
            ).toHaveTextContent("Unavailable"),
        );
    } finally {
        visibility.mockRestore();
    }
});

it("refreshes personal availability for a non-admin when the window regains focus", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "availability-own-observer",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    await screen.findByRole("table", { name: "Personnel availability" });
    const date = (screen.getByLabelText("Date") as HTMLInputElement).value;
    expect(screen.getByRole("row", { name: /Demo Pilot/ })).toHaveTextContent(
        "Not recorded",
    );
    const original = fetch_employees.getMockImplementation()!;
    fetch_employees.mockImplementation(async (input, init) => {
        if (
            String(input).includes("/personnel/availability") &&
            (!init?.method || init.method === "GET")
        ) {
            return Response.json(
                [
                    {
                        availability_UUID: "external-availability",
                        emp_UUID: "pilot-1",
                        date,
                        status: "Unavailable",
                        notes: null,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                    },
                ],
                { headers: { "X-Total-Count": "1" } },
            );
        }
        return original(input, init);
    });
    const visibility = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("visible");
    try {
        fireEvent.focus(window);
        await waitFor(() =>
            expect(
                screen.getByRole("row", { name: /Demo Pilot/ }),
            ).toHaveTextContent("Unavailable"),
        );
    } finally {
        visibility.mockRestore();
    }
});

it("keeps the availability form open after a failed save and allows retry", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "availability-save-error",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    const person = userEvent.setup();
    await screen.findByRole("table", { name: "Personnel availability" });
    const original = fetch_employees.getMockImplementation()!;
    let reject = true;
    fetch_employees.mockImplementation(async (input, init) => {
        if (
            reject &&
            String(input).includes("/personnel/availability") &&
            init?.method === "POST"
        ) {
            reject = false;
            return Response.json(
                { message: "Unable to save availability" },
                { status: 500 },
            );
        }
        return original(input, init);
    });
    await person.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    await person.selectOptions(
        dialog.getByRole("combobox", { name: /Availability/ }),
        "Unavailable",
    );
    await person.click(
        dialog.getByRole("button", { name: "Save availability" }),
    );
    expect(
        await screen.findByText("Unable to save availability"),
    ).toBeInTheDocument();
    expect(dialog.getByRole("combobox", { name: /Availability/ })).toHaveValue(
        "Unavailable",
    );
    expect(screen.getByRole("row", { name: /Demo Pilot/ })).toHaveTextContent(
        "Not recorded",
    );
    await waitFor(() =>
        expect(
            dialog.getByRole("button", { name: "Save availability" }),
        ).toBeEnabled(),
    );
    await person.click(
        dialog.getByRole("button", { name: "Save availability" }),
    );
    await waitFor(() =>
        expect(
            screen.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Unavailable"),
    );
});

it("shows availability retrieval errors and recovers on retry", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "availability-list-error",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    await screen.findByRole("table", { name: "Personnel availability" });
    const original = fetch_employees.getMockImplementation()!;
    let reject = true;
    fetch_employees.mockImplementation(async (input, init) => {
        if (
            reject &&
            String(input).includes("/personnel/availability") &&
            (!init?.method || init.method === "GET")
        ) {
            reject = false;
            return Response.json(
                { message: "Availability unavailable" },
                { status: 500 },
            );
        }
        return original(input, init);
    });
    await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Refresh availability" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Failed to load availability");
    expect(
        screen.getByRole("button", { name: "Record availability" }),
    ).toBeDisabled();
    await userEvent
        .setup()
        .click(within(alert).getByRole("button", { name: "Retry" }));
    await screen.findByRole("table", { name: "Personnel availability" });
    expect(
        screen.getByRole("button", { name: "Record availability" }),
    ).toBeEnabled();
});

// Real active sessions receive Availability from the backend regardless of position.
it.each([
    ["Inventory Officer", ["Dashboard", "Inventory", "Availability"]],
    ["Chief Aircraft Mechanic", ["Dashboard", "Maintenance", "Availability"]],
    ["Quality Manager", ["Dashboard", "Personnel", "Availability"]],
    ["Accountable Manager", ["Dashboard", "Aircraft", "Availability"]],
    ["First Officer", ["Dashboard", "Logbook", "Availability"]],
    ["Other staff", ["Availability"]],
    ["Account administrator", ["User Accounts", "Availability"]],
] as const)(
    "shows personal Availability for %s",
    async (position, features) => {
        mount(
            "/personnel",
            "universal-availability",
            position,
            [...features],
            "pilot-1",
        );
        await screen.findByRole("table", { name: "Personnel directory" });
        await userEvent.click(
            screen.getByRole("link", { name: "Availability" }),
        );
        const table = within(
            await screen.findByRole("table", {
                name: "Personnel availability",
            }),
        );
        expect(
            table.getByRole("row", { name: /Demo Pilot/ }),
        ).toBeInTheDocument();
        expect(
            table.queryByRole("row", { name: /Demo Technician/ }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: /My availability/ }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Record availability" }),
        ).toBeEnabled();
        expect(
            screen.queryByRole("button", { name: /Clear availability/ }),
        ).not.toBeInTheDocument();
    },
);
