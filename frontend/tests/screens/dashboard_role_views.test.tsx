import { afterEach, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import DashboardPage from "../../src/features/dashboard/pages/dashboard_page";
import { availability_service } from "../../src/features/personnel/services/personnel_service";
import Sidebar from "../../src/shared/components/navigation/sidebar";
import useInventory from "../../src/features/inventory/hooks/use_inventory";
import {
    get_inventory,
    get_inventory_history,
    get_open_restock_request_count,
} from "../../src/features/inventory/services/inventory_services";
import { aircraft_compliance_service } from "../../src/features/aircraft/services/aircraft_compliance_service";
vi.mock(
    "../../src/features/aircraft/services/aircraft_compliance_service",
    () => ({
        aircraft_compliance_service: { recent: vi.fn().mockResolvedValue([]) },
    }),
);
import { aircraft_document_service } from "../../src/features/aircraft/services/aircraft_document_service";
import { get_dashboard_config } from "../../src/features/dashboard/config/dashboard_config";
import { is_pilot_or_captain } from "../../src/shared/components/navigation/workspace";
vi.mock(
    "../../src/features/aircraft/services/aircraft_document_service",
    () => ({
        aircraft_document_service: { recent: vi.fn().mockResolvedValue([]) },
    }),
);
const state = vi.hoisted(() => ({
    position: "Test position",
    features: [
        "Dashboard",
        "Inventory",
        "Aircraft",
        "Maintenance",
        "Personnel",
        "Availability",
        "Logbook",
        "User Accounts",
    ],
    oil_decommissioned: false,
}));
vi.mock("../../src/features/auth/hooks/auth_context", () => ({
    useAuth: () => ({
        user: {
            username: "test",
            emp_UUID: "e",
            position: { position_name: state.position },
            features: state.features,
        },
        logout: vi.fn(),
    }),
}));
vi.mock("../../src/features/inventory/services/inventory_services", () => ({
    get_inventory: vi.fn().mockImplementation(() =>
        Promise.resolve([
            {
                part_UUID: "brake",
                part_name: "Brake assembly",
                total_quantity: 1,
                is_low_stock: true,
                unit_of_measure: "unit",
                decommissioned_at: null,
                decommission_reason: null,
            },
            {
                part_UUID: "oil",
                part_name: "Oil filter",
                total_quantity: 0,
                is_low_stock: true,
                unit_of_measure: "units",
                decommissioned_at: state.oil_decommissioned
                    ? "2026-12-01T10:00:00.000Z"
                    : null,
                decommission_reason: state.oil_decommissioned
                    ? "No longer approved for use"
                    : null,
            },
        ]),
    ),
    get_inventory_history: vi.fn().mockResolvedValue([]),
    get_open_restock_request_count: vi.fn().mockResolvedValue(0),
}));
afterEach(() => {
    localStorage.clear();
    state.position = "Test position";
    state.oil_decommissioned = false;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.mocked(get_open_restock_request_count).mockReset().mockResolvedValue(0);
});
function show() {
    return render(
        <MemoryRouter initialEntries={["/dashboard"]}>
            <Sidebar />
            <DashboardPage />
        </MemoryRouter>,
    );
}
it.each([
    ["Inventory", ["Dashboard", "Inventory"], true, false, false],
    ["Mechanic", ["Dashboard", "Aircraft", "Maintenance"], false, true, true],
    [
        "Pilot",
        ["Dashboard", "Aircraft", "Logbook", "Personnel"],
        false,
        true,
        false,
    ],
    [
        "Records",
        ["Dashboard", "Personnel", "Availability", "Logbook"],
        false,
        false,
        false,
    ],
    [
        "Combined",
        ["Dashboard", "Inventory", "Aircraft", "Maintenance"],
        true,
        true,
        true,
    ],
    [
        "Administrator",
        ["Dashboard", "Inventory", "Aircraft", "Maintenance", "User Accounts"],
        true,
        true,
        true,
    ],
])(
    "renders %s features without requesting forbidden inventory",
    async (_name, features, stock, aircraft, maintenance) => {
        state.features = features as string[];
        show();
        if (stock) await screen.findByRole("link", { name: "Brake assembly" });
        expect(!!screen.queryByRole("heading", { name: "Stock alerts" })).toBe(
            stock,
        );
        expect(
            !!screen.queryByRole("heading", { name: /^Aircraft status/ }),
        ).toBe(aircraft);
        expect(
            !!screen.queryByRole("heading", { name: /^Pending Maintenance/ }),
        ).toBe(maintenance);
        if (!stock) expect(get_inventory).not.toHaveBeenCalled();
        const nav = screen.getByRole("navigation", { name: "Main navigation" });
        expect(!!within(nav).queryByRole("link", { name: "Inventory" })).toBe(
            stock,
        );
    },
);
it.each([
    [["Personnel", "Availability"], "/personnel"],
    [["Availability"], "/personnel"],
    [["Personnel"], "/personnel"],
    [["Inventory"], "/personnel"],
    [["Dashboard"], "/personnel"],
] as const)(
    "keeps one Personnel sidebar entry with %j access",
    (features, href) => {
        state.features = [...features];
        show();
        const nav = within(
            screen.getByRole("navigation", { name: "Main navigation" }),
        );
        expect(
            nav.queryByRole("link", { name: "Availability" }),
        ).not.toBeInTheDocument();
        expect(nav.getByRole("link", { name: "Personnel" })).toHaveAttribute(
            "href",
            href,
        );
    },
);

it("keeps the collapsed preference after remount", async () => {
    state.features = ["Dashboard"];
    const person = userEvent.setup();
    const view = show();
    await person.click(
        screen.getByRole("button", { name: "Collapse sidebar" }),
    );
    view.unmount();
    show();
    expect(
        screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
        "aria-current",
        "page",
    );
});
it("shows who processed the inventory movement in recent activity", async () => {
    state.features = ["Dashboard", "Inventory"];
    vi.mocked(get_inventory_history).mockResolvedValueOnce([
        {
            transaction_UUID: "movement-1",
            transaction_type: "RECEIVE",
            quantity_change: 2,
            updated_by: "employee-1",
            created_at: "2026-10-26T08:00:00Z",
            remarks: null,
            status: {
                status_UUID: "status-1",
                current_quantity: 2,
                part: {
                    part_UUID: "brake",
                    part_number: "PN-1",
                    part_name: "Brake assembly",
                },
                location: {
                    location_UUID: "location-1",
                    location_name: "Main store",
                    storage_area: null,
                },
            },
            updater: {
                emp_number: "EMP-01",
                f_name: "Joshua",
                m_name: "Pascual",
                l_name: "Garcia",
            },
        },
    ]);
    show();

    const activity = within(
        await screen.findByRole("table", { name: "Recent activity" }),
    );
    expect(
        activity.getByRole("columnheader", { name: "Processed by" }),
    ).toBeInTheDocument();
    const row = within(
        activity.getByRole("row", { name: /Received 2 Brake assembly/ }),
    );
    expect(
        activity.getByRole("columnheader", { name: "Feature" }),
    ).toBeInTheDocument();
    expect(row.getByRole("cell", { name: "Inventory" })).toBeInTheDocument();
    expect(
        row.getByRole("cell", { name: "Joshua Pascual Garcia" }),
    ).toBeInTheDocument();
});

it.each([
    ["Mechanic", ["Dashboard", "Aircraft", "Maintenance"], "Demo Technician"],
    ["Pilot", ["Dashboard", "Aircraft", "Logbook"], "Demo Pilot"],
])(
    "shows the recorded person in %s recent activity",
    async (position, features, name) => {
        state.position = position;
        state.features = features;

        const aircraft = {
            aircraft_UUID: "aircraft-1",
            registration: "RP-C200B",
            status: "Airworthy",
            current_hours: 100,
        };

        const employee = {
            emp_UUID: "employee-1",
            emp_number: "EMP-01",
            f_name: "Demo",
            l_name: position === "Mechanic" ? "Technician" : "Pilot",
        };

        let logbook_rows = [
            {
                sector_UUID: "sector-1",
                aircraft,
                flight_date: "2026-11-30",
                route: "CEB-BCD",
                flight_status: { status_name: "Completed" },
                entered_by: employee,
            },
        ];

        vi.stubGlobal(
            "fetch",
            vi.fn(async (input: RequestInfo | URL) => {
                const url = String(input);

                if (url.endsWith("/lookups")) {
                    return new Response(
                        JSON.stringify({
                            aircraft_statuses: [],
                            aircraft_types: [],
                        }),
                    );
                }

                if (url.includes("/maintenance/cpcp-tasks")) {
                    return new Response(
                        JSON.stringify([
                            {
                                cpcp_UUID: "task-1",
                                aircraft,
                                assignee: employee,
                                task_reference: "Inspection",
                                last_accomplished_date: "2026-11-30",
                                due_date: null,
                                due_hours: null,
                                due_status: "Current",
                                overdue: false,
                            },
                        ]),
                    );
                }

                if (url.includes("/logbook/sectors")) {
                    return new Response(JSON.stringify(logbook_rows));
                }

                return new Response(JSON.stringify([]));
            }),
        );

        const { logbook_service } =
            await import("../../src/features/logbook/services/logbook_service");

        if (position === "Pilot") {
            await logbook_service.load();
            await logbook_service.reload();
        }

        const view = show();

        try {
            const activity = within(
                await screen.findByRole("table", { name: "Recent activity" }),
            );
            expect(
                await activity.findByRole("cell", { name }),
            ).toBeInTheDocument();
            if (position === "Mechanic") {
                const recent = within(
                    await screen.findByRole("region", {
                        name: "Recent maintenance accomplishments",
                    }),
                );
                expect(
                    recent.getByRole("link", { name: "Inspection" }),
                ).toHaveAttribute("href", "/maintenance/task-1");
                expect(recent.getByText("RP-C200B")).toBeInTheDocument();
                expect(recent.getByText("CPCP")).toBeInTheDocument();
                expect(recent.getByText("Accomplished")).toBeInTheDocument();
                expect(recent.getByText("30 Nov 2026")).toHaveAttribute(
                    "datetime",
                    "2026-11-30",
                );
            }
        } finally {
            view.unmount();

            if (position === "Pilot") {
                logbook_rows = [];
                await logbook_service.reload();
            }
        }
    },
);

it("does not fetch inventory when the hook is disabled", () => {
    function Disabled() {
        useInventory(false);
        return null;
    }
    render(<Disabled />);
    expect(get_inventory).not.toHaveBeenCalled();
});

it.each([
    [
        "Accountable Manager",
        "Active inventory items",
        ["Stock alerts", "Aircraft status", "Pending Maintenance"],
    ],
    [
        "Inventory Staff",
        "Open stock requests",
        ["Stock alerts", "Restock requests"],
    ],
    [
        "Mechanic",
        "Accomplishments",
        ["Pending Maintenance", "Recent maintenance", "Aircraft status"],
    ],
    [
        "Pilot",
        "Logbook entries",
        [
            "My availability",
            "My reminders",
            "Latest flight",
            "Aircraft status",
            "Pending Maintenance",
        ],
    ],
    [
        "Inventory & Mechanic",
        "Maintenance due",
        ["Stock alerts", "Aircraft status", "Pending Maintenance"],
    ],
    [
        "Pilot & Mechanic",
        "My availability",
        [
            "My availability",
            "My reminders",
            "Latest flight",
            "Aircraft status",
            "Pending Maintenance",
        ],
    ],
])(
    "uses the configured dashboard layout for %s",
    async (position, metric, panels) => {
        state.position = position;
        state.features = [
            "Inventory",
            "Aircraft",
            "Maintenance",
            "Logbook",
            "Availability",
        ];
        if (position === "Pilot" || position === "Pilot & Mechanic") {
            state.features = state.features.filter(
                (feature) => feature !== "Inventory",
            );
        }
        show();
        expect(
            within(
                (
                    await screen.findByRole("heading", { name: "Overview" })
                ).closest("section")!,
            ).getByText(metric, { exact: true }),
        ).toBeInTheDocument();
        expect(
            screen
                .getAllByRole("heading", { level: 2 })
                .map((heading) => heading.textContent),
        ).toEqual(["Overview", ...panels, "Recent activity"]);
        if (position === "Accountable Manager") {
            expect(
                screen.queryByRole("link", { name: /^Stock alerts/ }),
            ).not.toBeInTheDocument();
            expect(
                screen.queryByRole("link", { name: /^Pending maintenance/ }),
            ).not.toBeInTheDocument();
            expect(await screen.findByText("2 alerts")).toBeInTheDocument();
        }
    },
);

it("keeps pilot navigation usable and retries failed records", async () => {
    state.position = "Pilot";
    state.features = ["Aircraft", "Logbook", "Personnel", "Availability"];

    const personnel =
        await import("../../src/features/personnel/services/personnel_service");

    const directory = vi
        .spyOn(personnel, "list_personnel")
        .mockResolvedValue([]);

    let reminder_requests = 0;

    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);

        if (url.endsWith("/lookups")) {
            return new Response(
                JSON.stringify({
                    aircraft_statuses: [],
                    aircraft_types: [],
                }),
            );
        }

        if (url.endsWith("/personnel/record-view/e")) {
            reminder_requests += 1;
            if (reminder_requests === 1) {
                throw new Error("Network failure");
            }
            return Response.json({ emp_UUID: "e", licenses: [] });
        }

        return new Response(JSON.stringify([]));
    });

    vi.stubGlobal("fetch", fetcher);

    try {
        show();

        expect(
            await screen.findByRole("button", {
                name: "Retry personal reminders",
            }),
        ).toBeInTheDocument();

        const nav = screen.getByRole("navigation", {
            name: "Main navigation",
        });

        expect(
            within(nav).getByRole("link", { name: "Aircraft" }),
        ).toHaveAttribute("href", "/aircraft");

        await userEvent.setup().click(
            screen.getByRole("button", {
                name: "Retry personal reminders",
            }),
        );

        expect(
            await screen.findByText(
                "No expired or expiring qualifications recorded within the alert window.",
            ),
        ).toBeInTheDocument();
        expect(reminder_requests).toBe(2);
        expect(get_inventory).not.toHaveBeenCalled();
    } finally {
        directory.mockRestore();
    }
});

