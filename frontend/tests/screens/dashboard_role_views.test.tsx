import { afterEach, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { add_inventory_request_preview } from "../../src/features/inventory/hooks/use_inventory_request_previews";
import DashboardPage from "../../src/features/dashboard/pages/dashboard_page";
import { availability_service } from "../../src/features/personnel/services/personnel_service";
import Sidebar from "../../src/shared/components/navigation/sidebar";
import useInventory from "../../src/features/inventory/hooks/use_inventory";
import {
    get_inventory,
    get_inventory_history,
} from "../../src/features/inventory/services/inventory_services";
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
}));
afterEach(() => {
    localStorage.clear();
    state.position = "Test position";
    state.oil_decommissioned = false;
    vi.unstubAllGlobals();
    vi.clearAllMocks();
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
        row.getByRole("cell", { name: "Joshua Pascual Garcia" }),
    ).toBeInTheDocument();
});

it.each([
    ["Mechanic", ["Dashboard", "Aircraft", "Maintenance"], "Demo Technician"],
    ["Pilot", ["Dashboard", "Aircraft", "Logbook"], "Demo Pilot"],
])(
    "shows the recorded person in %s recent activity",
    (position, features, name) => {
        state.position = position;
        state.features = features;
        show();

        const activity = within(
            screen.getByRole("table", { name: "Recent activity" }),
        );
        expect(activity.getAllByRole("cell", { name }).length).toBeGreaterThan(
            0,
        );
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
        "Pending maintenance",
        ["Stock alerts", "Aircraft status", "Pending Maintenance"],
    ],
    [
        "Inventory Staff",
        "Open stock requests",
        ["Stock alerts", "Stock requests"],
    ],
    [
        "Mechanic",
        "Work records",
        ["Recent maintenance", "Aircraft status", "Pending Maintenance"],
    ],
    [
        "Pilot",
        "Flight checklists",
        [
            "My availability & reminders",
            "Aircraft status",
            "Pending Maintenance",
        ],
    ],
    [
        "Inventory & Mechanic",
        "Due soon",
        ["Stock alerts", "Aircraft status", "Pending Maintenance"],
    ],
    [
        "Pilot & Mechanic",
        "My availability",
        [
            "My availability & reminders",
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
            await screen.findByText(metric, { exact: true }),
        ).toBeInTheDocument();
        expect(
            screen
                .getAllByRole("heading", { level: 2 })
                .map((heading) => heading.textContent),
        ).toEqual(["Overview", ...panels, "Recent activity"]);
    },
);

it("keeps pilot navigation usable and retries failed records", async () => {
    state.position = "Pilot";
    state.features = ["Aircraft", "Logbook", "Personnel", "Availability"];
    const fetcher = vi
        .fn()
        .mockRejectedValueOnce(new Error("Network failure"))
        .mockResolvedValueOnce(new Response(JSON.stringify([])));
    vi.stubGlobal("fetch", fetcher);
    show();
    expect(
        await screen.findByRole("heading", {
            name: "We couldn’t load your records",
        }),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Aircraft" })).toHaveAttribute(
        "href",
        "/aircraft",
    );
    await userEvent
        .setup()
        .click(screen.getByRole("button", { name: "Retry" }));
    expect(
        await screen.findByRole("heading", {
            name: "My availability & reminders",
        }),
    ).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(get_inventory).not.toHaveBeenCalled();
});

it("excludes decommissioned parts from the Inventory count and stock alerts", async () => {
    state.features = ["Dashboard", "Inventory"];
    state.position = "Inventory Staff";
    state.oil_decommissioned = true;
    show();
    await screen.findByRole("link", { name: "Brake assembly" });
    expect(
        screen.getByRole("link", { name: /^Inventory items\s*1$/ }),
    ).toBeInTheDocument();
    expect(
        screen.getByRole("link", { name: /^Stock alerts\s*1$/ }),
    ).toBeInTheDocument();
    expect(
        screen.queryByRole("link", { name: "Oil filter" }),
    ).not.toBeInTheDocument();
});

it("shows today beside Overview and summarizes the mechanic’s workspace", async () => {
    state.position = "Chief Aircraft Mechanic";
    state.features = ["Dashboard", "Inventory", "Maintenance"];
    show();
    expect(screen.getByText("Inventory · Maintenance")).toBeInTheDocument();
    const overview = await screen.findByRole("heading", { name: "Overview" });
    const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "full" }).format(
        new Date(),
    );
    expect(overview.parentElement).toContainElement(screen.getByText(date));
});

it.each([
    [["Dashboard", "Availability", "Personnel", "User Accounts"], true],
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
            name: /^Personnel availability/,
        });
        if (allowed)
            expect(shortcut).toHaveAttribute("href", "/personnel/availability");
        else expect(shortcut).not.toBeInTheDocument();
    },
);

it("links the dashboard to Restock Requests and counts only open restock previews", async () => {
    state.position = "Inventory Officer";
    state.features = ["Dashboard", "Inventory"];
    show();
    expect(
        screen.getByRole("link", { name: /^Open stock requests\s*0$/ }),
    ).toHaveAttribute("href", "/inventory/requests");
    expect(screen.getByRole("link", { name: "View requests" })).toHaveAttribute(
        "href",
        "/inventory/requests",
    );
    const part = {
        part_UUID: "test-part",
        part_number: "P-1",
        part_name: "Test item",
        unit_of_measure: "unit",
    };
    act(() => {
        add_inventory_request_preview(
            { kind: "CORRECTION", part, quantity: 1, reason: "Count" },
            "Preview reviewer",
        );
        add_inventory_request_preview(
            { kind: "RESTOCK", part, quantity: 3, reason: "Low stock" },
            "Preview requester",
        );
    });
    expect(
        screen.getByRole("link", { name: /^Open stock requests\s*1$/ }),
    ).toBeInTheDocument();
    expect(
        screen.getByText("1 open restock request in this session."),
    ).toBeInTheDocument();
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

it.each([
    "First Officer",
    "Accountable Manager",
    "Inventory Officer",
    "Chief Aircraft Mechanic",
    "Quality Manager",
    "Other staff",
])(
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
            expect(list).toHaveBeenCalledWith(
                expect.objectContaining({ emp_UUID: "e" }),
            );
            expect(
                screen.queryByRole("link", { name: /^Personnel availability/ }),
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
            name: /Personnel availability.*1 available.*1 unavailable/i,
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

it("does not request availability for an account without either read permission", async () => {
    state.position = "Inventory Officer";
    state.features = ["Dashboard"];
    const list = vi
        .spyOn(availability_service, "list")
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 200 });
    try {
        show();
        expect(
            screen.queryByRole("link", { name: /^My availability/ }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("link", { name: /^Personnel availability/ }),
        ).not.toBeInTheDocument();
        expect(list).not.toHaveBeenCalled();
    } finally {
        list.mockRestore();
    }
});

it("does not turn User Accounts permission into staff availability management", async () => {
    state.position = "President / CEO";
    state.features = ["Dashboard", "Availability", "User Accounts"];
    const list = vi
        .spyOn(availability_service, "list")
        .mockResolvedValue({ items: [], total: 0, page: 1, limit: 200 });
    try {
        show();
        expect(
            await screen.findByRole("link", {
                name: /My availability.*Not recorded/i,
            }),
        ).toHaveAttribute("href", "/personnel/availability");
        expect(
            screen.queryByRole("link", { name: /^Personnel availability/ }),
        ).not.toBeInTheDocument();
        expect(list).toHaveBeenCalledWith(
            expect.objectContaining({ emp_UUID: "e" }),
        );
    } finally {
        list.mockRestore();
    }
});
