import {
    has_availability_access,
    has_availability_read_access,
} from "../../personnel/config/availability_access";
import {
    BookOpen,
    CalendarDays,
    CircleAlert,
    ClipboardCheck,
    Package,
    Plane,
    TriangleAlert,
    ShieldCheck,
    Wrench,
    Users,
} from "lucide-react";
import { Fragment } from "react";
import { Link } from "react-router";
import { useAuth } from "../../auth/hooks/auth_context";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import StatusBadge from "../../../shared/components/ui/status_badge";
import { employee_name } from "../../../shared/utils/employee_name";
import {
    get_inventory_access,
    get_workspace,
    is_pilot_or_captain,
} from "../../../shared/components/navigation/workspace";
import { INVENTORY_REQUESTS_PATH } from "../../inventory/constants/inventory_constants";
import useOpenRestockCount from "../hooks/use_open_restock_count";
import AircraftStatusCard from "../components/aircraft_status_card";
import DashboardDate from "../components/dashboard_date";
import dashboard_quick_access from "../components/dashboard_quick_access";
import DashboardOverview, {
    type DashboardSummary,
} from "../components/dashboard_overview";
import DashboardPanel from "../components/dashboard_panel";
import PendingMaintenanceCard from "../components/pending_maintenance_card";
import RecentActivityTable from "../components/recent_activity_table";
import StockAlertsCard from "../components/out_of_stock_card";
import {
    dashboard_list_limit,
    get_dashboard_config,
} from "../config/dashboard_config";
import useDashboardSummary from "../hooks/use_dashboard_summary";
import useRecentComplianceActivity from "../hooks/use_recent_compliance_activity";
import useRecentDocumentActivity from "../hooks/use_recent_document_activity";
import usePilotReminders from "../hooks/use_pilot_reminders";
import "../dashboard.css";

const retry_style =
    "mt-4 min-h-10 min-w-36 rounded-md bg-[#0b2238] px-5 text-sm font-semibold text-white hover:bg-[#183953]";

const stock_actions: Record<string, string> = {
    ISSUE: "Issued",
    RECEIVE: "Received",
    RECEIPT: "Received",
    RETURN: "Returned",
    ADJUSTMENT: "Adjusted",
    TRANSFER: "Transferred",
};