it("loads a Captain's own availability with Availability and Logbook access", async () => {
    state.position = "Captain";
    state.features = ["Dashboard", "Logbook", "Availability"];
    const { availability_service } =
        await import("../../src/features/personnel/services/personnel_service");
    const list = vi
        .spyOn(availability_service, "list")
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 });

    try {
        expect(
            is_pilot_or_captain({
                account_UUID: "account-1",
                emp_UUID: "e",
                username: "captain",
                position: {
                    position_UUID: "position-1",
                    position_name: "Captain",
                },
                features: ["Logbook", "Availability"],
            }),
        ).toBe(true);
        const dashboard = get_dashboard_config(
            "default",
            ["Logbook"],
            false,
            true,
        );
        expect(dashboard.panels).toContain("availability");

        show();
        expect(
            await screen.findByRole("heading", {
                name: "My availability",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "My reminders" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Manage availability" }),
        ).toHaveAttribute("href", "/personnel/availability");
        expect(
            screen.getByRole("link", { name: "View my records" }),
        ).toHaveAttribute("href", "/personnel/me");
        expect(list).toHaveBeenCalledWith({
            emp_UUID: "e",
            limit: 200,
            offset: 0,
        });
    } finally {
        list.mockRestore();
    }
});

it("does not grant availability to a nonpilot baseline session", () => {
    const dashboard = get_dashboard_config(
        "default",
        ["Dashboard", "Inventory", "Availability"],
        false,
    );
    expect(dashboard.metrics).not.toContain("availability");
    expect(dashboard.panels).not.toContain("availability");
});

