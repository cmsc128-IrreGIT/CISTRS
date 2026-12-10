import { Bell, Info, PlaneTakeoff } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import FeatureHelp from "../feedback/feature_help";
import { Link, useLocation, useMatch } from "react-router";
import { useAuth } from "../../../features/auth/hooks/auth_context";
import { get_inventory_access, position_label } from "../navigation/workspace";
import ProfileMenu from "./profile_menu";
import { administration_path_active } from "../navigation/administration";
import { WORKSPACE_CONTENT_WIDTH } from "../../styles/layout_styles";

function SettingsDescription() {
    const [open, set_open] = useState(false);
    const id = useId();
    const root = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (!open) return;
        function dismiss_key(event: KeyboardEvent) {
            if (event.key === "Escape") set_open(false);
        }
        function dismiss_pointer(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !root.current?.contains(event.target)
            )
                set_open(false);
        }
        document.addEventListener("keydown", dismiss_key);
        document.addEventListener("pointerdown", dismiss_pointer);
        return () => {
            document.removeEventListener("keydown", dismiss_key);
            document.removeEventListener("pointerdown", dismiss_pointer);
        };
    }, [open]);

    return (
        <span
            ref={root}
            className="relative inline-flex shrink-0"
            onMouseEnter={() => set_open(true)}
            onMouseLeave={(event) => {
                if (!event.currentTarget.contains(document.activeElement))
                    set_open(false);
            }}
        >
            <button
                type="button"
                aria-label="About Settings"
                aria-describedby={id}
                onFocus={() => set_open(true)}
                onBlur={() => set_open(false)}
                onClick={() => set_open(true)}
                className="inline-flex size-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
            >
                <Info size={17} aria-hidden="true" />
            </button>
            <span
                id={id}
                role="tooltip"
                hidden={!open}
                className="absolute top-full left-0 z-50 w-64 max-w-[calc(100vw-8rem)] rounded-lg bg-[#0b2238] px-3 py-2 text-xs leading-5 font-normal text-white shadow-lg"
            >
                Manage your account and workspace preferences.
            </span>
        </span>
    );
}

export default function AppHeader() {
    const { user, logout } = useAuth();
    const dashboard = Boolean(useMatch("/dashboard"));
    const pathname = useLocation().pathname.replace(/\/$/, "");
    const inventory = Boolean(useMatch("/inventory/*"));
    const lookup = inventory && get_inventory_access(user) === "read";
    const aircraft = Boolean(useMatch("/aircraft/*"));
    const maintenance = Boolean(useMatch("/maintenance/*"));
    const logbook = Boolean(useMatch("/logbook/*"));
    const logbook_report = Boolean(useMatch("/logbook/report"));
    const personnel = Boolean(useMatch("/personnel/*"));
    const availability = Boolean(useMatch("/personnel/availability"));
    const notifications = Boolean(useMatch("/notifications/*"));
    const notification_preferences = Boolean(
        useMatch("/notifications/preferences"),
    );
    const user_accounts = Boolean(useMatch("/users/*"));
    const audit_trail = Boolean(useMatch("/audit/*"));
    const administration = administration_path_active(pathname);
    const profile = Boolean(useMatch("/profile"));
    const settings = Boolean(useMatch("/settings"));
    const help = Boolean(useMatch("/help"));
    const aligned_workspace =
        dashboard ||
        inventory ||
        aircraft ||
        maintenance ||
        logbook ||
        personnel ||
        administration ||
        profile ||
        settings ||
        notifications ||
        help;
    const workspace_header = aligned_workspace;
    const title = administration
        ? "System Management"
        : settings
          ? "Settings"
          : dashboard
            ? "Dashboard"
            : aircraft
              ? "Aircraft"
              : maintenance
                ? "Maintenance"
                : logbook
                  ? logbook_report
                      ? "Logbook report preview"
                      : "Aircraft Logbook"
                  : personnel
                    ? availability
                        ? "Personnel availability"
                        : "Personnel"
                    : profile
                      ? "My profile"
                      : notifications
                        ? notification_preferences
                            ? "Notification preferences"
                            : "Notifications"
                        : help
                          ? "Help & guides"
                          : lookup
                            ? "Stock availability"
                            : "Inventory";
    const guide_id = (
        [
            [dashboard, "dashboard"],
            [aircraft, "aircraft"],
            [maintenance, "maintenance"],
            [logbook, "logbook"],
            [personnel, "personnel"],
            [user_accounts, "accounts"],
            [audit_trail, "audit"],
            [pathname === "/administration/reference-data", "reference_data"],
            [administration, "system_management"],
            [notifications, "notifications"],
            [inventory, "inventory"],
        ] as const
    ).find(([matches]) => matches)?.[1];
    return (
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white">
            <div
                className={`flex h-full items-center justify-between ${administration ? "gap-1 sm:gap-3" : "gap-3"} ${aligned_workspace ? WORKSPACE_CONTENT_WIDTH : "px-4 sm:px-6"}`}
            >
                {workspace_header && (
                    <div
                        className={`flex min-w-0 items-center ${administration ? "gap-0 sm:gap-2" : "gap-2"}`}
                    >
                        <span
                            className={`min-w-0 leading-tight font-bold text-[#0b2238] sm:text-[1.375rem] ${administration ? "text-base" : "text-lg"}`}
                        >
                            {title}
                        </span>
                        {settings && <SettingsDescription />}
                        {guide_id &&
                            !notification_preferences &&
                            !lookup &&
                            pathname !== "/inventory/changes" && (
                                <FeatureHelp
                                    title={
                                        audit_trail
                                            ? "Activity Log"
                                            : user_accounts
                                              ? "User Accounts"
                                              : pathname ===
                                                  "/administration/reference-data"
                                                ? "Reference data"
                                                : title
                                    }
                                    guide_id={guide_id}
                                />
                            )}
                    </div>
                )}
                <Link
                    to="/dashboard"
                    aria-label="CISTRS dashboard"
                    className={`${workspace_header ? "hidden" : "flex"} items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 md:hidden`}
                >
                    <span className="flex size-9 items-center justify-center rounded-xl bg-[#0b2238] text-white">
                        <PlaneTakeoff
                            size={22}
                            strokeWidth={1.8}
                            aria-hidden="true"
                        />
                    </span>

                    <span className="text-lg font-bold tracking-tight text-[#0b2238]">
                        CISTRS
                    </span>
                </Link>

                <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
                    {user?.features.includes("Notifications") && (
                        <Link
                            to="/notifications"
                            aria-label="Open notifications"
                            title="Notifications"
                            className={`flex size-11 items-center justify-center rounded-xl transition-colors hover:bg-[#eaf0ff] hover:text-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-[#1d4ed8] ${notifications ? "bg-[#eaf0ff] text-[#1d4ed8]" : "text-slate-500"}`}
                        >
                            <Bell
                                size={workspace_header ? 18 : 21}
                                strokeWidth={1.8}
                                aria-hidden="true"
                            />
                        </Link>
                    )}

                    <div
                        className={
                            workspace_header
                                ? ""
                                : "border-l border-slate-200 pl-2 sm:pl-3"
                        }
                    >
                        <ProfileMenu
                            photo_url={user?.photo_url}
                            display_name={
                                user?.full_name?.trim() ||
                                user?.username ||
                                "Account"
                            }
                            role={position_label(user)}
                            compact={workspace_header}
                            on_logout={logout}
                        />
                    </div>
                </div>
            </div>
        </header>
    );
}