export default function DashboardPage() {
    const { user } = useAuth();
    const workspace = get_workspace(user);
    const pilot = is_pilot_or_captain(user);
    const features = user?.features ?? [];
    const can_manage_inventory = get_inventory_access(user) === "manage";
    const config = get_dashboard_config(
        workspace,
        features,
        can_manage_inventory,
        pilot,
    );
    const show_aircraft_activity =
        workspace === "administrator" && features.includes("Aircraft");
    const compliance_activity = useRecentComplianceActivity(
        show_aircraft_activity ? user?.emp_UUID : undefined,
    );
    const document_activity = useRecentDocumentActivity(
        show_aircraft_activity ? user?.emp_UUID : undefined,
    );
    const uses_requests =
        can_manage_inventory &&
        (config.metrics.includes("requests") ||
            config.panels.includes("requests"));
    const request_count = useOpenRestockCount(
        uses_requests ? (user?.account_UUID ?? user?.emp_UUID) : undefined,
    );
    const uses_inventory = config.panels.includes("stock");
    const uses_availability = config.panels.includes("availability");
    const can_view_availability = has_availability_access(features, pilot);
    const can_read_availability = has_availability_read_access(features, pilot);
    const summary = useDashboardSummary(
        uses_inventory,
        (uses_availability || config.metrics.includes("availability")) &&
            can_read_availability
            ? user?.emp_UUID
            : undefined,
        config.metrics.includes("staff_availability"),
    );
    const reminders = usePilotReminders(
        (workspace === "pilot" || workspace === "pilot_mechanic") &&
            uses_availability &&
            features.includes("Personnel")
            ? user?.emp_UUID
            : undefined,
    );
    const { inventory, transactions } = summary;
    const failed =
        (uses_inventory && inventory.error && transactions.error) ||
        reminders.error;

    function retry() {
        if (uses_inventory && inventory.error) void inventory.reload();
        if (uses_inventory && transactions.error) void transactions.reload();
        if (reminders.error) reminders.reload();
    }

    if (failed) {
        return (
            <section
                aria-labelledby="dashboard_unavailable"
                role="alert"
                className="dashboard grid min-h-72 place-items-center rounded-xl bg-white px-6 py-12 text-center"
            >
                <div>
                    <h2
                        id="dashboard_unavailable"
                        className="text-xl font-bold"
                    >
                        We couldn’t load your records
                    </h2>
                    <p className="mt-4 text-sm text-slate-600">
                        Please try again. You can still use the navigation.
                    </p>
                    <button
                        type="button"
                        onClick={retry}
                        className={retry_style}
                    >
                        Retry
                    </button>
                </div>
            </section>
        );
    }

    if (reminders.loading) return <ScreenLoading label="Loading dashboard…" />;

    const availability = summary.current_availability?.status;
    const dated_licences = [...reminders.licences]
        .filter((row) => row.expiry_date)
        .sort((first, second) =>
            (first.expiry_date ?? "").localeCompare(second.expiry_date ?? ""),
        );
    const licence =
        dated_licences.find(
            (row) =>
                new Date(`${row.expiry_date?.slice(0, 10)}T00:00:00`) >=
                summary.today,
        ) ?? dated_licences.at(-1);
    const expiry = licence?.expiry_date;
    const days_until_expiry = expiry
        ? Math.round(
              (Date.parse(`${expiry.slice(0, 10)}T00:00:00`) -
                  summary.today.getTime()) /
                  86_400_000,
          )
        : Number.NaN;
    const metrics = {
        management: {
            label: "System Management",
            icon: ShieldCheck,
            to: "/administration",
        },
        inventory: {
            label: "Inventory items",
            hint: "Active parts and supplies",
            value: inventory.is_loading
                ? "Loading…"
                : inventory.error
                  ? "Unavailable"
                  : inventory.items.length,
            icon: Package,
            to: "/inventory",
        },
        stock: {
            label: "Stock alerts",
            value: inventory.is_loading
                ? "Loading…"
                : inventory.error
                  ? "Unavailable"
                  : summary.stock_alerts.length,
            icon: CircleAlert,
            to: "/inventory",
            tone: summary.stock_alerts.length ? "warning" : undefined,
        },
        aircraft: {
            label: "Aircraft",
            value: summary.aircraft_state.loading
                ? "Loading..."
                : summary.aircraft_state.error
                  ? "Unavailable"
                  : summary.aircraft_count,
            icon: Plane,
            to: "/aircraft",
        },
        pending: {
            label: "Pending maintenance",
            value: summary.maintenance_state.loading
                ? "Loading..."
                : summary.maintenance_state.error
                  ? "Unavailable"
                  : summary.pending_maintenance.length,
            icon: Wrench,
            to: "/maintenance",
            hint: "AD records and CPCP tasks with a due date or aircraft-hour limit",
        },
        due: {
            label: "Due soon",
            value: summary.maintenance_state.loading
                ? "Loading..."
                : summary.maintenance_state.error
                  ? "Unavailable"
                  : summary.due_count,
            icon: TriangleAlert,
            tone: summary.due_count ? "danger" : undefined,
            to: "/maintenance",
            hint: "Overdue work and tasks due within 30 days",
        },
        requests: {
            label: "Open stock requests",
            value: request_count.loading
                ? "Loading…"
                : (request_count.count ?? "Unavailable"),
            icon: ClipboardCheck,
            to: INVENTORY_REQUESTS_PATH,
        },
        work: {
            label: "Accomplishment records",
            value: summary.maintenance_state.loading
                ? "Loading..."
                : summary.maintenance_state.error
                  ? "Unavailable"
                  : summary.completed_work.length,
            icon: Wrench,
            to: "/maintenance",
        },
        availability: {
            label: "My availability",
            inline_value: true,
            value: (
                <StatusBadge
                    tone={
                        availability === "Available"
                            ? "success"
                            : availability
                              ? "warning"
                              : "neutral"
                    }
                >
                    {summary.availability_state.loading
                        ? "Loading..."
                        : summary.availability_state.error ||
                            !summary.availability_state.enabled
                          ? "Unable to load"
                          : availability || "Not recorded"}
                </StatusBadge>
            ),
            icon: CalendarDays,
            to: can_view_availability ? "/personnel/availability" : undefined,
        },
        staff_availability: {
            label: "Personnel availability",
            value: summary.availability_state.loading ? (
                "Loading…"
            ) : summary.availability_state.error ? (
                "Unable to load"
            ) : (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-medium text-emerald-700">
                        {summary.staff_availability_counts.available} available
                    </span>
                    <span className="font-medium text-red-700">
                        {summary.staff_availability_counts.unavailable}{" "}
                        unavailable
                    </span>
                </div>
            ),
            hint: "Recorded today",
            icon: CalendarDays,
            to: "/personnel/availability",
        },
        checklists: {
            label: "Flight checklists",
            value: "Unavailable",
            icon: ClipboardCheck,
            tone: "warning",
        },
        personnel: {
            label: "Personnel",
            hint: "Personnel directory records",
            value: summary.personnel_state.loading
                ? "Loading..."
                : summary.personnel_state.error
                  ? "Unavailable"
                  : summary.personnel_count,
            icon: Users,
            to: "/personnel",
        },
        logbook: {
            label: "Logbook entries",
            hint: "Recorded flight sectors",
            value: summary.logbook_state.is_loading
                ? "Loading..."
                : summary.logbook_state.error
                  ? "Unavailable"
                  : summary.recent_logbook.length,
            icon: BookOpen,
            to: "/logbook",
        },
    } satisfies Record<(typeof config.metrics)[number], DashboardSummary>;

    const panel_paths = {
        stock: "/inventory",
        aircraft: "/aircraft",
        maintenance: "/maintenance",
        requests: INVENTORY_REQUESTS_PATH,
        work: "/maintenance",
        availability: "/personnel/availability",
        logbook: "/logbook",
    };
    const covered_paths = [
        ...config.metrics
            .map((key) => (metrics[key] as DashboardSummary).to)
            .filter((to): to is string => Boolean(to)),
        ...config.panels.map((key) => panel_paths[key]),
    ];
    const panels = {
        stock: inventory.is_loading ? (
            <DashboardPanel title="Stock alerts">
                <ScreenLoading compact label="Loading inventory…" />
            </DashboardPanel>
        ) : inventory.error ? (
            <DashboardPanel title="Stock alerts">
                <div role="alert">
                    <p className="text-sm text-slate-600">
                        Inventory could not be loaded.
                    </p>
                    <button
                        type="button"
                        className={retry_style}
                        onClick={() => void inventory.reload()}
                    >
                        Retry inventory
                    </button>
                </div>
            </DashboardPanel>
        ) : (
            <StockAlertsCard items={summary.stock_alerts} show_count />
        ),
        logbook: (
            <DashboardPanel
                title="Recent logbook entries"
                footer={{ label: "View logbook", to: "/logbook" }}
            >
                {summary.logbook_state.is_loading ? (
                    <ScreenLoading compact label="Loading logbook..." />
                ) : summary.logbook_state.error ? (
                    <div role="alert">
                        <p className="text-sm text-red-700">
                            {summary.logbook_state.error}
                        </p>
                        <button
                            type="button"
                            className={retry_style}
                            onClick={() => void summary.logbook_state.reload()}
                        >
                            Retry logbook
                        </button>
                    </div>
                ) : summary.recent_logbook.length ? (
                    <ul className="space-y-2">
                        {summary.recent_logbook
                            .slice(0, dashboard_list_limit)
                            .map((row) => (
                                <li
                                    key={row.sector_UUID}
                                    className="rounded-md bg-[#f4f7fa] p-2.5 text-sm"
                                >
                                    <p className="font-semibold">
                                        {row.aircraft.registration} ·{" "}
                                        {row.route}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-600">
                                        <DashboardDate
                                            value={row.flight_date}
                                        />
                                    </p>
                                </li>
                            ))}
                    </ul>
                ) : (
                    <p className="text-sm text-slate-600">
                        No logbook entries recorded.
                    </p>
                )}
            </DashboardPanel>
        ),
        aircraft: (
            <AircraftStatusCard
                data={summary.aircraft_status_data}
                loading={summary.aircraft_state.loading}
                error={summary.aircraft_state.error}
                on_retry={summary.aircraft_state.reload}
            />
        ),
        maintenance: (
            <PendingMaintenanceCard
                maintenance={summary.pending_maintenance}
                show_count
                loading={summary.maintenance_state.loading}
                error={summary.maintenance_state.error}
                on_retry={summary.maintenance_state.reload}
            />
        ),
        requests: (
            <DashboardPanel
                title="Stock requests"
                footer={{ label: "View requests", to: INVENTORY_REQUESTS_PATH }}
            >
                <p className="rounded-md bg-[#f4f7fa] p-2.5 text-sm text-slate-600">
                    {request_count.loading
                        ? "Loading stock requests…"
                        : request_count.count === null
                          ? "Stock requests could not be loaded."
                          : request_count.count === 0
                            ? "No open restock requests."
                            : `${request_count.count} open restock ${request_count.count === 1 ? "request" : "requests"}.`}
                </p>
            </DashboardPanel>
        ),
        work: (
            <DashboardPanel
                title="Recent maintenance"
                footer={{
                    label: "View maintenance",
                    to: "/maintenance",
                }}
            >
                {summary.maintenance_state.loading ? (
                    <ScreenLoading compact label="Loading maintenance..." />
                ) : summary.maintenance_state.error ? (
                    <div role="alert">
                        <p className="text-sm text-red-700">
                            {summary.maintenance_state.error}
                        </p>
                        <button
                            type="button"
                            className={retry_style}
                            onClick={summary.maintenance_state.reload}
                        >
                            Retry maintenance
                        </button>
                    </div>
                ) : summary.completed_work.length ? (
                    <ul className="space-y-2">
                        {summary.completed_work
                            .slice(0, dashboard_list_limit)
                            .map((row) => (
                                <li
                                    key={row.id}
                                    className="rounded-md bg-[#f4f7fa] p-2.5 text-sm"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <Link
                                            to={`/maintenance/${row.id}`}
                                            className="font-semibold text-link"
                                        >
                                            {row.title}
                                        </Link>
                                        <StatusBadge tone="success">
                                            Accomplishment recorded
                                        </StatusBadge>
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600">
                                        {row.aircraft}
                                    </p>
                                </li>
                            ))}
                    </ul>
                ) : (
                    <p className="text-sm text-slate-600">
                        No maintenance accomplishments recorded.
                    </p>
                )}
            </DashboardPanel>
        ),
        availability: (
            <DashboardPanel
                title="My availability & reminders"
                footer={
                    can_view_availability
                        ? {
                              label: "Manage availability",
                              to: "/personnel/availability",
                          }
                        : undefined
                }
            >
                <div className="space-y-2 text-sm">
                    {summary.availability_state.error && (
                        <div role="alert">
                            <p className="text-red-700">
                                {summary.availability_state.error}
                            </p>
                            <button
                                type="button"
                                className={retry_style}
                                onClick={summary.availability_state.reload}
                            >
                                Retry availability
                            </button>
                        </div>
                    )}
                    <div className="rounded-md bg-[#f4f7fa] p-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="font-semibold">Availability</span>
                            {metrics.availability.value}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                            <DashboardDate
                                value={
                                    summary.current_availability?.date ??
                                    summary.today.toISOString()
                                }
                            />
                        </p>
                    </div>
                    <div className="rounded-md bg-[#f4f7fa] p-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <span className="font-semibold">
                                Licence renewal
                            </span>
                            {expiry && days_until_expiry <= 30 && (
                                <StatusBadge
                                    tone={
                                        days_until_expiry < 0
                                            ? "danger"
                                            : "warning"
                                    }
                                >
                                    {days_until_expiry < 0
                                        ? "Expired"
                                        : "Expires soon"}
                                </StatusBadge>
                            )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                            {expiry ? (
                                <>
                                    {licence.license_type.license_type_name} ·{" "}
                                    <DashboardDate value={expiry} />
                                </>
                            ) : (
                                "No renewal date recorded."
                            )}
                        </p>
                    </div>
                </div>
            </DashboardPanel>
        ),
    };
    const activity = {
        inventory: {
            to: "/inventory/history",
            rows: uses_inventory
                ? summary.recent_changes.map((row) => {
                      const type = row.transaction_type.toUpperCase();
                      const part = row.status.part;
                      const action =
                          stock_actions[type] ?? row.transaction_type;
                      return {
                          id: row.transaction_UUID,
                          source: "Inventory" as const,
                          date: row.created_at,
                          activity: (
                              <Link
                                  to={`/inventory/${part.part_UUID}`}
                                  className="text-link"
                              >
                                  {action} {Math.abs(row.quantity_change)}{" "}
                                  {part.part_name}
                              </Link>
                          ),
                          reference: part.part_number || "—",
                          processed_by: row.updater
                              ? employee_name(row.updater)
                              : undefined,
                      };
                  })
                : [],
        },
        maintenance: {
            to: "/maintenance",
            rows: summary.completed_work.map((row) => ({
                id: row.id,
                source: "Maintenance" as const,
                date: row.accomplished_date,
                activity: (
                    <Link to={`/maintenance/${row.id}`} className="text-link">
                        {row.title}
                    </Link>
                ),
                reference: row.aircraft,
                processed_by: row.recorded_by?.trim() || row.performed_by,
            })),
        },
        logbook: {
            to: "/logbook",
            rows: summary.recent_logbook.map((row) => ({
                id: row.sector_UUID,
                source: "Logbook" as const,
                date: row.flight_date,
                activity: `Logbook flight ${row.route}`,
                reference: row.aircraft.registration,
                processed_by: employee_name(row.entered_by),
            })),
        },
    }[config.activity];
    const activity_rows = [
        ...activity.rows,
        ...compliance_activity.rows.map((row) => ({
            id: `aircraft-compliance-${row.audit_UUID}`,
            source: "Aircraft" as const,
            date: row.changed_at,
            activity: (
                <Link
                    to={`/aircraft/${row.aircraft_UUID}?tab=compliance`}
                    className="text-link"
                >
                    {row.requirement} certificate{" "}
                    {row.action === "CREATE" ? "added" : "updated"}
                </Link>
            ),
            reference: row.registration,
            processed_by: row.actor_name || row.actor_username,
        })),
        ...document_activity.rows.map((row) => ({
            id: `aircraft-document-${row.audit_UUID}`,
            source: "Aircraft" as const,
            date: row.changed_at,
            activity: (
                <Link
                    to={`/aircraft/${row.aircraft_UUID}?tab=documents`}
                    className="text-link"
                >
                    {row.action === "CREATE"
                        ? "Aircraft document uploaded"
                        : row.action === "UPDATE"
                          ? "Aircraft document updated"
                          : "Aircraft document removed"}
                </Link>
            ),
            reference: row.registration,
            processed_by: row.actor_name || row.actor_username,
        })),
    ].sort((first, second) => Date.parse(second.date) - Date.parse(first.date));
    const activity_loading =
        config.activity === "maintenance"
            ? summary.maintenance_state.loading
            : config.activity === "logbook"
              ? summary.logbook_state.is_loading
              : uses_inventory && transactions.is_loading;
    const activity_error =
        config.activity === "maintenance"
            ? summary.maintenance_state.error
            : config.activity === "logbook"
              ? summary.logbook_state.error
              : uses_inventory
                ? transactions.error
                : "";
    function retry_activity() {
        if (config.activity === "maintenance")
            summary.maintenance_state.reload();
        else if (config.activity === "logbook")
            void summary.logbook_state.reload();
        else void transactions.reload();
    }

    return (
        <section
            aria-labelledby="page_title"
            className="dashboard @container space-y-3.5"
        >
            <h1 id="page_title" className="sr-only">
                Dashboard
            </h1>
            {(config.metrics.length > 0 || user) && (
                <DashboardOverview
                    summaries={[
                        ...config.metrics.map((key) => metrics[key]),
                        ...dashboard_quick_access(
                            user,
                            covered_paths,
                            Math.max(0, 5 - config.metrics.length),
                        ),
                    ]}
                    today={summary.today}
                />
            )}
            {uses_requests && request_count.error && (
                <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                >
                    <span>Could not load the open stock request count.</span>
                    <button
                        type="button"
                        className="rounded-md px-3 py-2 font-semibold text-[#1d4ed8] hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
                        onClick={request_count.reload}
                    >
                        Retry stock requests
                    </button>
                </div>
            )}
            {config.panels.length > 0 && (
                <div
                    className={`dashboard-grid ${uses_inventory && config.panels.length === 3 ? "dashboard-inventory-layout" : ""}`}
                >
                    {config.panels.map((key) => (
                        <Fragment key={key}>{panels[key]}</Fragment>
                    ))}
                </div>
            )}
            {activity_loading || activity_error ? (
                <DashboardPanel title="Recent activity">
                    {activity_loading ? (
                        <ScreenLoading compact label="Loading activity…" />
                    ) : (
                        <div role="alert">
                            <p className="text-sm text-slate-600">
                                Activity could not be loaded.
                            </p>
                            <button
                                type="button"
                                className={retry_style}
                                onClick={retry_activity}
                            >
                                Retry activity
                            </button>
                        </div>
                    )}
                </DashboardPanel>
            ) : (
                <RecentActivityTable
                    rows={activity_rows}
                    notice={
                        <>
                            {compliance_activity.loading ? (
                                <p
                                    className="mb-2 text-sm text-slate-600"
                                    role="status"
                                >
                                    Loading compliance activity...
                                </p>
                            ) : compliance_activity.error ? (
                                <div
                                    role="alert"
                                    className="mb-2 flex flex-wrap items-center gap-2 text-sm text-slate-600"
                                >
                                    Compliance activity could not be loaded.
                                    <button
                                        type="button"
                                        className="font-semibold text-link"
                                        onClick={compliance_activity.reload}
                                    >
                                        Retry compliance activity
                                    </button>
                                </div>
                            ) : null}
                            {document_activity.loading ? (
                                <p
                                    className="mb-2 text-sm text-slate-600"
                                    role="status"
                                >
                                    Loading document activity...
                                </p>
                            ) : document_activity.error ? (
                                <div
                                    role="alert"
                                    className="mb-2 flex flex-wrap items-center gap-2 text-sm text-slate-600"
                                >
                                    Document activity could not be loaded.
                                    <button
                                        type="button"
                                        className="font-semibold text-link"
                                        onClick={document_activity.reload}
                                    >
                                        Retry document activity
                                    </button>
                                </div>
                            ) : null}
                        </>
                    }
                    history_to={
                        config.activity !== "inventory" ||
                        (uses_inventory && can_manage_inventory)
                            ? activity.to
                            : show_aircraft_activity
                              ? "/aircraft"
                              : undefined
                    }
                />
            )}
        </section>
    );
}