it("excludes decommissioned parts from the Inventory count and stock alerts", async () => {
    state.features = ["Dashboard", "Inventory"];
    state.position = "Inventory Staff";
    state.oil_decommissioned = true;
    show();
    await screen.findByRole("link", { name: "Brake assembly" });
    expect(
        screen.getByRole("link", { name: /^Active inventory items\s*1$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 alert", { exact: true })).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: /^Stock alerts/ }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Oil filter" }),
    ).not.toBeInTheDocument();
});

it("shows today beside Overview and summarizes the mechanic’s workspace", async () => {
    state.position = "Chief Aircraft Mechanic";
    state.features = ["Dashboard", "Inventory", "Maintenance"];
    show();
    expect(
        screen.getByText("Stock availability · Maintenance"),
    ).toBeInTheDocument();
    const overview = await screen.findByRole("heading", { name: "Overview" });
    const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "full" }).format(
        new Date(),
    );
    expect(overview.parentElement).toContainElement(screen.getByText(date));
});

it.each([
    [["Dashboard", "Personnel", "User Accounts"], true],
    [["Dashboard", "Personnel"], false],
    [["Dashboard", "Availability"], false],
    [["Dashboard"], false],
] as const)(
    "shows the admin availability shortcut only with an allowed feature",
    (features, allowed) => {
        state.position = "President / CEO";
        state.features = [...features];
        show();
        const shortcut = screen.queryByRole("link", {
            name: /^Today's availability/,
        });
        if (allowed)
            expect(shortcut).toHaveAttribute("href", "/personnel/availability");
        else expect(shortcut).not.toBeInTheDocument();
    },
);

