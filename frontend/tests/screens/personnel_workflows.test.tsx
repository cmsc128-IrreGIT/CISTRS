import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation, MemoryRouter, Route, Routes } from "react-router";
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

function PersonnelRouteProbe() {
    const location = useLocation();
    return (
        <span hidden data-testid="personnel-route-location">
            {location.pathname + location.search + location.hash}
        </span>
    );
}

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
                    photo: employee.photo ?? null,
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
            <PersonnelRouteProbe />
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
    expect(
        within(
            screen.getByRole("table", { name: "Personnel directory" }),
        ).getByRole("columnheader", { name: "Availability" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Captain" })).toBeInTheDocument();
    await select_personnel_test_option(
        user,
        screen.getByLabelText("Department"),
        "Pilot",
    );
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
        expect(
            table.queryByRole("columnheader", { name: "Availability" }),
        ).not.toBeInTheDocument();
        expect(table.queryByText("Access restricted")).not.toBeInTheDocument();
        expect(table.getAllByRole("columnheader")).toHaveLength(4);
        expect(
            fetch_employees.mock.calls.some(([input]) =>
                /\/personnel\/(availability|recordable-staff)(?:[/?]|$)/.test(
                    String(input),
                ),
            ),
        ).toBe(false);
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
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    const record = within(await find_personal_record());
    expect(record.getByText("Demo Pilot")).toBeInTheDocument();
    expect(record.queryByText("Demo Technician")).not.toBeInTheDocument();
    expect(
        screen.queryByRole("table", { name: "Personnel availability" }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("heading", { name: "My availability" }),
    ).toBeInTheDocument();
    expect(fetch_employees).toHaveBeenCalledWith(
        expect.stringContaining("/personnel/recordable-staff"),
        expect.anything(),
    );
    expect(fetch_employees).not.toHaveBeenCalledWith(
        expect.stringContaining("/personnel/employees"),
        expect.anything(),
    );
    const user = userEvent.setup();
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    expect(dialog.getByRole("textbox", { name: /Personnel/ })).toHaveValue(
        "Demo Pilot",
    );
    expect(dialog.getByRole("textbox", { name: /Personnel/ })).toHaveAttribute(
        "readonly",
    );
    expect(
        dialog.queryByRole("option", { name: "Not recorded" }),
    ).not.toBeInTheDocument();
    await user.click(dialog.getByRole("combobox", { name: /Availability/ }));
    await user.click(dialog.getByRole("option", { name: "Unavailable" }));
    await user.click(dialog.getByRole("button", { name: "Save availability" }));
    await waitFor(() =>
        expect(personal_record()).toHaveTextContent("Unavailable"),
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
    await user.click(screen.getByRole("link", { name: "Directory" }));
    const directory = within(
        await screen.findByRole("table", { name: "Personnel directory" }),
    );
    expect(
        directory.getByRole("row", { name: /Demo Technician/ }),
    ).toBeInTheDocument();
    expect(
        directory.getByRole("columnheader", { name: "Availability" }),
    ).toBeInTheDocument();
    await waitFor(() =>
        expect(
            directory.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Unavailable"),
    );
});

it.each(["/personnel/availability", "/personnel?tab=availability"])(
    "redirects nonpilots with baseline Availability from %s without requesting restricted records",
    async (path) => {
        const fetch_employees = mount(
            path,
            "inventory-availability-direct",
            "Inventory Officer",
            ["Inventory", "Availability"],
        );
        expect(
            await screen.findByRole("table", { name: "Personnel directory" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Record availability" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByTestId("personnel-route-location"),
        ).toHaveTextContent(/^\/personnel$/);
        expect(
            fetch_employees.mock.calls.some(([input]) =>
                /\/personnel\/(availability|recordable-staff)(?:[/?]|$)/.test(
                    String(input),
                ),
            ),
        ).toBe(false);
    },
);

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

async function choose_personnel_option(
    user: ReturnType<typeof userEvent.setup>,
    control: HTMLElement,
    value: string,
) {
    await user.click(control);
    const list = screen.getByRole("listbox");
    const option = within(list)
        .getAllByRole("option")
        .find((item) => item.getAttribute("data-value") === value);
    expect(option).toBeDefined();
    await user.click(option!);
    expect(control).toHaveAttribute("data-value", value);
}

async function choose_personnel_date(
    user: ReturnType<typeof userEvent.setup>,
    control: HTMLElement,
    date: string,
) {
    await user.click(control);
    const calendar = within(
        screen.getByRole("dialog", { name: "Choose date" }),
    );
    await user.click(calendar.getByRole("button", { name: "Calendar month" }));
    const picker = within(
        calendar.getByRole("group", { name: "Choose month and year" }),
    );
    fireEvent.change(picker.getByLabelText("Calendar year"), {
        target: { value: date.slice(0, 4) },
    });
    const month = new Intl.DateTimeFormat("en-US", {
        month: "long",
        timeZone: "UTC",
    }).format(new Date(`${date.slice(0, 7)}-01T00:00:00Z`));
    await user.click(picker.getByRole("button", { name: month }));
    await user.click(calendar.getByRole("button", { name: date }));
    expect(control).toHaveAttribute("data-date", date);
}
it("adds and edits live personnel records through the review workflow", async () => {
    const fetch_employees = mount("/personnel", "admin-live-editor");
    const fallback = fetch_employees.getMockImplementation()!;
    const position_id = "83000000-0000-4000-8000-000000000003";
    const existing_id = employees[1].emp_number;
    const generated_id = "SA-0003";
    const updated_email = "updated@example.test";
    const updated_phone = "+639171234567";
    const lookups = {
        departments: ["Aircraft Maintenance Technician", "Maintenance"],
        positions: [
            {
                position_UUID: position_id,
                position_name: "Technician",
                default_department: "Maintenance",
                default_personnel_category_UUID: "category-1",
            },
        ],
        bases: [{ base_UUID: "base-1", base_name: "Main base" }],
        employment_statuses: [
            { emp_status_UUID: "status-1", status_name: "Active" },
        ],
        personnel_categories: [
            {
                personnel_category_UUID: "category-1",
                category_name: "Aircraft Maintenance Technician",
            },
        ],
    };
    fetch_employees.mockImplementation(async (input, init) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (path.endsWith("/lookups")) return Response.json(lookups);
        if (
            path.endsWith("/personnel/employees/tech-1") &&
            init?.method === "PATCH"
        ) {
            const body = JSON.parse(String(init.body));
            return Response.json({
                ...employees[1],
                ...body,
                emp_number: existing_id,
                contacts: [
                    {
                        contact: {
                            contact_type: "Email",
                            contact_value: body.work_email,
                        },
                    },
                    {
                        contact: {
                            contact_type: "Phone",
                            contact_value: body.contact_number,
                        },
                    },
                ],
            });
        }
        if (path.endsWith("/personnel/employees") && init?.method === "POST") {
            return Response.json(
                {
                    ...JSON.parse(String(init.body)),
                    emp_UUID: "new-staff",
                    emp_number: generated_id,
                    position: { position_name: "Technician" },
                    employment_status: { status_name: "Active" },
                },
                { status: 201 },
            );
        }
        return fallback(input, init);
    });
    const user = userEvent.setup();
    await user.click(
        await screen.findByRole("link", { name: "View Demo Technician" }),
    );
    expect(
        screen.queryByRole("link", { name: "Flight Hours" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Edit personnel" }));
    const edit = within(
        await screen.findByRole("dialog", { name: "Edit personnel record" }),
    );
    const first = await edit.findByLabelText(/First name/);
    expect(first).toHaveValue("Demo");
    await user.clear(first);
    await user.type(first, "Updated");
    await choose_personnel_date(
        user,
        edit.getByLabelText(/Date of birth/),
        "1990-01-01",
    );
    await choose_personnel_option(user, edit.getByLabelText(/^Sex/), "Male");
    await user.click(edit.getByRole("button", { name: "Next" }));
    expect(edit.getByLabelText(/Work email/)).toHaveValue(
        "technician@example.test",
    );
    const workEmail = edit.getByLabelText(/Work email/);
    const contactNumber = edit.getByLabelText(/Contact number/);
    expect(workEmail).toBeEnabled();
    expect(contactNumber).toBeEnabled();
    await user.clear(workEmail);
    await user.type(workEmail, updated_email);
    await user.clear(contactNumber);
    await user.type(contactNumber, updated_phone);
    async function fillWork(
        dialog: ReturnType<typeof within>,
        expectedId: string,
    ) {
        const employeeId = dialog.getByLabelText(/Employee ID/);
        expect(employeeId).toHaveAttribute("readonly");
        expect(employeeId).toHaveValue(expectedId);
        await choose_personnel_option(
            user,
            dialog.getByLabelText(/^Position/),
            position_id,
        );
        if (expectedId === existing_id) {
            await choose_personnel_option(
                user,
                dialog.getByLabelText(/Department/),
                "department:Aircraft Maintenance Technician",
            );
        }
        await choose_personnel_option(
            user,
            dialog.getByLabelText(/Employment status/),
            "status-1",
        );
        await choose_personnel_option(
            user,
            dialog.getByLabelText(/Assigned base/),
            "base-1",
        );
        if (expectedId === existing_id) {
            await choose_personnel_option(
                user,
                dialog.getByLabelText(/Personnel category/),
                "category-1",
            );
        }
        await choose_personnel_date(
            user,
            dialog.getByLabelText(/Date hired/),
            "2020-01-01",
        );
        await user.click(dialog.getByRole("button", { name: "Review entry" }));
    }
    await fillWork(edit, existing_id);
    expect(
        edit.getByRole("heading", { name: "Review personnel entry" }),
    ).toBeInTheDocument();
    expect(
        fetch_employees.mock.calls.some(([, init]) => init?.method === "PATCH"),
    ).toBe(false);
    await user.click(edit.getByRole("button", { name: "Save personnel" }));
    expect(
        await screen.findByRole("heading", { name: "Updated Technician" }),
    ).toBeInTheDocument();
    const update = fetch_employees.mock.calls.find(
        ([input, init]) =>
            String(input).endsWith("/personnel/employees/tech-1") &&
            init?.method === "PATCH",
    );
    const updateBody = JSON.parse(String(update?.[1]?.body));
    expect(updateBody).toMatchObject({
        f_name: "Updated",
        work_email: updated_email,
        contact_number: updated_phone,
    });
    expect(updateBody).not.toHaveProperty("emp_number");
    await user.click(
        within(
            screen.getByRole("navigation", { name: "Breadcrumb" }),
        ).getByRole("link", { name: "Personnel" }),
    );
    await user.click(
        await screen.findByRole("link", { name: "Add personnel" }),
    );
    const add = within(
        await screen.findByRole("dialog", { name: "Add personnel record" }),
    );
    await add.findByLabelText(/First name/);
    await user.click(add.getByRole("button", { name: "Next" }));
    expect(add.getByText("Enter the first name.")).toBeInTheDocument();
    await user.type(add.getByLabelText(/First name/), "New");
    await user.type(add.getByLabelText(/Last name/), "Staff");
    await choose_personnel_date(
        user,
        add.getByLabelText(/Date of birth/),
        "1995-01-01",
    );
    await choose_personnel_option(user, add.getByLabelText(/^Sex/), "Female");
    await user.click(add.getByRole("button", { name: "Next" }));
    await fillWork(add, "Auto-generated on save");
    expect(add.getByText("Auto-generated on save")).toBeInTheDocument();
    expect(
        fetch_employees.mock.calls.some(([, init]) => init?.method === "POST"),
    ).toBe(false);
    await user.click(add.getByRole("button", { name: "Save personnel" }));
    expect(
        await screen.findByRole("heading", { name: "New Staff" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const creates = fetch_employees.mock.calls.filter(
        ([input, init]) =>
            String(input).endsWith("/personnel/employees") &&
            init?.method === "POST",
    );
    expect(creates).toHaveLength(1);
    const createBody = JSON.parse(String(creates[0][1]?.body));
    expect(createBody).toMatchObject({
        f_name: "New",
        l_name: "Staff",
        department: "Maintenance",
        personnel_category_UUID: "category-1",
        work_email: null,
        contact_number: null,
    });
    expect(createBody).not.toHaveProperty("emp_number");
    expect(await screen.findAllByText(generated_id)).not.toHaveLength(0);
}, 30_000);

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
    await select_personnel_test_option(
        user,
        dialog.getByRole("combobox", { name: /Personnel/ }),
        "pilot-1",
    );
    await user.click(dialog.getByRole("combobox", { name: /Availability/ }));
    await user.click(dialog.getByRole("option", { name: "Unavailable" }));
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

it("filters personnel documents and persists an uploaded credential through the API", async () => {
    const fetch_employees = mount("/personnel/pilot-1", "admin-live-documents");
    const fallback = fetch_employees.getMockImplementation()!;
    const saved_documents: Record<string, unknown>[] = [];
    fetch_employees.mockImplementation(async (input, init) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (path.includes("/personnel/lookup/")) {
            return Response.json([
                { id: "lookup-1", name: "Example qualification" },
            ]);
        }
        if (
            path.endsWith("/personnel/documents/upload") &&
            init?.method === "POST"
        ) {
            const data = init.body as FormData;
            const saved = {
                document_UUID: "document-1",
                emp_UUID: data.get("emp_UUID"),
                kind: data.get("kind"),
                name: data.get("name"),
                reference: data.get("reference"),
                date_issued: data.get("date_issued"),
                expiry_date: data.get("expiry_date"),
                renewal_date: null,
                file_path: "/api/personnel/documents/file/training.pdf",
                remarks: null,
            };
            saved_documents.push(saved);
            return Response.json(saved, { status: 201 });
        }
        if (path.endsWith("/personnel/documents"))
            return Response.json(saved_documents, {
                headers: { "X-Total-Count": String(saved_documents.length) },
            });
        return fallback(input, init);
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("link", { name: "Documents" }));
    expect(await screen.findByText("Pilot license")).toBeInTheDocument();
    expect(screen.getByText("No file")).toBeInTheDocument();
    expect(screen.getByText("Current")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Training" }));
    expect(screen.queryByText("Pilot license")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add document" }));
    let dialog = within(
        await screen.findByRole("dialog", { name: "Add personnel document" }),
    );
    await dialog.findByLabelText(/Document name/);
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(saved_documents).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Add document" }));
    dialog = within(
        await screen.findByRole("dialog", { name: "Add personnel document" }),
    );
    await user.type(
        await dialog.findByLabelText(/Document name/),
        "Safety training certificate",
    );
    await choose_personnel_option(
        user,
        dialog.getByLabelText(/Training type/),
        "lookup-1",
    );
    await choose_personnel_option(
        user,
        dialog.getByLabelText(/Training provider/),
        "lookup-1",
    );
    await user.type(dialog.getByLabelText(/Certificate number/), "TR-100");
    await user.click(dialog.getByRole("button", { name: "Next" }));
    expect(
        dialog.getByRole("heading", { name: "Validity & attachment" }),
    ).toBeInTheDocument();
    await choose_personnel_date(
        user,
        dialog.getByLabelText(/Date completed/),
        "2090-06-15",
    );
    await choose_personnel_date(
        user,
        dialog.getByLabelText(/Issue date/),
        "2090-06-15",
    );
    await choose_personnel_date(
        user,
        dialog.getByLabelText(/Expiry date/),
        "2090-06-01",
    );
    await user.click(dialog.getByRole("button", { name: "Review entry" }));
    expect(
        dialog.getByText("Expiry date must be on or after the issue date."),
    ).toBeInTheDocument();
    expect(saved_documents).toHaveLength(0);
    await choose_personnel_date(
        user,
        dialog.getByLabelText(/Expiry date/),
        "2091-06-15",
    );
    const file = new File(["certificate"], "training.pdf", {
        type: "application/pdf",
    });
    await user.upload(dialog.getByLabelText(/Credential file/), file);
    await user.click(dialog.getByRole("button", { name: "Review entry" }));
    expect(
        dialog.getByRole("heading", { name: "Review document entry" }),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "Save document" }));
    expect(
        await screen.findByText("Safety training certificate"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("Document saved")).toBeInTheDocument();
    const row = within(
        screen.getByRole("row", { name: /Safety training certificate/ }),
    );
    expect(row.getByRole("button", { name: "View file" })).toBeInTheDocument();
    expect(row.getByText("Valid")).toBeInTheDocument();
    const upload = fetch_employees.mock.calls.find(
        ([input, init]) =>
            String(input).endsWith("/personnel/documents/upload") &&
            init?.method === "POST",
    );
    const data = upload?.[1]?.body as FormData;
    expect(data.get("emp_UUID")).toBe("pilot-1");
    expect(data.get("kind")).toBe("Training");
    expect(data.get("file")).toBeInstanceOf(File);
    expect((data.get("file") as File).name).toBe("training.pdf");
    await user.click(screen.getByRole("link", { name: "Licenses" }));
    expect(
        screen.queryByText("Safety training certificate"),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "All documents" }));
    expect(screen.getByText("Safety training certificate")).toBeInTheDocument();
    expect(screen.getByText("Pilot license")).toBeInTheDocument();
    const notification = screen.getByText("Document saved").closest("li");
    if (notification) {
        fireEvent.click(
            within(notification).getByRole("button", { name: "Close toast" }),
        );
        await waitFor(() =>
            expect(
                screen.queryByText("Document saved"),
            ).not.toBeInTheDocument(),
        );
    }
}, 30_000);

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
    expect(
        screen.getByRole("link", { name: "All documents" }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("button", { name: "Request correction" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Documents" }),
    ).not.toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("link", { name: "All documents" }));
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

it("does not show another employee's availability to a pilot", async () => {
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
        screen.queryByRole("heading", { name: "Availability" }),
    ).not.toBeInTheDocument();
    for (const name of [
        "Licenses",
        "Training",
        "Medical",
        "Competency",
        "Flight Hours",
        "Documents",
        "All documents",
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
    const availability_reads = fetch_employees.mock.calls.filter(
        ([input, init]) =>
            String(input).includes("/personnel/availability") &&
            (!init?.method || init.method === "GET"),
    );
    expect(availability_reads.length).toBeGreaterThan(0);
    for (const [input] of availability_reads) {
        expect(
            new URL(String(input), "http://localhost").searchParams.get(
                "emp_UUID",
            ),
        ).toBe("pilot-1");
    }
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

it("records different personal dates independently and edits only the selected record", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "calendar-multiple-dates",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    const user = userEvent.setup();
    await find_personal_record();
    const dates = ["2090-06-15", "2090-06-16"];
    for (const [index, date] of dates.entries()) {
        select_personal_date(date);
        expect(personal_record()).toHaveTextContent("Not recorded");
        expect(
            screen.queryByRole("button", {
                name: /Change availability/,
            }),
        ).not.toBeInTheDocument();
        await user.click(
            screen.getByRole("button", { name: "Record availability" }),
        );
        const dialog = within(
            screen.getByRole("dialog", { name: "Record availability" }),
        );
        expect(dialog.getByRole("textbox", { name: /Personnel/ })).toHaveValue(
            "Demo Pilot",
        );
        expect(
            dialog.getByRole("textbox", { name: /Personnel/ }),
        ).toHaveAttribute("readonly");
        expect(dialog.getByLabelText(/Date/)).toHaveAttribute("readonly");
        expect(dialog.getByLabelText(/Date/)).toHaveValue(
            `${15 + index} Jun 2090`,
        );
        await user.click(
            dialog.getByRole("combobox", { name: /Availability/ }),
        );
        await user.click(
            dialog.getByRole("option", {
                name: index === 0 ? "Available" : "Unavailable",
            }),
        );
        await user.click(
            dialog.getByRole("button", { name: "Save availability" }),
        );
        await waitFor(() =>
            expect(
                screen.getByRole("button", {
                    name: "Change availability for Demo Pilot",
                }),
            ).toBeEnabled(),
        );
        expect(
            screen.queryByRole("button", { name: "Record availability" }),
        ).not.toBeInTheDocument();
    }
    select_personal_date(dates[0]);
    expect(personal_record()).toHaveTextContent("Available");
    await user.click(
        screen.getByRole("button", {
            name: "Change availability for Demo Pilot",
        }),
    );
    const edit = within(
        screen.getByRole("dialog", { name: "Change availability" }),
    );
    await user.click(edit.getByRole("combobox", { name: /Availability/ }));
    await user.click(edit.getByRole("option", { name: "Unavailable" }));
    await user.click(edit.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
        expect(personal_record()).toHaveTextContent("Unavailable"),
    );
    const mutations = fetch_employees.mock.calls.filter(
        ([input, init]) =>
            String(input).includes("/personnel/availability") &&
            ["POST", "PATCH"].includes(init?.method ?? ""),
    );
    expect(mutations.map(([, init]) => init?.method)).toEqual([
        "POST",
        "POST",
        "PATCH",
    ]);
    expect(
        mutations
            .slice(0, 2)
            .map(([, init]) => JSON.parse(String(init?.body)).date),
    ).toEqual(dates);
    expect(String(mutations[2][0])).toContain(
        "/personnel/availability/availability-1",
    );
    expect(JSON.parse(String(mutations[2][1]?.body))).not.toHaveProperty(
        "date",
    );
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
    const date = screen.getByLabelText("Date").getAttribute("data-date")!;
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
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
    await find_personal_record();
    const date = within(
        screen.getByRole("region", { name: "My availability calendar" }),
    )
        .getByRole("button", { pressed: true })
        .getAttribute("data-date")!;
    expect(personal_record()).toHaveTextContent("Not recorded");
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
            expect(personal_record()).toHaveTextContent("Unavailable"),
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
    const user = userEvent.setup();
    await find_personal_record();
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
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    await user.click(dialog.getByRole("combobox", { name: /Availability/ }));
    await user.click(dialog.getByRole("option", { name: "Unavailable" }));
    await user.click(dialog.getByRole("button", { name: "Save availability" }));
    expect(
        await screen.findByText("Unable to save availability"),
    ).toBeInTheDocument();
    expect(
        dialog.getByRole("combobox", { name: /Availability/ }),
    ).toHaveTextContent("Unavailable");
    expect(personal_record()).toHaveTextContent("Not recorded");
    await waitFor(() =>
        expect(
            dialog.getByRole("button", { name: "Save availability" }),
        ).toBeEnabled(),
    );
    await user.click(dialog.getByRole("button", { name: "Save availability" }));
    await waitFor(() =>
        expect(personal_record()).toHaveTextContent("Unavailable"),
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
    await find_personal_record();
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
    const visibility = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("visible");
    try {
        fireEvent.focus(window);
        const alert = await screen.findByRole("alert");
        expect(alert).toHaveTextContent("Failed to load availability");
        expect(
            screen.queryByRole("button", { name: "Record availability" }),
        ).not.toBeInTheDocument();
        await userEvent
            .setup()
            .click(within(alert).getByRole("button", { name: "Retry" }));
        await find_personal_record();
        expect(
            screen.getByRole("button", { name: "Record availability" }),
        ).toBeEnabled();
    } finally {
        visibility.mockRestore();
    }
});

// The baseline Availability feature is not sufficient without a pilot role.
it.each([
    ["First Officer", ["Dashboard", "Logbook", "Availability"]],
    ["Captain", ["Dashboard", "Logbook", "Availability"]],
] as const)(
    "shows personal Availability for %s",
    async (position, features) => {
        mount(
            "/personnel",
            "pilot-availability",
            position,
            [...features],
            "pilot-1",
        );
        await screen.findByRole("table", { name: "Personnel directory" });
        await userEvent.click(
            screen.getByRole("link", { name: /^(?:My )?Availability$/ }),
        );
        const record = within(await find_personal_record());
        expect(record.getByText("Demo Pilot")).toBeInTheDocument();
        expect(record.queryByText("Demo Technician")).not.toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "My availability" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Record availability" }),
        ).toBeEnabled();
        expect(
            screen.queryByRole("button", { name: /Clear availability/ }),
        ).not.toBeInTheDocument();
    },
);

it.each([
    ["Inventory Officer", ["Dashboard", "Inventory", "Availability"]],
    ["Chief Aircraft Mechanic", ["Dashboard", "Maintenance", "Availability"]],
    ["Quality Manager", ["Dashboard", "Personnel", "Availability"]],
    ["Accountable Manager", ["Dashboard", "Aircraft", "Availability"]],
    ["Other staff", ["Availability"]],
    ["Account administrator", ["User Accounts", "Availability"]],
] as const)(
    "does not show the Availability tab to nonpilot %s",
    async (role, features) => {
        mount(
            "/personnel",
            "restricted-availability",
            role,
            [...features],
            "pilot-1",
        );
        await screen.findByRole("table", { name: "Personnel directory" });
        expect(
            screen.queryByRole("link", { name: /^(?:My )?Availability$/ }),
        ).not.toBeInTheDocument();
    },
);

it.each(["Administrator", "First Officer"])(
    "marks only the signed-in employee in the Directory for %s",
    async (role) => {
        const admin = role === "Administrator";
        mount(
            "/personnel",
            "directory-own-label",
            role,
            admin ? ["Personnel", "User Accounts"] : ["Availability"],
            admin ? "tech-1" : "pilot-1",
        );
        const table = within(
            await screen.findByRole("table", { name: "Personnel directory" }),
        );
        const own = table.getByRole("row", {
            name: admin ? /Demo Technician/ : /Demo Pilot/,
        });
        const colleague = table.getByRole("row", {
            name: admin ? /Demo Pilot/ : /Demo Technician/,
        });
        expect(within(own).getByText("(You)")).toBeInTheDocument();
        expect(within(colleague).queryByText("(You)")).not.toBeInTheDocument();
        expect(table.getAllByText("(You)")).toHaveLength(1);
    },
);

it.each(["Administrator", "First Officer"])(
    "sorts Directory by surname and retains filtered order for %s",
    async (role) => {
        const personnel =
            await import("../../src/features/personnel/services/personnel_service");
        const { normalize_personnel } =
            await import("../../src/features/personnel/utils/personnel_records");
        const records = [
            normalize_personnel({
                emp_UUID: "pilot-1",
                emp_number: "SA-0001",
                f_name: "Aaron",
                l_name: "Santos",
                department: "Operations",
                position: "Captain",
            }),
            normalize_personnel({
                emp_UUID: "tech-1",
                emp_number: "SA-0002",
                f_name: "Zoe",
                l_name: "De la Cruz",
                department: "Maintenance",
                position: "Technician",
            }),
            normalize_personnel({
                emp_UUID: "staff-3",
                emp_number: "SA-0003",
                f_name: "Bea",
                l_name: "Bautista",
                department: "Operations",
                position: "Staff",
            }),
        ];
        const admin = role === "Administrator";
        const list = admin
            ? vi.spyOn(personnel, "list_personnel").mockResolvedValue(records)
            : vi
                  .spyOn(personnel, "list_staff_directory")
                  .mockResolvedValue(records);
        try {
            mount(
                "/personnel",
                "directory-sort",
                role,
                admin
                    ? ["Personnel", "User Accounts", "Availability"]
                    : ["Availability"],
                "pilot-1",
            );
            const user = userEvent.setup();
            const table = within(
                await screen.findByRole("table", {
                    name: "Personnel directory",
                }),
            );
            const names = () =>
                table
                    .getAllByRole("link", { name: /^View / })
                    .map((link) => link.getAttribute("aria-label"));
            expect(names()).toEqual([
                "View Bea Bautista",
                "View Zoe De la Cruz",
                "View Aaron Santos",
            ]);
            await user.click(
                table.getByRole("button", {
                    name: "Sort by last name (A to Z)",
                }),
            );
            expect(names()).toEqual([
                "View Aaron Santos",
                "View Zoe De la Cruz",
                "View Bea Bautista",
            ]);
            await select_personnel_test_option(
                user,
                screen.getByLabelText("Department"),
                "Operations",
            );
            expect(names()).toEqual(["View Aaron Santos", "View Bea Bautista"]);
            await user.click(
                table.getByRole("button", {
                    name: "Sort by last name (Z to A)",
                }),
            );
            expect(names()).toEqual(["View Bea Bautista", "View Aaron Santos"]);
        } finally {
            list.mockRestore();
        }
    },
);

it.each([
    {
        label: "own photo",
        target: "pilot-1",
        viewer: "pilot-1",
        role: "First Officer",
        features: ["Availability"],
        photo: true,
    },
    {
        label: "own record without a photo",
        target: "tech-1",
        viewer: "tech-1",
        role: "Chief Aircraft Mechanic",
        features: ["Availability"],
        photo: false,
    },
    {
        label: "colleague photo",
        target: "pilot-1",
        viewer: "tech-1",
        role: "Chief Aircraft Mechanic",
        features: ["Availability"],
        photo: true,
    },
    {
        label: "colleague without a photo",
        target: "tech-1",
        viewer: "pilot-1",
        role: "First Officer",
        features: ["Availability"],
        photo: false,
    },
    {
        label: "Quality Manager viewing a photo",
        target: "pilot-1",
        viewer: "staff-1",
        role: "Quality Manager",
        features: ["Personnel"],
        photo: true,
    },
])(
    "renders uploaded photos only in read-only personnel Overview: $label",
    async ({ target, viewer, role, features, photo }) => {
        mount(`/personnel/${target}`, "readonly-photo", role, features, viewer);
        await screen.findByRole("heading", {
            name: target === "pilot-1" ? "Demo Pilot" : "Demo Technician",
        });
        if (photo) {
            expect(
                screen.getByRole("img", { name: "Personnel photo" }),
            ).toHaveAttribute(
                "src",
                expect.stringContaining(
                    "/api/profile/photos/file/pilot.png?token=test-token",
                ),
            );
        } else {
            expect(
                screen.queryByRole("img", { name: "Personnel photo" }),
            ).not.toBeInTheDocument();
        }
        expect(
            screen.queryByText("No photo available"),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Upload personnel photo" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Replace personnel photo" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Remove personnel photo" }),
        ).not.toBeInTheDocument();
        if (target !== viewer) {
            expect(screen.queryByText("Date of birth")).not.toBeInTheDocument();
            expect(
                screen.queryByRole("link", { name: "Documents" }),
            ).not.toBeInTheDocument();
        }
    },
);

it.each([
    {
        role: "Administrator",
        features: ["Personnel", "User Accounts", "Availability"],
        viewer: "staff-1",
    },
    { role: "First Officer", features: ["Availability"], viewer: "pilot-1" },
    {
        role: "Quality Manager",
        features: ["Personnel", "Availability"],
        viewer: "staff-1",
    },
])(
    "falls back to Overview for the retired competency tab: $role",
    async ({ role, features, viewer }) => {
        mount(
            "/personnel/pilot-1?tab=competency",
            "retired-competency",
            role,
            features,
            viewer,
        );
        await screen.findByRole("heading", { name: "Demo Pilot" });
        expect(
            screen.queryByRole("link", { name: "Competency" }),
        ).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(
            screen.getByRole("link", { name: "Licenses" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Training" }),
        ).toBeInTheDocument();
        expect(
            screen.queryByText("No competency records available"),
        ).not.toBeInTheDocument();
    },
);

it.each([
    ["Administrator", ["Personnel", "User Accounts"]],
    ["First Officer", ["Logbook", "Availability"]],
    ["Captain", ["Logbook", "Availability"]],
] as const)(
    "changes an existing availability record with its identity locked for %s",
    async (role, features) => {
        const admin = role === "Administrator";
        const fetch_employees = mount(
            "/personnel/availability",
            "availability-change",
            role,
            [...features],
            "pilot-1",
        );
        const user = userEvent.setup();
        if (admin)
            await screen.findByRole("table", {
                name: "Personnel availability",
            });
        else await find_personal_record();
        const date = "2090-06-15";
        if (!admin) select_personal_date(date);
        expect(
            screen.queryByRole("button", { name: /Change availability/ }),
        ).not.toBeInTheDocument();
        await user.click(
            screen.getByRole("button", { name: "Record availability" }),
        );
        const create = within(
            screen.getByRole("dialog", { name: "Record availability" }),
        );
        if (admin) {
            await select_personnel_test_option(
                user,
                create.getByRole("combobox", { name: /Personnel/ }),
                "pilot-1",
            );
            select_personnel_test_date(create.getByLabelText(/Date/), date);
        } else {
            expect(
                create.getByRole("textbox", { name: /Personnel/ }),
            ).toHaveAttribute("readonly");
            expect(create.getByLabelText(/Date/)).toHaveValue("15 Jun 2090");
        }
        await user.click(
            create.getByRole("combobox", { name: /Availability/ }),
        );
        await user.click(create.getByRole("option", { name: "Available" }));
        await user.type(create.getByLabelText(/Notes/), "Initial note");
        await user.click(
            create.getByRole("button", { name: "Save availability" }),
        );
        const change = await screen.findByRole("button", {
            name: "Change availability for Demo Pilot",
        });
        const clear = screen.queryByRole("button", {
            name: "Clear availability for Demo Pilot",
        });
        const record = () =>
            admin
                ? screen.getByRole("row", { name: /Demo Pilot/ })
                : personal_record();
        if (admin) {
            const note_row = record().nextElementSibling;
            expect(note_row).toHaveAttribute("data-table-row-footer");
            expect(note_row).toHaveTextContent("Note: Initial note");
        } else {
            expect(record()).not.toHaveTextContent("Initial note");
            const note_toggle = within(record()).getByRole("button", {
                name: "View notes",
            });
            expect(note_toggle).toHaveAttribute("aria-expanded", "false");
            await user.click(note_toggle);
            expect(
                within(record()).getByText("Initial note", { exact: true }),
            ).toBeVisible();
            const hide_note = within(record()).getByRole("button", {
                name: "Hide notes",
            });
            expect(hide_note).toHaveAttribute("aria-expanded", "true");
            await user.click(hide_note);
            expect(record()).not.toHaveTextContent("Initial note");
        }
        if (admin) expect(clear).toBeEnabled();
        else {
            expect(clear).not.toBeInTheDocument();
            expect(
                screen.queryByRole("button", { name: "Record availability" }),
            ).not.toBeInTheDocument();
        }
        await user.click(change);
        const edit = within(
            screen.getByRole("dialog", { name: "Change availability" }),
        );
        expect(edit.getByRole("textbox", { name: /Personnel/ })).toHaveValue(
            "Demo Pilot",
        );
        expect(
            edit.getByRole("textbox", { name: /Personnel/ }),
        ).toHaveAttribute("readonly");
        expect(edit.getByLabelText(/Date/)).toHaveValue("15 Jun 2090");
        expect(edit.getByLabelText(/Date/)).toHaveAttribute("readonly");
        expect(
            edit.getByRole("combobox", { name: /Availability/ }),
        ).toHaveTextContent("Available");
        expect(edit.getByLabelText(/Notes/)).toHaveValue("Initial note");
        await user.click(edit.getByRole("combobox", { name: /Availability/ }));
        await user.click(edit.getByRole("option", { name: "Unavailable" }));
        await user.click(edit.getByRole("button", { name: "Save changes" }));
        await waitFor(() => expect(record()).toHaveTextContent("Unavailable"));
        const mutations = fetch_employees.mock.calls.filter(
            ([input, init]) =>
                String(input).includes("/personnel/availability") &&
                ["POST", "PATCH", "DELETE"].includes(init?.method ?? ""),
        );
        expect(mutations.map(([, init]) => init?.method)).toEqual([
            "POST",
            "PATCH",
        ]);
        expect(String(mutations[1][0])).toContain(
            "/personnel/availability/availability-1",
        );
        const body = JSON.parse(String(mutations[1][1]?.body));
        expect(body).toMatchObject({
            status: "Unavailable",
            notes: "Initial note",
        });
        expect(body).not.toHaveProperty("date");
        expect(body).not.toHaveProperty("emp_UUID");
    },
);

it.each(["Administrator", "First Officer"])(
    "keeps staff-wide availability filters restricted to managers (%s)",
    async (role) => {
        const admin = role === "Administrator";
        mount(
            "/personnel/availability",
            "availability-filter-scope",
            role,
            admin ? ["Personnel", "User Accounts"] : ["Availability"],
            "pilot-1",
        );
        if (admin) {
            const table = within(
                await screen.findByRole("table", {
                    name: "Personnel availability",
                }),
            );
            expect(
                table.queryByRole("columnheader", { name: "Period" }),
            ).not.toBeInTheDocument();
            expect(
                table.getByRole("columnheader", { name: "Last updated" }),
            ).toBeInTheDocument();
            expect(
                screen.getByRole("heading", { name: "Staff availability" }),
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText("Date", { exact: true }),
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText("Position", { exact: true }),
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText("Availability", { exact: true }),
            ).toBeInTheDocument();
            expect(
                screen.queryByRole("region", {
                    name: "My availability calendar",
                }),
            ).not.toBeInTheDocument();
        } else {
            await find_personal_record();
            expect(
                screen.getByRole("region", {
                    name: "My availability calendar",
                }),
            ).toBeInTheDocument();
            expect(
                screen.queryByLabelText("Position", { exact: true }),
            ).not.toBeInTheDocument();
            expect(
                screen.queryByLabelText("Availability", { exact: true }),
            ).not.toBeInTheDocument();
            expect(
                screen.queryByLabelText("Date", { exact: true }),
            ).not.toBeInTheDocument();
        }
        expect(
            screen.getByRole("button", { name: "Record availability" }),
        ).toBeEnabled();
        if (admin) {
            expect(
                screen.getByRole("button", { name: "Refresh availability" }),
            ).toBeInTheDocument();
        } else {
            expect(
                screen.queryByRole("button", { name: "Refresh availability" }),
            ).not.toBeInTheDocument();
            expect(screen.getByRole("button", { name: "Today" })).toBeEnabled();
            expect(
                screen.getAllByRole("button", { name: "Record availability" }),
            ).toHaveLength(1);
        }
    },
);

function personal_record() {
    return screen.getByRole("region", { name: "Personal availability record" });
}

async function find_personal_record() {
    return screen.findByRole("region", {
        name: "Personal availability record",
    });
}

function select_personal_date(date: string) {
    const calendar = within(
        screen.getByRole("region", { name: "My availability calendar" }),
    );
    const month = calendar.getByRole("button", { name: "Calendar month" });
    if (month.getAttribute("data-month") !== date.slice(0, 7)) {
        fireEvent.click(month);
        const picker = within(
            calendar.getByRole("group", { name: "Choose month and year" }),
        );
        fireEvent.change(picker.getByLabelText("Calendar year"), {
            target: { value: date.slice(0, 4) },
        });
        const label = new Intl.DateTimeFormat("en-GB", {
            month: "long",
            timeZone: "UTC",
        }).format(new Date(`${date.slice(0, 7)}-01T00:00:00Z`));
        fireEvent.click(picker.getByRole("button", { name: label }));
    }
    fireEvent.click(
        calendar.getByRole("button", { name: new RegExp(`^${date}:`) }),
    );
}

it.each(["Administrator", "First Officer"])(
    "uses the role-specific availability tab label for %s",
    async (role) => {
        const admin = role === "Administrator";
        mount(
            "/personnel/availability",
            `calendar-label-${role}`,
            role,
            admin
                ? ["Personnel", "User Accounts", "Availability"]
                : ["Availability"],
            "pilot-1",
        );
        const tab = await screen.findByRole("link", {
            name: admin ? "Availability" : "My Availability",
        });
        expect(tab).toHaveAttribute("aria-current", "page");
        if (admin) {
            expect(
                await screen.findByRole("table", {
                    name: "Personnel availability",
                }),
            ).toBeInTheDocument();
            expect(
                screen.queryByRole("button", { name: "Calendar month" }),
            ).not.toBeInTheDocument();
        } else {
            await find_personal_record();
            const calendar = within(
                screen.getByRole("region", {
                    name: "My availability calendar",
                }),
            );
            expect(
                calendar.getByRole("button", { name: "Calendar month" }),
            ).toBeEnabled();
            expect(
                within(personal_record()).getByRole("button", {
                    name: "Record availability",
                }),
            ).toBeEnabled();
            expect(
                screen.queryByRole("group", { name: "Selected date action" }),
            ).not.toBeInTheDocument();
            expect(
                screen.getAllByRole("button", { name: "Record availability" }),
            ).toHaveLength(1);
            const trigger = calendar.getByRole("button", {
                name: "Calendar month",
            });
            fireEvent.click(trigger);
            const picker = within(
                calendar.getByRole("group", { name: "Choose month and year" }),
            );
            fireEvent.change(picker.getByLabelText("Calendar year"), {
                target: { value: "2090" },
            });
            fireEvent.click(picker.getByRole("button", { name: "June" }));
            expect(trigger).toHaveAttribute("data-month", "2090-06");
            expect(
                calendar.queryByRole("group", {
                    name: "Choose month and year",
                }),
            ).not.toBeInTheDocument();
            expect(
                calendar.getByRole("button", { name: /^2090-06-01:/ }),
            ).toHaveAttribute("aria-pressed", "true");
        }
    },
);

it("keeps date range mode out of the administrator record dialog", async () => {
    mount(
        "/personnel/availability",
        "admin-range-hidden",
        "Administrator",
        ["Personnel", "User Accounts", "Availability"],
        "pilot-1",
    );
    await screen.findByRole("table", { name: "Personnel availability" });
    await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Record availability" }));
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    expect(
        dialog.queryByRole("button", { name: "Date range" }),
    ).not.toBeInTheDocument();
});

it("records an inclusive personal date range in one request", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "personal-range-create",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    const user = userEvent.setup();
    await find_personal_record();
    select_personal_date("2090-06-29");
    const original = fetch_employees.getMockImplementation()!;
    fetch_employees.mockImplementation(async (input, init) => {
        if (
            String(input).endsWith("/personnel/availability/range") &&
            init?.method === "POST"
        )
            return Response.json({ count: 3 }, { status: 201 });
        return original(input, init);
    });
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    expect(dialog.getByRole("button", { name: "Single date" })).toHaveAttribute(
        "aria-pressed",
        "true",
    );
    await user.click(dialog.getByRole("button", { name: "Date range" }));
    expect(
        dialog.getByRole("button", { name: "Record selected dates" }),
    ).toBeDisabled();
    const range = within(
        dialog.getByRole("region", { name: "Availability date range" }),
    );
    await user.click(range.getByRole("button", { name: "Next range month" }));
    await user.click(range.getByRole("button", { name: "2090-07-01" }));
    expect(range.getByText("3 dates selected")).toBeInTheDocument();
    await user.click(dialog.getByRole("combobox", { name: /Availability/ }));
    await user.click(dialog.getByRole("option", { name: "Unavailable" }));
    await user.type(dialog.getByLabelText(/Notes/), "Planned leave");
    await user.click(dialog.getByRole("button", { name: "Record 3 dates" }));
    await waitFor(() =>
        expect(
            screen.queryByRole("dialog", { name: "Record availability" }),
        ).not.toBeInTheDocument(),
    );
    const requests = fetch_employees.mock.calls.filter(
        ([input, init]) =>
            String(input).includes("/personnel/availability") &&
            init?.method === "POST",
    );
    expect(requests).toHaveLength(1);
    expect(String(requests[0][0])).toContain("/personnel/availability/range");
    expect(JSON.parse(String(requests[0][1]?.body))).toEqual({
        emp_UUID: "pilot-1",
        date: "2090-06-29",
        end_date: "2090-07-01",
        status: "Unavailable",
        notes: "Planned leave",
    });
});

it("blocks a personal date range containing an existing date", async () => {
    const fetch_employees = mount(
        "/personnel/availability",
        "personal-range-conflict",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    const user = userEvent.setup();
    await find_personal_record();
    select_personal_date("2090-06-16");
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    await user.click(
        within(
            screen.getByRole("dialog", { name: "Record availability" }),
        ).getByRole("button", { name: "Save availability" }),
    );
    await screen.findByRole("button", {
        name: "Change availability for Demo Pilot",
    });
    select_personal_date("2090-06-15");
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const dialog = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    await user.click(dialog.getByRole("button", { name: "Date range" }));
    const range = within(
        dialog.getByRole("region", { name: "Availability date range" }),
    );
    expect(
        range.getByRole("button", { name: "2090-06-16: Already recorded" }),
    ).toBeDisabled();
    await user.click(range.getByRole("button", { name: "2090-06-17" }));
    expect(dialog.getByRole("alert")).toHaveTextContent(
        "already recorded dates",
    );
    expect(
        dialog.getByRole("button", { name: "Record 3 dates" }),
    ).toBeDisabled();
    expect(
        fetch_employees.mock.calls.some(
            ([input, init]) =>
                String(input).endsWith("/personnel/availability/range") &&
                init?.method === "POST",
        ),
    ).toBe(false);
});

async function select_personnel_test_option(
    user: ReturnType<typeof userEvent.setup>,
    control: HTMLElement,
    value: string,
) {
    await user.click(control);
    const option = within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .find((item) => item.getAttribute("data-value") === value);
    if (!option) throw new Error(`Option not found: ${value}`);
    await user.click(option);
}

function select_personnel_test_date(control: HTMLElement, date: string) {
    fireEvent.click(control);
    const picker = within(screen.getByRole("dialog", { name: "Choose date" }));
    const month = picker.getByRole("button", { name: "Calendar month" });
    if (month.getAttribute("data-month") !== date.slice(0, 7)) {
        fireEvent.click(month);
        fireEvent.change(picker.getByLabelText("Calendar year"), {
            target: { value: date.slice(0, 4) },
        });
        const month_name = new Intl.DateTimeFormat("en-GB", {
            month: "long",
            timeZone: "UTC",
        }).format(new Date(`${date.slice(0, 7)}-01T00:00:00Z`));
        fireEvent.click(picker.getByRole("button", { name: month_name }));
    }
    fireEvent.click(picker.getByRole("button", { name: date }));
}

it("sorts the admin availability register by personnel name in either direction", async () => {
    mount(
        "/personnel/availability",
        "availability-name-sort",
        "Administrator",
        ["Personnel", "Availability", "User Accounts"],
        "pilot-1",
    );
    const table = within(
        await screen.findByRole("table", { name: "Personnel availability" }),
    );
    const names = () =>
        table
            .getAllByRole("row")
            .slice(1)
            .filter((row) => !row.hasAttribute("data-table-row-footer"))
            .map(
                (row) => within(row).getAllByRole("cell")[0].textContent ?? "",
            );
    const before = names();
    expect(before.length).toBeGreaterThan(1);
    expect(before).toEqual(
        [...before].sort((a, b) =>
            a.localeCompare(b, undefined, { sensitivity: "base" }),
        ),
    );
    await userEvent
        .setup()
        .click(table.getByRole("button", { name: /sorted A to Z/ }));
    const after = names();
    expect(after).toEqual(
        [...after].sort((a, b) =>
            b.localeCompare(a, undefined, { sensitivity: "base" }),
        ),
    );
    expect(
        table.getByRole("button", { name: /sorted Z to A/ }),
    ).toBeInTheDocument();
});

it("collapses all compact personal notes and resets expansion on date change", async () => {
    mount(
        "/personnel/availability",
        "personal-compact-notes",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    const user = userEvent.setup();
    await find_personal_record();
    const short_note = "Planned leave";
    const long_note =
        "Planned leave for a scheduled personal appointment. " +
        "Additional arrangements have been made for the following dates. ".repeat(
            3,
        ) +
        "End of note.";
    const summary = () => within(personal_record());

    for (const [date, notes] of [
        ["2090-06-15", short_note],
        ["2090-06-16", long_note],
    ]) {
        select_personal_date(date);
        await user.click(
            screen.getByRole("button", { name: "Record availability" }),
        );
        const dialog = within(
            screen.getByRole("dialog", { name: "Record availability" }),
        );
        fireEvent.change(dialog.getByLabelText(/Notes/), {
            target: { value: notes },
        });
        await user.click(
            dialog.getByRole("button", { name: "Save availability" }),
        );
        await screen.findByRole("button", {
            name: "Change availability for Demo Pilot",
        });
        const toggle = summary().getByRole("button", {
            name: "View notes",
        });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(
            summary().queryByText(notes, { exact: true }),
        ).not.toBeInTheDocument();
        await user.click(toggle);
        expect(summary().getByText(notes, { exact: true })).toBeVisible();
        expect(
            summary().getByRole("button", { name: "Hide notes" }),
        ).toHaveAttribute("aria-expanded", "true");
        await user.click(summary().getByRole("button", { name: "Hide notes" }));
        expect(
            summary().queryByText(notes, { exact: true }),
        ).not.toBeInTheDocument();
    }
    await user.click(summary().getByRole("button", { name: "View notes" }));
    select_personal_date("2090-06-17");
    expect(
        summary().queryByRole("button", { name: /View notes|Hide notes/ }),
    ).not.toBeInTheDocument();
    select_personal_date("2090-06-16");
    expect(
        summary().getByRole("button", { name: "View notes" }),
    ).toHaveAttribute("aria-expanded", "false");
});

it("resolves the readable own profile route through the UUID API", async () => {
    const requests = mount(
        "/personnel/me?tab=documents",
        "readable-own",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Pilot" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
        "href",
        "/personnel/me",
    );
    expect(screen.getByTestId("personnel-route-location")).toHaveTextContent(
        "/personnel/me?tab=documents",
    );
    expect(screen.getByRole("link", { name: "All documents" })).toHaveAttribute(
        "aria-current",
        "page",
    );
    await waitFor(() =>
        expect(requests).toHaveBeenCalledWith(
            expect.stringContaining("/personnel/record-view/pilot-1/documents"),
            expect.anything(),
        ),
    );
    expect(
        screen.queryByRole("button", { name: "Add document" }),
    ).not.toBeInTheDocument();
});

it("resolves readable colleague URLs without granting private profile actions", async () => {
    const requests = mount(
        "/personnel/EMP-02",
        "readable-colleague",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Technician" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
        "href",
        "/personnel/EMP-02",
    );
    expect(screen.getByTestId("personnel-route-location")).toHaveTextContent(
        "/personnel/EMP-02",
    );
    expect(requests).toHaveBeenCalledWith(
        expect.stringContaining("/personnel/record-view/tech-1"),
        expect.anything(),
    );
    expect(
        screen.queryByRole("link", { name: "All documents" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: "Request correction" }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Edit personnel" }),
    ).not.toBeInTheDocument();
});

it.each([
    "/personnel/EMP-02/documents",
    "/personnel/EMP-02/edit",
    "/personnel/me/edit",
])("keeps readable private management route restricted: %s", async (route) => {
    const requests = mount(
        route,
        "readable-denied",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    expect(await screen.findByText("Access denied")).toBeInTheDocument();
    expect(requests).not.toHaveBeenCalled();
});

it("redirects an existing own-record URL and preserves the requested tab", async () => {
    const requests = mount(
        "/personnel/pilot-1?tab=training#section",
        "readable-legacy",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Pilot" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("personnel-route-location")).toHaveTextContent(
        "/personnel/me?tab=training#section",
    );
    expect(screen.getByRole("link", { name: "Training" })).toHaveAttribute(
        "aria-current",
        "page",
    );
    expect(requests).toHaveBeenCalledWith(
        expect.stringContaining("/personnel/record-view/pilot-1"),
        expect.anything(),
    );
});

it("redirects the owner's legacy documents page to the read-only tab", async () => {
    const requests = mount(
        "/personnel/pilot-1/documents",
        "readable-own-legacy-documents",
        "First Officer",
        ["Availability"],
        "pilot-1",
    );
    expect(
        await screen.findByRole("heading", { name: "Demo Pilot" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("personnel-route-location")).toHaveTextContent(
        "/personnel/me?tab=documents",
    );
    await waitFor(() =>
        expect(requests).toHaveBeenCalledWith(
            expect.stringContaining("/personnel/record-view/pilot-1/documents"),
            expect.anything(),
        ),
    );
    expect(
        screen.queryByRole("button", { name: "Add document" }),
    ).not.toBeInTheDocument();
});

it("retains an administrator's readable edit and document destinations", async () => {
    mount("/personnel/tech-1", "readable-admin");
    expect(
        await screen.findByRole("heading", { name: "Demo Technician" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("personnel-route-location")).toHaveTextContent(
        "/personnel/EMP-02",
    );
    expect(
        screen.getByRole("link", { name: "Edit personnel" }),
    ).toHaveAttribute("href", "/personnel/EMP-02/edit");
    expect(screen.getByRole("link", { name: "Documents" })).toHaveAttribute(
        "href",
        "/personnel/EMP-02/documents",
    );
});

// Availability uses the authorized workspace and a persisted record identity, not a preview store.
it("updates the same employee and date without duplicating availability and filters unrecorded staff", async () => {
    const fetcher = mount(
        "/personnel/availability",
        "availability-same-date",
        "Administrator",
        ["Personnel", "User Accounts", "Availability"],
        "pilot-1",
    );
    const user = userEvent.setup();
    await screen.findByRole("table", { name: "Personnel availability" });
    await user.click(
        screen.getByRole("button", { name: "Record availability" }),
    );
    const create = within(
        screen.getByRole("dialog", { name: "Record availability" }),
    );
    await select_personnel_test_option(
        user,
        create.getByRole("combobox", { name: /Personnel/ }),
        "pilot-1",
    );
    await user.click(create.getByRole("combobox", { name: /Availability/ }));
    await user.click(create.getByRole("option", { name: "Available" }));
    await user.click(create.getByRole("button", { name: "Save availability" }));
    await user.click(
        await screen.findByRole("button", {
            name: "Change availability for Demo Pilot",
        }),
    );
    const edit = within(
        screen.getByRole("dialog", { name: "Change availability" }),
    );
    await user.click(edit.getByRole("combobox", { name: /Availability/ }));
    await user.click(edit.getByRole("option", { name: "Unavailable" }));
    await user.click(edit.getByRole("button", { name: "Save changes" }));
    await waitFor(() =>
        expect(
            screen.getByRole("row", { name: /Demo Pilot/ }),
        ).toHaveTextContent("Unavailable"),
    );
    expect(
        screen.getByRole("row", { name: /Demo Technician/ }),
    ).toHaveTextContent("Not recorded");
    const writes = fetcher.mock.calls.filter(
        ([url, init]) =>
            String(url).includes("/personnel/availability") &&
            ["POST", "PATCH"].includes(init?.method ?? ""),
    );
    expect(writes.map(([, init]) => init?.method)).toEqual(["POST", "PATCH"]);
    expect(String(writes[1][0])).toContain(
        "/personnel/availability/availability-1",
    );
    await user.click(screen.getByRole("button", { name: /^Filters/ }));
    await select_personnel_test_option(
        user,
        screen.getByLabelText("Availability", { exact: true }),
        "Not recorded",
    );
    expect(
        screen.queryByRole("row", { name: /Demo Pilot/ }),
    ).not.toBeInTheDocument();
    expect(
        screen.getByRole("row", { name: /Demo Technician/ }),
    ).toBeInTheDocument();
}, 20_000);
