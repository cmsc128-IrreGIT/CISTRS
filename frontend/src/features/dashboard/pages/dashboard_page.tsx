import {
    has_availability_access,
    has_availability_read_access,
} from "../../personnel/config/availability_access";
import {
    BookOpen,
    CalendarDays,
    Clock,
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
import { matches_maintenance_view } from "../../maintenance/utils/maintenance_record_view";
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
import RecentActivityTable, {
    type ActivityView,
} from "../components/recent_activity_table";
import StockAlertsCard from "../components/out_of_stock_card";
import {
    dashboard_list_limit,
    get_dashboard_config,
} from "../config/dashboard_config";
import useDashboardSummary from "../hooks/use_dashboard_summary";
import useRecentComplianceActivity from "../hooks/use_recent_compliance_activity";
import useRecentDocumentActivity from "../hooks/use_recent_document_activity";
import usePilotReminders from "../hooks/use_pilot_reminders";
import RestockMonitorCard from "../components/restock_monitor_card";
import PersonalRemindersCard from "../components/personal_reminders_card";
import LatestFlightCard from "../components/latest_flight_card";
import QualificationAlertsCard from "../components/qualification_alerts_card";
import {
    useRecentAuditActivity,
    useRecentRestockActivity,
    useFlightReminders,
    useQualificationReminders,
} from "../hooks/use_recent_system_activity";
import {
    curated_audit_rows,
    dashboard_audit_sources,
    restock_activity_rows,
} from "../utils/dashboard_recent_activity";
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
    const show_aircraft_activity = features.includes("Aircraft");
    const audit_sources = dashboard_audit_sources(features);
    const account_key = user?.account_UUID ?? user?.emp_UUID;
    const audit_activity = useRecentAuditActivity(
        audit_sources.length ? account_key : undefined,
    );
    const restock_activity = useRecentRestockActivity(
        can_manage_inventory ? account_key : undefined,
    );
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
    // Keep the two personal panels together, without changing other role layouts.
    const split_pilot_panels = pilot && uses_availability;
    const operational_panels = split_pilot_panels
        ? config.panels.filter((key) => key !== "availability")
        : config.panels;
    const can_view_availability = has_availability_access(features, pilot);
    const can_read_availability = has_availability_read_access(features, pilot);
    const summary = useDashboardSummary(
        uses_inventory,
        (uses_availability || config.metrics.includes("availability")) &&
            can_read_availability
            ? user?.emp_UUID
            : undefined,
        config.metrics.includes("staff_availability"),
        features.includes("Inventory"),
    );
    const reminders = usePilotReminders(
        uses_availability && pilot ? user?.emp_UUID : undefined,
        account_key,
    );
    const show_flight =
        uses_availability &&
        pilot &&
        features.includes("Logbook") &&
        features.includes("Notifications");
    const flight = useFlightReminders(show_flight ? account_key : undefined);
    const qualification = useQualificationReminders(
        config.panels.includes("qualification_alerts")
            ? account_key
            : undefined,
    );
    const { inventory, transactions } = summary;
    const failed = uses_inventory && inventory.error && transactions.error;

    function retry() {
        if (uses_inventory && inventory.error) void inventory.reload();
        if (uses_inventory && transactions.error) void transactions.reload();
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
    const availability = summary.current_availability?.status;
    const overdue_tasks = summary.pending_maintenance.filter((row) =>
        matches_maintenance_view(row, "overdue"),
    ).length;
    const due_soon_tasks = summary.pending_maintenance.filter((row) =>
        matches_maintenance_view(row, "soon"),
    ).length;
    const monthly_work = summary.completed_work.filter((row) =>
        matches_maintenance_view(row, "month", summary.today),
    ).length;
    function maintenance_count(count: number) {
        return summary.maintenance_state.loading
            ? "Loading..."
            : summary.maintenance_state.error
              ? "Unavailable"
              : count;
    }
    const metrics = {
        overdue_tasks: {
            label: "Overdue tasks",
            value: maintenance_count(overdue_tasks),
            icon: TriangleAlert,
            tone:
                !summary.maintenance_state.loading &&
                !summary.maintenance_state.error &&
                overdue_tasks > 0
                    ? "danger"
                    : undefined,
            to: "/maintenance?view=overdue",
        },
        due_soon_tasks: {
            label: "Due soon",
            detail: "30 days / 20 flight hrs",
            hint: "Not overdue; within 30 calendar days or 20 remaining flight hours",
            value: maintenance_count(due_soon_tasks),
            icon: Clock,
            tone:
                !summary.maintenance_state.loading &&
                !summary.maintenance_state.error &&
                due_soon_tasks > 0
                    ? "warning"
                    : undefined,
            to: "/maintenance?view=soon",
        },
        monthly_work: {
            label: "Accomplishments",
            detail: "This month",
            hint: "AD and CPCP records with a latest accomplishment date this month",
            value: maintenance_count(monthly_work),
            icon: ClipboardCheck,
            to: "/maintenance?view=month",
        },
        management: {
            label: "System Management",
            icon: ShieldCheck,
            to: "/administration",
        },
        inventory: {
            label: "Active inventory items",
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
            label: "Maintenance due",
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
                    variant="prominent"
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
            label: "Today's availability",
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
            label: "Total personnel",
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
        qualification_alerts: "/notifications",
    };
    const covered_paths = [
        ...config.metrics
            .map((key) => (metrics[key] as DashboardSummary).to?.split("?")[0])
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
                aircraft={summary.aircraft_state.aircraft}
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
            <RestockMonitorCard
                key={account_key}
                account_id={can_manage_inventory ? account_key : undefined}
            />
        ),
        qualification_alerts: (
            <QualificationAlertsCard key={account_key} feed={qualification} />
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
                    <div
                        role="region"
                        aria-label="Recent maintenance accomplishments"
                        tabIndex={0}
                        className="thin-scrollbar dashboard-scroll dashboard-maintenance-list rounded-md"
                    >
                        <ul className="space-y-2">
                            {summary.completed_work.map((row) => (
                                <li
                                    key={row.id}
                                    className="dashboard-maintenance-entry rounded-md bg-[#f4f7fa] p-2.5"
                                >
                                    <div className="min-w-0">
                                        <Link
                                            to={`/maintenance/${row.id}`}
                                            className="dashboard-maintenance-entry-title text-sm font-semibold text-link"
                                            title={row.title}
                                        >
                                            {row.title}
                                        </Link>
                                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
                                            <Plane
                                                size={13}
                                                aria-hidden="true"
                                                className="shrink-0"
                                            />
                                            <span>
                                                {row.aircraft ||
                                                    "Unassigned aircraft"}
                                            </span>
                                            {row.maintenance_type && (
                                                <>
                                                    <span aria-hidden="true">
                                                        ·
                                                    </span>
                                                    <span>
                                                        {row.maintenance_type}
                                                    </span>
                                                </>
                                            )}
                                        </p>
                                    </div>
                                    <div className="dashboard-maintenance-entry-meta">
                                        <div className="flex justify-end">
                                            <StatusBadge tone="success">
                                                Accomplished
                                            </StatusBadge>
                                        </div>
                                        <p className="text-xs text-slate-600">
                                            Performed:{" "}
                                            <DashboardDate
                                                value={row.accomplished_date}
                                            />
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : (
                    <p className="text-sm text-slate-600">
                        No maintenance accomplishments recorded.
                    </p>
                )}
            </DashboardPanel>
        ),
        availability: (
            <PersonalRemindersCard
                latest_flight={
                    split_pilot_panels &&
                    features.includes("Logbook") &&
                    user?.emp_UUID ? (
                        <LatestFlightCard
                            records={summary.recent_logbook}
                            employee_id={user.emp_UUID}
                            loading={summary.logbook_state.is_loading}
                            error={summary.logbook_state.error}
                            reload={summary.logbook_state.reload}
                        />
                    ) : null
                }
                split={split_pilot_panels}
                key={`${account_key}:${show_flight}:${split_pilot_panels}`}
                today={summary.today}
                employee_id={user?.emp_UUID}
                value={metrics.availability.value}
                records={summary.availability_state.records}
                availability_loading={summary.availability_state.loading}
                availability_error={summary.availability_state.error}
                reload_availability={summary.availability_state.reload}
                reminders={reminders}
                flight={flight}
                show_flight={show_flight}
            />
        ),
    };
    const activity = {
        inventory: {
            to: "/inventory/history",
            rows: features.includes("Inventory")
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
    };
    const own_availability_activity =
        uses_availability && pilot && !audit_sources.includes("Availability")
            ? summary.availability_state.records
                  .filter(
                      (row) =>
                          row.personnel === user?.emp_UUID &&
                          Number.isFinite(Date.parse(row.updated_at)),
                  )
                  .map((row) => ({
                      id: `personal-availability-${row.id}`,
                      source: "Availability" as const,
                      date: row.updated_at,
                      activity: (
                          <Link
                              className="text-link"
                              to="/personnel/availability"
                          >
                              {row.status} recorded
                          </Link>
                      ),
                      reference: row.date,
                  }))
            : [];
    const activity_rows = [
        ...own_availability_activity,
        ...activity.inventory.rows,
        ...(can_manage_inventory
            ? restock_activity_rows(restock_activity.rows)
            : []),
        ...curated_audit_rows(audit_activity.rows, audit_sources),
        ...(features.includes("Maintenance") ? activity.maintenance.rows : []),
        ...(features.includes("Logbook") ? activity.logbook.rows : []),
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
    function activity_notice(
        source: string,
        loading: boolean,
        error: unknown,
        reload: () => void,
    ) {
        if (loading)
            return (
                <p role="status" className="mb-2 text-sm text-slate-600">
                    Loading {source.toLowerCase()} activity…
                </p>
            );
        if (!error) return null;
        return (
            <div
                role="alert"
                className="mb-2 flex flex-wrap items-center gap-2 text-sm text-slate-600"
            >
                {source} activity could not be loaded.
                <button
                    type="button"
                    className="font-semibold text-link"
                    onClick={reload}
                >
                    Retry {source.toLowerCase()} activity
                </button>
            </div>
        );
    }
    const activity_views: ActivityView[] = [];
    if (features.includes("Inventory"))
        activity_views.push({
            source: "Inventory",
            history_to: can_manage_inventory
                ? activity.inventory.to
                : "/inventory",
            notice: (
                <>
                    {activity_notice(
                        "Inventory",
                        transactions.is_loading,
                        transactions.error,
                        () => {
                            void transactions.reload();
                        },
                    )}
                    {can_manage_inventory &&
                        activity_notice(
                            "Restock",
                            restock_activity.loading,
                            restock_activity.error,
                            restock_activity.reload,
                        )}
                </>
            ),
        });
    if (show_aircraft_activity)
        activity_views.push({
            source: "Aircraft",
            history_to: "/aircraft",
            notice: (
                <>
                    {activity_notice(
                        "Compliance",
                        compliance_activity.loading,
                        compliance_activity.error,
                        compliance_activity.reload,
                    )}
                    {activity_notice(
                        "Document",
                        document_activity.loading,
                        document_activity.error,
                        document_activity.reload,
                    )}
                </>
            ),
        });
    if (features.includes("Maintenance"))
        activity_views.push({
            source: "Maintenance",
            history_to: activity.maintenance.to,
            notice: activity_notice(
                "Maintenance",
                summary.maintenance_state.loading,
                summary.maintenance_state.error,
                summary.maintenance_state.reload,
            ),
        });
    if (features.includes("Logbook"))
        activity_views.push({
            source: "Logbook",
            history_to: activity.logbook.to,
            notice: activity_notice(
                "Logbook",
                summary.logbook_state.is_loading,
                summary.logbook_state.error,
                () => {
                    void summary.logbook_state.reload();
                },
            ),
        });
    for (const source of [
        "Personnel",
        "Availability",
        "System Management",
    ] as const) {
        if (audit_sources.includes(source))
            activity_views.push({ source, history_to: "/audit" });
    }
    if (uses_availability && pilot && !audit_sources.includes("Availability"))
        activity_views.push({
            source: "Availability",
            history_to: "/personnel/availability",
            notice: activity_notice(
                "Availability",
                summary.availability_state.loading,
                summary.availability_state.error,
                summary.availability_state.reload,
            ),
        });
    const preferred_activity =
        activity_views.find(
            ({ source }) => source.toLowerCase() === config.activity,
        ) ?? activity_views[0];
    const can_view_audit = features.includes("Audit Trail");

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
                    balanced_four={workspace === "mechanic"}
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
            {split_pilot_panels && (
                <div className="dashboard-pilot-panels">
                    {panels.availability}
                </div>
            )}
            {operational_panels.length > 0 && (
                <div
                    className={`dashboard-grid ${uses_inventory && operational_panels.length === 3 ? "dashboard-inventory-layout" : ""}`}
                    data-compact-maintenance={
                        workspace === "mechanic" &&
                        operational_panels.length === 2 &&
                        operational_panels.includes("work") &&
                        operational_panels.includes("maintenance")
                            ? "true"
                            : undefined
                    }
                >
                    {operational_panels.map((key) => (
                        <Fragment key={key}>{panels[key]}</Fragment>
                    ))}
                </div>
            )}
            <RecentActivityTable
                key={JSON.stringify([
                    user?.account_UUID,
                    activity_views.map(({ source }) => source),
                ])}
                rows={activity_rows}
                notice={
                    audit_sources.length > 0
                        ? activity_notice(
                              "Audit",
                              audit_activity.loading,
                              audit_activity.error,
                              audit_activity.reload,
                          )
                        : undefined
                }
                views={activity_views}
                history_to={
                    can_view_audit ? "/audit" : preferred_activity?.history_to
                }
                history_label={
                    can_view_audit
                        ? "View activity log"
                        : activity_views.length > 1 && preferred_activity
                          ? `View ${preferred_activity.source.toLowerCase()} history`
                          : "View history"
                }
            />
        </section>
    );
}