it("links the dashboard to the live pending restock request count", async () => {
    state.position = "Inventory Officer";
    state.features = ["Dashboard", "Inventory"];
    vi.mocked(get_open_restock_request_count).mockResolvedValue(3);
    show();
    expect(
        await screen.findByRole("link", { name: /^Open stock requests\s*3$/ }),
    ).toHaveAttribute("href", "/inventory/requests");
    expect(get_open_restock_request_count).toHaveBeenCalledWith(
        expect.any(AbortSignal),
    );
});

it("shows a genuine zero pending request count", async () => {
    state.position = "Inventory Officer";
    state.features = ["Dashboard", "Inventory"];
    show();
    expect(
        await screen.findByRole("link", { name: /^Open stock requests\s*0$/ }),
    ).toBeInTheDocument();
});

it("does not report zero when the restock count fails and supports retry", async () => {
    state.position = "Inventory Officer";
    state.features = ["Dashboard", "Inventory"];
    vi.mocked(get_open_restock_request_count)
        .mockRejectedValueOnce(new Error("Network failure"))
        .mockResolvedValueOnce(2);
    show();
    expect(
        await screen.findByRole("link", {
            name: /^Open stock requests\s*Unavailable$/,
        }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: /^Open stock requests\s*0$/ }),
    ).not.toBeInTheDocument();
    await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Retry stock requests" }));
    expect(
        await screen.findByRole("link", { name: /^Open stock requests\s*2$/ }),
    ).toBeInTheDocument();
});

