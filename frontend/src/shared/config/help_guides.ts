import {
    Bell,
    BookOpen,
    CircleCheck,
    ClipboardCheck,
    Download,
    LayoutDashboard,
    Database,
    Settings,
    Menu,
    Package,
    Plane,
    ShieldCheck,
    UsersRound,
    Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type GuideStep = { title: string; text: string };

export type HelpGuide = {
    label: string;
    title: string;
    description: string;
    icon: LucideIcon;
    steps?: readonly GuideStep[];
    note?: string;
    close_label?: string;
};

export const help_guides = {
    inventory: {
        label: "Inventory",
        title: "Inventory: quick guide",
        icon: Package,
        description:
            "Find parts, check quantities, and review stock movements.",
        steps: [
            {
                title: "Find a part",
                text: "In Parts & Supplies, search by part name or number. Filter by location, category when available, and stock status.",
            },
            {
                title: "Review stock and movements",
                text: "Open a part to see its current quantity and locations. Use Stock History to review receipts, issues, and adjustments.",
            },
            {
                title: "Record a stock change",
                text: "From item details, choose Receive stock, Issue stock, or the available stock action. Complete required fields, correct any inline errors, then review and confirm.",
            },
        ],
        note: "Stock availability reflects quantity. Aircraft-use approval follows a separate process.",
    },
    personnel: {
        label: "Personnel",
        title: "Personnel: quick guide",
        icon: UsersRound,
        description:
            "Find staff, review permitted profiles and documents, and record availability.",
        steps: [
            {
                title: "Find a person",
                text: "Open the Directory and search by name or employee ID. Filter by department or position.",
            },
            {
                title: "Record availability",
                text: "Open Availability or My Availability. Authorized managers can record staff availability; pilots can record their own dates or eligible date ranges.",
            },
            {
                title: "Review documents",
                text: "Open a staff profile and choose Documents or the relevant qualification tab. Available records and actions depend on your access.",
            },
        ],
        note: "Saved availability and documents are stored in the system. Availability is not a substitute for qualification or licence checks.",
    },
    aircraft: {
        label: "Aircraft",
        title: "Aircraft records: quick guide",
        icon: Plane,
        description: "Review aircraft status, tasks, and compliance records.",
        steps: [
            {
                title: "Find an aircraft",
                text: "Open Aircraft and choose a registration from the fleet list.",
            },
            {
                title: "Review its records",
                text: "Open Maintenance, Status History, Compliance or Documents to view the selected aircraft’s records. Assigned parts are available with the relevant permission.",
            },
            {
                title: "Record a status update",
                text: "Choose Update status when available. Select the recorded status and enter current aircraft hours. Status changes are recorded automatically in Status History.",
            },
        ],
        note: "A recorded status or maintenance entry does not certify an aircraft for flight.",
    },
    logbook: {
        label: "Logbook",
        title: "Logbook: quick guide",
        icon: BookOpen,
        description:
            "Find flight entries, record flight sectors, and export reports.",
        steps: [
            {
                title: "Find a logbook entry",
                text: "Search the logbook and filter by aircraft and flight date.",
            },
            {
                title: "Add or edit an entry",
                text: "Choose Add flight. Complete the flight, aircraft, crew and required sector details, then review before saving.",
            },
            {
                title: "Prepare a report",
                text: "Choose Export records, select an aircraft and date range, and prepare the CSV for download.",
            },
        ],
        note: "Check flight information before saving. Follow the appropriate operational process for reported defects.",
    },
    notifications: {
        label: "Notifications",
        title: "Notifications: quick guide",
        icon: Bell,
        description:
            "Filter alerts, open linked records, and update read status.",
        steps: [
            {
                title: "Choose All or Unread",
                text: "All shows the full inbox. Unread shows alerts you still need to review.",
            },
            {
                title: "Filter by feature",
                text: "Use the feature dropdown to narrow the alerts.",
            },
            {
                title: "Open a record and mark the alert",
                text: "Select the alert title to open the linked table. Use the row icon to mark the alert as read or unread.",
            },
        ],
        note: "Read status is saved in the system. In Settings → Notifications you can choose the default inbox view for this browser. Delivery remains organization-managed.",
    },
    accounts: {
        label: "User Accounts",
        title: "User management: quick guide",
        icon: ShieldCheck,
        description:
            "Create sign-in accounts and review their assigned access.",
        steps: [
            {
                title: "Create an account",
                text: "Open System Management → User Accounts. Choose Add account, select an eligible employee, then enter the required account information.",
            },
            {
                title: "Review access",
                text: "Open Manage to review the linked employee, position, and account status. Live access follows the position.",
            },
            {
                title: "Manage access",
                text: "Use Change permissions or the account status action when available. Review and confirm changes before saving.",
            },
        ],
        note: "Saved permission and account-status changes affect live access. Only authorized users may manage accounts.",
    },
    audit: {
        label: "Activity Log",
        title: "Activity Log: quick guide",
        icon: ClipboardCheck,
        description:
            "Review successful changes to system records and the users who performed them.",
        steps: [
            {
                title: "Search events",
                text: "Search by action, affected record, summary, or user.",
            },
            {
                title: "Review an event",
                text: "Each entry shows when the change occurred, what record was affected, and who performed it.",
            },
        ],
        note: "Open System Management → Activity Log. The log is read-only and requires the assigned Audit Trail permission.",
    },
    dashboard: {
        label: "Dashboard",
        title: "Dashboard: quick guide",
        icon: LayoutDashboard,
        description: "Read summaries and open the records they describe.",
        steps: [
            {
                title: "Read the summaries",
                text: "Review the cards available to your role, including stock, aircraft, and recent work where assigned.",
            },
            {
                title: "Review the chart",
                text: "Use the chart and legend to compare aircraft statuses where fleet information is available.",
            },
            {
                title: "Open the source",
                text: "Follow a card or table link to review the records behind a summary.",
            },
        ],
        note: "Dashboard cards depend on your assigned access and the records available to the feature.",
    },
    maintenance: {
        label: "Maintenance",
        title: "Maintenance: quick guide",
        icon: Wrench,
        description:
            "Find Airworthiness Directive records and CPCP tasks, and review due status.",
        steps: [
            {
                title: "Find a maintenance record",
                text: "Choose Overview, AD Records or CPCP Tasks. Filter by aircraft, due status, or the available search fields.",
            },
            {
                title: "Add or edit a record",
                text: "Choose Add AD record or Add CPCP task. Select the aircraft and responsible employee, complete required details, then save.",
            },
            {
                title: "Review related records",
                text: "Open View details to review the selected record, scheduled dates and hours, and its due status.",
            },
        ],
        note: "A recorded maintenance entry is separate from approval to return an aircraft to service.",
    },
    system_management: {
        label: "System Management",
        title: "System Management: quick guide",
        icon: ShieldCheck,
        description:
            "Manage accounts, reference data and activity records according to your permissions.",
        steps: [
            {
                title: "Open the workspace",
                text: "Choose System Management in the sidebar, Manage in the mobile bar, or System Management in More. Only permitted sections are available.",
            },
            {
                title: "Choose a section",
                text: "User Accounts manages sign-in access. Reference data manages approved values in forms. Activity Log shows recorded system changes.",
            },
            {
                title: "Return to your workspace",
                text: "Use Back to Dashboard from the first section, or select another permitted section.",
            },
        ],
    },
    reference_data: {
        label: "Reference data",
        title: "Reference data: quick guide",
        icon: Database,
        description:
            "Manage approved categories, units, locations and other operational choices.",
        steps: [
            {
                title: "Find a catalog",
                text: "Open System Management → Reference data and choose a module or catalog.",
            },
            {
                title: "Manage a value",
                text: "Use the add action or Enable and Disable controls where available. Review the value before confirming.",
            },
            {
                title: "Keep historical records",
                text: "Disabled values stay in existing records but are unavailable for new selections. Protected system values cannot be disabled.",
            },
        ],
    },
    settings: {
        label: "Settings",
        title: "Settings: quick guide",
        icon: Settings,
        description:
            "Review your account and personalize the workspace on this browser.",
        steps: [
            {
                title: "Account",
                text: "Review your account information and request password assistance if needed.",
            },
            {
                title: "Display",
                text: "Choose an expanded or collapsed sidebar, its left or right placement, and the Back button position for mobile and tablet. Back defaults to Right; desktop breadcrumbs are unchanged.",
            },
            {
                title: "Notifications",
                text: "If you have Notifications access, choose All notifications or Unread only as the default inbox view. Delivery is managed by the organization.",
            },
        ],
        note: "Display and inbox-view preferences are saved in this browser.",
    },
    navigation: {
        label: "Mobile and tablet navigation",
        title: "Mobile and tablet navigation: quick guide",
        icon: Menu,
        description: "Find role-relevant shortcuts and return to parent pages.",
        steps: [
            {
                title: "Mobile shortcuts",
                text: "The bottom bar prioritizes permitted modules for your position. Open More for other permitted modules, Settings and Help & guides.",
            },
            {
                title: "Tablet navigation",
                text: "Use the sidebar and the Back button above the workspace. Back uses the nearest parent page, rather than browser history.",
            },
            {
                title: "Choose your preferred side",
                text: "Open Settings → Display → Back button position to choose Left or Right.",
            },
        ],
    },
    export: {
        label: "Export stock movements",
        title: "Export stock movements",
        icon: Download,
        description:
            "Export uses the current Stock History filters. Check the date range and movement type before you download.",
        note: "The CSV includes all matching rows available in Stock History, including rows on other pages.",
    },
    required: {
        label: "Required fields",
        title: "Check the required fields",
        icon: CircleCheck,
        description:
            "Complete the fields marked with an asterisk before saving. If a field has an error, follow the message beneath it. Your entries stay in the form while you make corrections.",
        close_label: "Back to form",
    },
} satisfies Record<string, HelpGuide>;

export type HelpGuideId = keyof typeof help_guides;

export const feature_guide_ids = [
    "inventory",
    "personnel",
    "aircraft",
    "logbook",
    "notifications",
    "system_management",
    "accounts",
    "reference_data",
    "audit",
    "settings",
    "dashboard",
    "maintenance",
] as const;
export const task_guide_ids = ["navigation", "export", "required"] as const;