it("does not fetch the restock count for a pilot without inventory access", async () => {
    state.position = "Captain";
    state.features = ["Dashboard", "Aircraft", "Logbook", "Availability"];
    show();
    await screen.findByRole("heading", { name: "Overview" });
    expect(get_open_restock_request_count).not.toHaveBeenCalled();
    expect(
        screen.queryByRole("link", { name: /^Open stock requests/ }),
    ).not.toBeInTheDocument();
});

function availability_test_date(offset = 0) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 10);
}

function availability_test_record(
    employee: string,
    date: string,
    status: "Available" | "Unavailable",
) {
    return {
        availability_UUID: `${employee}-${date}`,
        emp_UUID: employee,
        date,
        status,
        notes: null,
        created_at: `${date}T00:00:00Z`,
        updated_at: `${date}T00:00:00Z`,
    };
}

it.each(["First Officer", "Captain"])(
    "shows today's saved personal availability in Overview for %s",
    async (position) => {
        state.position = position;
        state.features = ["Dashboard", "Availability"];
        const today = availability_test_date();
        const future = availability_test_date(1);
        const list = vi.spyOn(availability_service, "list").mockResolvedValue({
            items: [
                availability_test_record("e", today, "Unavailable"),
                availability_test_record("e", future, "Available"),
            ],
            total: 2,
            page: 1,
            limit: 200,
        });
        try {
            show();
            const card = await screen.findByRole("link", {
                name: /My availability.*Unavailable/,
            });
            expect(card).toHaveAttribute("href", "/personnel/availability");
            const personal = within(
                screen
                    .getByRole("heading", { name: "My availability" })
                    .closest("section")!,
            );
            expect(personal.getByText("Today")).toBeInTheDocument();
            const calendar = within(
                await personal.findByRole("region", {
                    name: "Personal availability calendar",
                }),
            );
            const today_button = calendar.getByRole("button", {
                name: `${today}: Unavailable`,
            });
            expect(today_button).toHaveAttribute("aria-current", "date");
            expect(
                calendar.queryByRole("status", {
                    name: "Selected date availability",
                }),
            ).not.toBeInTheDocument();
            expect(calendar.queryByRole("tooltip")).not.toBeInTheDocument();
            const ui = userEvent.setup();
            if (future.slice(0, 7) !== today.slice(0, 7))
                await ui.click(
                    calendar.getByRole("button", { name: "Next month" }),
                );
            const future_button = calendar.getByRole("button", {
                name: `${future}: Available`,
            });
            await ui.click(future_button);
            expect(
                within(future_button).getByRole("tooltip"),
            ).toHaveTextContent("Available");
            await ui.keyboard("{Escape}");
            expect(calendar.queryByRole("tooltip")).not.toBeInTheDocument();
            await ui.click(
                calendar.getByRole("button", { name: "Next month" }),
            );
            expect(
                calendar.queryByRole("button", {
                    name: `${future}: Available`,
                }),
            ).not.toBeInTheDocument();
            await ui.click(
                calendar.getByRole("button", { name: "Previous month" }),
            );
            expect(
                calendar.getByRole("button", { name: `${future}: Available` }),
            ).toBeInTheDocument();
            const reminders = within(
                screen
                    .getByRole("heading", { name: "My reminders" })
                    .closest("section")!,
            );
            expect(
                reminders.queryByText("Upcoming availability"),
            ).not.toBeInTheDocument();
            expect(list).toHaveBeenCalledWith(
                expect.objectContaining({ emp_UUID: "e" }),
            );
            expect(
                screen.queryByRole("link", { name: /^Today's availability/ }),
            ).not.toBeInTheDocument();
        } finally {
            list.mockRestore();
        }
    },
);

it("shows staff availability counts for today in the administrator Overview", async () => {
    state.position = "President / CEO";
    state.features = [
        "Dashboard",
        "Availability",
        "Personnel",
        "User Accounts",
    ];
    const today = availability_test_date();
    const list = vi.spyOn(availability_service, "list").mockResolvedValue({
        items: [
            availability_test_record("e", today, "Available"),
            availability_test_record("other", today, "Unavailable"),
            availability_test_record(
                "other",
                availability_test_date(1),
                "Available",
            ),
        ],
        total: 3,
        page: 1,
        limit: 200,
    });
    try {
        show();
        const card = await screen.findByRole("link", {
            name: /Today's availability.*1 available.*1 unavailable/i,
        });
        expect(card).toHaveAttribute("href", "/personnel/availability");
        expect(list).toHaveBeenCalledWith(
            expect.objectContaining({ emp_UUID: undefined }),
        );
        expect(
            screen.queryByRole("link", { name: /^My availability/ }),
        ).not.toBeInTheDocument();
    } finally {
        list.mockRestore();
    }
});

it.each([
    "Accountable Manager",
    "Inventory Officer",
    "Chief Aircraft Mechanic",
    "Quality Manager",
    "Other staff",
])("does not request availability for nonpilot %s", async (position) => {
    state.position = position;
    state.features = ["Dashboard", "Availability"];
    const list = vi
        .spyOn(availability_service, "list")
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 200 });
    try {
        show();
        expect(
            screen.queryByRole("link", { name: /^My availability/ }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: /^Today's availability/ }),
        ).not.toBeInTheDocument();
        expect(list).not.toHaveBeenCalled();
    } finally {
        list.mockRestore();
    }
});

it("does not grant availability from User Accounts alone", async () => {
    state.position = "President / CEO";
    state.features = ["Dashboard", "Availability", "User Accounts"];
    const list = vi
        .spyOn(availability_service, "list")
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 200 });
    try {
        show();
        expect(
            screen.queryByRole("link", { name: /^My availability/ }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: /^Today's availability/ }),
        ).not.toBeInTheDocument();
        expect(list).not.toHaveBeenCalled();
    } finally {
        list.mockRestore();
    }
});

it("shows aircraft document activity to the accountable manager without inventory access", async () => {
    state.position = "Accountable Manager";
    state.features = ["Dashboard", "Aircraft", "Availability", "Notifications"];
    const common = {
        document_UUID: "document-1",
        aircraft_UUID: "aircraft-1",
        registration: "RP-C200B",
        actor_username: "adrian.reyes",
        actor_name: "Adrian Reyes",
    };
    vi.mocked(aircraft_document_service.recent).mockResolvedValueOnce([
        {
            ...common,
            audit_UUID: "audit-1",
            action: "CREATE",
            changed_at: "2026-12-04T01:00:00Z",
        },
        {
            ...common,
            audit_UUID: "audit-3",
            action: "DELETE",
            changed_at: "2026-12-04T03:00:00Z",
        },
        {
            ...common,
            audit_UUID: "audit-2",
            action: "UPDATE",
            changed_at: "2026-12-04T02:00:00Z",
        },
    ]);
    show();
    const table = within(
        await screen.findByRole("table", { name: "Recent activity" }),
    );
    const removed = await table.findByRole("link", {
        name: "Aircraft document removed",
    });
    expect(removed).toHaveAttribute(
        "href",
        "/aircraft/aircraft-1?tab=documents",
    );
    expect(
        table.getByRole("link", { name: "Aircraft document updated" }),
    ).toHaveAttribute("href", "/aircraft/aircraft-1?tab=documents");
    expect(
        table.getByRole("link", { name: "Aircraft document uploaded" }),
    ).toHaveAttribute("href", "/aircraft/aircraft-1?tab=documents");
    expect(table.getAllByRole("link").map((link) => link.textContent)).toEqual([
        "Aircraft document removed",
        "Aircraft document updated",
        "Aircraft document uploaded",
    ]);
    const row = within(
        table.getByRole("row", { name: /Aircraft document removed/ }),
    );
    expect(row.getByText("RP-C200B")).toBeInTheDocument();
    expect(row.getByRole("cell", { name: "Aircraft" })).toBeInTheDocument();
    expect(row.getByText("Adrian Reyes")).toBeInTheDocument();
    expect(get_inventory).not.toHaveBeenCalled();
});

it("shows compliance activity to the accountable manager without inventory access", async () => {
    state.position = "Accountable Manager";
    state.features = ["Dashboard", "Aircraft", "Availability", "Notifications"];
    vi.mocked(aircraft_compliance_service.recent).mockResolvedValueOnce([
        {
            audit_UUID: "audit-1",
            aircraft_UUID: "aircraft-1",
            registration: "RP-C208",
            requirement: "Airworthiness",
            action: "UPDATE",
            actor_username: "adrian.reyes",
            actor_name: "Adrian Reyes",
            changed_at: "2026-12-04T01:00:00Z",
        },
        {
            audit_UUID: "audit-2",
            aircraft_UUID: "aircraft-1",
            registration: "RP-C208",
            requirement: "Registration",
            action: "CREATE",
            actor_username: "marissa.santos",
            actor_name: "Marissa Santos",
            changed_at: "2026-12-03T01:00:00Z",
        },
    ]);
    show();
    const table = within(
        await screen.findByRole("table", { name: "Recent activity" }),
    );
    const link = await table.findByRole("link", {
        name: "Airworthiness certificate updated",
    });
    expect(link).toHaveAttribute("href", "/aircraft/aircraft-1?tab=compliance");
    expect(
        table.getByRole("link", { name: "Registration certificate added" }),
    ).toBeInTheDocument();
    const row = within(
        table.getByRole("row", { name: /Airworthiness certificate updated/ }),
    );
    expect(row.getByText("RP-C208")).toBeInTheDocument();
    expect(row.getByText("Adrian Reyes")).toBeInTheDocument();
    expect(get_inventory).not.toHaveBeenCalled();
});

it("does not request compliance activity without Aircraft access", () => {
    state.position = "Accountable Manager";
    state.features = ["Dashboard", "Availability"];
    show();
    expect(aircraft_compliance_service.recent).not.toHaveBeenCalled();
});

it("does not request aircraft document activity without Aircraft access", () => {
    state.position = "Accountable Manager";
    state.features = ["Dashboard", "Availability"];
    show();
    expect(aircraft_document_service.recent).not.toHaveBeenCalled();
});

it("can retry failed aircraft document activity independently", async () => {
    state.position = "Accountable Manager";
    state.features = ["Dashboard", "Aircraft", "Availability"];
    vi.mocked(aircraft_document_service.recent)
        .mockRejectedValueOnce(new Error("Network failure"))
        .mockResolvedValueOnce([
            {
                audit_UUID: "audit-retry",
                document_UUID: "document-1",
                aircraft_UUID: "aircraft-1",
                registration: "RP-C200B",
                action: "CREATE",
                actor_username: "adrian.reyes",
                actor_name: "Adrian Reyes",
                changed_at: "2026-12-04T01:00:00Z",
            },
        ]);
    show();
    const retry = await screen.findByRole("button", {
        name: "Retry document activity",
    });
    expect(
        screen.getByRole("heading", { name: "Recent activity" }),
    ).toBeInTheDocument();

    expect(
        screen.getByText("No recent activity recorded."),
    ).toBeInTheDocument();

    await userEvent.setup().click(retry);

    expect(
        await screen.findByRole("table", { name: "Recent activity" }),
    ).toBeInTheDocument();
    expect(
        await screen.findByRole("link", { name: "Aircraft document uploaded" }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("button", { name: "Retry document activity" }),
    ).not.toBeInTheDocument();
    expect(aircraft_document_service.recent).toHaveBeenCalledTimes(2);
});

it("keeps the administrator overview compact with a management card", async () => {
    state.position = "Quality Manager";
    state.features = [
        "Dashboard",
        "Inventory",
        "Aircraft",
        "Maintenance",
        "Personnel",
        "Logbook",
        "User Accounts",
        "Availability",
        "Notifications",
    ];
    show();
    expect(
        screen.getByText("Administrator", { exact: true }),
    ).toBeInTheDocument();
    const heading = await screen.findByRole("heading", { name: "Overview" });
    const overview = within(heading.closest("section")!);
    for (const label of [
        "Active inventory items",
        "Maintenance due",
        "Total personnel",
        "Today's availability",
        "System Management",
    ]) {
        expect(
            overview.getByText(label, { exact: true }).closest("a"),
        ).toBeInTheDocument();
    }
    expect(
        overview.getByRole("link", { name: "System Management" }),
    ).toHaveAttribute("href", "/administration");
    expect(overview.getAllByRole("link")).toHaveLength(5);
    expect(
        overview.queryByText("Logbook entries", { exact: true }),
    ).not.toBeInTheDocument();
    expect(
        overview.queryByRole("navigation", { name: "Quick access" }),
    ).not.toBeInTheDocument();
    expect(
        overview.queryByText("Active parts and supplies"),
    ).not.toBeInTheDocument();
    expect(
        overview.queryByText("Overdue work and tasks due within 30 days"),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: /^Stock alerts/ }),
    ).not.toBeInTheDocument();
});
it.each([
    [["Dashboard", "User Accounts"], true],
    [["Dashboard", "Audit Trail"], true],
    [["Dashboard"], false],
] as const)(
    "only exposes the overview management card with permitted tabs (%j)",
    (features, allowed) => {
        state.position = "President / CEO";
        state.features = [...features];
        show();
        const overview = within(
            screen
                .getByRole("heading", { name: "Overview" })
                .closest("section")!,
        );
        const link = overview.queryByRole("link", {
            name: "System Management",
        });
        if (allowed) expect(link).toHaveAttribute("href", "/administration");
        else expect(link).not.toBeInTheDocument();
    },
);
it("merges only permitted relevant shortcuts into the mechanic overview", async () => {
    state.position = "Chief Aircraft Mechanic";
    state.features = ["Dashboard", "Maintenance", "Inventory"];
    show();
    const overview = within(
        (await screen.findByRole("heading", { name: "Overview" })).closest(
            "section",
        )!,
    );
    expect(
        overview.getByRole("link", { name: "Stock availability" }),
    ).toHaveAttribute("href", "/inventory");
    expect(
        overview.getByText("Overdue tasks", { exact: true }).closest("a"),
    ).toHaveAttribute("href", "/maintenance?view=overdue");
    expect(
        overview.getByText("Due soon", { exact: true }).closest("a"),
    ).toHaveAttribute("href", "/maintenance?view=soon");
    expect(
        overview.getByText("Accomplishments", { exact: true }).closest("a"),
    ).toHaveAttribute("href", "/maintenance?view=month");
    expect(overview.getByText("This month")).toBeInTheDocument();
    expect(overview.getByText("30 days / 20 flight hrs")).toBeInTheDocument();
    expect(
        overview.queryByRole("link", { name: "Aircraft" }),
    ).not.toBeInTheDocument();
    expect(
        overview.queryByRole("link", { name: "System Management" }),
    ).not.toBeInTheDocument();
    expect(
        overview.queryByRole("navigation", { name: "Quick access" }),
    ).not.toBeInTheDocument();
    expect(
        overview.queryByText("Total personnel", { exact: true }),
    ).not.toBeInTheDocument();
});
it.each([
    [
        "Inventory Officer",
        ["Dashboard", "Inventory", "Aircraft"],
        ["Active inventory items", "Open stock requests", "Aircraft"],
    ],
    [
        "Chief Aircraft Mechanic",
        ["Dashboard", "Aircraft", "Maintenance", "Inventory"],
        ["Overdue tasks", "Due soon", "Accomplishments", "Stock availability"],
    ],
    [
        "Captain",
        ["Dashboard", "Aircraft", "Logbook", "Availability"],
        ["My availability", "Logbook entries"],
    ],
    [
        "Inventory & Mechanic",
        ["Dashboard", "Inventory", "Aircraft", "Maintenance"],
        ["Active inventory items", "Maintenance due", "Open stock requests"],
    ],
    [
        "Pilot & Mechanic",
        ["Dashboard", "Aircraft", "Maintenance", "Logbook", "Availability"],
        ["Maintenance due", "My availability", "Logbook entries"],
    ],
    [
        "Quality Manager",
        ["Dashboard", "Personnel", "Audit Trail"],
        ["Total personnel", "System Management"],
    ],
] as const)(
    "keeps %s overview compact and role relevant",
    async (position, features, labels) => {
        state.position = position;
        state.features = [...features];
        show();
        const overview = within(
            (await screen.findByRole("heading", { name: "Overview" })).closest(
                "section",
            )!,
        );
        for (const label of labels)
            expect(
                overview.getByText(label, { exact: true }).closest("a"),
            ).toBeInTheDocument();
        expect(overview.getAllByRole("link")).toHaveLength(labels.length);
        expect(
            overview.queryByRole("navigation", { name: "Quick access" }),
        ).not.toBeInTheDocument();
        if (position === "Captain" || position === "Pilot & Mechanic") {
            const checklist = overview.getByText("Flight checklists", {
                exact: true,
            });
            expect(checklist).toBeInTheDocument();
            expect(checklist.closest("a,button")).toBeNull();
        } else {
            expect(
                overview.queryByText("Flight checklists", { exact: true }),
            ).not.toBeInTheDocument();
        }
        expect(
            overview.queryByText("Active parts and supplies", { exact: true }),
        ).not.toBeInTheDocument();
    },
);

it.each([
    ["First Officer", ["Dashboard", "Availability", "Logbook"], true],
    ["Captain", ["Dashboard", "Availability", "Logbook"], true],
    [
        "Pilot Mechanic",
        ["Dashboard", "Availability", "Logbook", "Maintenance"],
        true,
    ],
    ["First Officer", ["Dashboard", "Availability"], false],
    ["Inventory Officer", ["Dashboard", "Availability", "Logbook"], false],
] as const)(
    "shows Latest flight only for eligible pilot dashboards: %s %j",
    (position, features, expected) => {
        state.position = position;
        state.features = [...features];
        show();
        expect(
            Boolean(screen.queryByRole("heading", { name: "Latest flight" })),
        ).toBe(expected);
    },
);

it("uses a compact maintenance pair for mechanics without aircraft access", () => {
    state.position = "Chief Aircraft Mechanic";
    state.features = ["Dashboard", "Maintenance", "Inventory"];
    show();
    const pending = screen.getByRole("heading", {
        name: "Pending Maintenance",
    });
    const grid = pending.closest(".dashboard-grid")!;
    expect(grid).toHaveAttribute("data-compact-maintenance", "true");
    expect(
        within(grid as HTMLElement)
            .getAllByRole("heading", { level: 2 })
            .map((heading) => heading.textContent),
    ).toEqual(["Pending Maintenance", "Recent maintenance"]);
});
