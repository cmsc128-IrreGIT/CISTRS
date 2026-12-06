import {
    Database,
    ChevronRight,
    Bell,
    LockKeyhole,
    Monitor,
    UserRound,
} from "lucide-react";
import ReferenceDataPanel from "../components/reference_data_panel";
import { useState } from "react";
import {
    get_default_inbox_view,
    save_default_inbox_view,
} from "../../notifications/config/inbox_preference";
import type { InboxView } from "../../notifications/config/inbox_preference";
import { Link, Navigate, useSearchParams } from "react-router";
import { useAuth } from "../../auth/hooks/auth_context";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import WorkspaceTabs from "../../../shared/components/navigation/workspace_tabs";
import Card from "../../../shared/components/ui/card";
import StyledSelect from "../../../shared/components/ui/styled_select";
import { button_styles } from "../../../shared/styles/button_styles";
import useSidebarPreference, {
    set_sidebar_collapsed,
    useSidebarPosition,
    set_sidebar_position,
} from "../../../shared/hooks/use_sidebar_preference";
import { workspace_tab_style } from "../../../shared/styles/tab_styles";

// Retain the workspace tab pattern while making inactive Settings tabs distinct.
function settings_tab_style(active: boolean) {
    return `${workspace_tab_style(active)} border border-b-0 ${active ? "border-[#152e45]" : "border-slate-300 bg-white! hover:bg-slate-100!"}`;
}

const tabs = [
    { id: "account", label: "Account", icon: UserRound },
    { id: "display", label: "Display", icon: Monitor },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "reference-data", label: "Reference data", icon: Database },
] as const;

function InboxPreferences({ account_id }: { account_id: string }) {
    const [view, set_view] = useState(() => get_default_inbox_view(account_id));
    const [feedback, set_feedback] = useState("");

    function change_view(next: InboxView) {
        if (save_default_inbox_view(account_id, next)) {
            set_view(next);
            set_feedback("Preference saved on this browser.");
        } else {
            set_feedback(
                "Could not save this preference. Browser storage may be unavailable.",
            );
        }
    }

    return (
        <Card title="Inbox preferences">
            <div className="grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_10rem]">
                <div>
                    <label
                        htmlFor="default_inbox_view"
                        className="text-sm font-semibold text-[#0b2238]"
                    >
                        Default notification view
                    </label>
                    <p
                        id="inbox_view_note"
                        className="mt-1 text-sm text-slate-600"
                    >
                        Choose the filter used when you open your inbox.
                    </p>
                </div>
                <div className="w-full min-w-0">
                    <StyledSelect
                        id="default_inbox_view"
                        aria-describedby="inbox_view_note"
                        value={view}
                        options={[
                            { value: "all", label: "All notifications" },
                            { value: "unread", label: "Unread only" },
                        ]}
                        on_change={(next) =>
                            change_view(next === "unread" ? "unread" : "all")
                        }
                        className="min-h-11"
                    />
                </div>
            </div>
            <p
                role="status"
                className={feedback ? "mt-2 text-xs text-slate-600" : "sr-only"}
            >
                {feedback}
            </p>
            <div className="mt-4 border-t border-slate-200 pt-4">
                <Link
                    to="/notifications"
                    className={button_styles(
                        "secondary",
                        "w-full max-w-full whitespace-normal text-center @lg/settings:w-auto",
                    )}
                >
                    Open notifications
                    <ChevronRight
                        size={16}
                        className="shrink-0"
                        aria-hidden="true"
                    />
                </Link>
            </div>
        </Card>
    );
}

export default function SettingsPage() {
    const [params] = useSearchParams();
    const { user } = useAuth();
    const collapsed = useSidebarPreference();
    const sidebar_position = useSidebarPosition();
    const can_manage_reference_data =
        user?.features.includes("User Accounts") ?? false;
    const visible_tabs = tabs.filter(
        (tab) => tab.id !== "reference-data" || can_manage_reference_data,
    );
    const current =
        visible_tabs.find((tab) => tab.id === params.get("tab")) ?? tabs[0];
    const can_read_notifications =
        user?.features.includes("Notifications") ?? false;

    if (params.get("tab") === "reference-data" && !can_manage_reference_data) {
        return (
            <Navigate
                to="/403"
                replace
                state={{ source: "reference-data" }}
            />
        );
    }

    return (
        <section
            aria-labelledby="page_title"
            className="@container/settings min-w-0 space-y-4"
        >
            <WorkspaceBreadcrumbs current="Settings" />
            <h1 id="page_title" className="sr-only">
                Settings
            </h1>
            <WorkspaceTabs label="Settings sections" className="mb-3">
                {visible_tabs.map(({ id, label, icon: Icon }) => (
                    <Link
                        key={id}
                        to={
                            id === "account"
                                ? "/settings"
                                : "/settings?tab=" + id
                        }
                        aria-current={current.id === id ? "page" : undefined}
                        className={settings_tab_style(current.id === id)}
                    >
                        <Icon
                            size={16}
                            aria-hidden="true"
                            className="hidden shrink-0 @sm/settings:block"
                        />
                        {label}
                    </Link>
                ))}
            </WorkspaceTabs>
            {current.id === "account" && (
                <div className="space-y-4">
                    {user && (
                        <Card title="Account information">
                            <div className="grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_auto]">
                                <div className="flex min-w-0 items-center gap-3">
                                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#0b2238]">
                                        <UserRound
                                            size={22}
                                            aria-hidden="true"
                                        />
                                    </span>
                                    <div className="min-w-0">
                                        <h3 className="wrap-anywhere font-semibold text-[#0b2238]">
                                            {user.full_name?.trim() ||
                                                user.username}
                                        </h3>
                                        <p className="text-sm text-slate-600">
                                            {user.position.position_name}
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    to="/profile"
                                    className={button_styles(
                                        "secondary",
                                        "w-full max-w-full whitespace-normal text-center @lg/settings:w-auto",
                                    )}
                                >
                                    View my profile
                                    <ChevronRight
                                        size={16}
                                        className="shrink-0"
                                        aria-hidden="true"
                                    />
                                </Link>
                            </div>
                            <dl className="mt-4 divide-y divide-slate-200 border-t border-slate-200 text-sm">
                                <div className="flex flex-wrap justify-between gap-2 py-3">
                                    <dt className="text-slate-600">Username</dt>
                                    <dd className="min-w-0 wrap-anywhere font-medium text-[#0b2238]">
                                        {user.username}
                                    </dd>
                                </div>
                                <div className="flex flex-wrap justify-between gap-2 pt-3">
                                    <dt className="text-slate-600">Session</dt>
                                    <dd className="font-medium text-green-700">
                                        Signed in
                                    </dd>
                                </div>
                            </dl>
                        </Card>
                    )}
                    <Card title="Security">
                        <div className="grid min-w-0 grid-cols-1 items-start gap-3 @sm/settings:grid-cols-[auto_minmax(0,1fr)]">
                            <span className="w-fit shrink-0 rounded-lg bg-slate-100 p-3 text-slate-600">
                                <LockKeyhole size={22} aria-hidden="true" />
                            </span>
                            <div className="min-w-0 space-y-2">
                                <h3 className="font-semibold text-[#0b2238]">
                                    Password assistance
                                </h3>
                                <p className="text-sm leading-6 text-slate-600">
                                    Contact your administrator to request a
                                    password reset.
                                </p>
                                <p className="text-xs text-slate-500">
                                    Never share your password or verification
                                    codes.
                                </p>
                                <Link
                                    to="/forgot-password"
                                    className={button_styles(
                                        "secondary",
                                        "w-full max-w-full whitespace-normal text-center @lg/settings:w-auto",
                                    )}
                                >
                                    Request password assistance
                                    <ChevronRight
                                        size={16}
                                        className="shrink-0"
                                        aria-hidden="true"
                                    />
                                </Link>
                            </div>
                        </div>
                    </Card>
                </div>
            )}
            {current.id === "display" && (
                <Card title="Workspace display">
                    <div className="grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_10rem]">
                        <div>
                            <label
                                htmlFor="sidebar_view"
                                className="text-sm font-semibold text-[#0b2238]"
                            >
                                Sidebar view
                            </label>
                            <p
                                id="sidebar_view_note"
                                className="mt-1 text-sm text-slate-600"
                            >
                                Applies to this browser on desktop and tablet.
                            </p>
                        </div>
                        <div className="w-full min-w-0">
                            <StyledSelect
                                id="sidebar_view"
                                aria-describedby="sidebar_view_note"
                                value={collapsed ? "collapsed" : "expanded"}
                                options={[
                                    { value: "expanded", label: "Expanded" },
                                    { value: "collapsed", label: "Collapsed" },
                                ]}
                                on_change={(next) =>
                                    set_sidebar_collapsed(next === "collapsed")
                                }
                                className="min-h-11"
                            />
                        </div>
                    </div>
                    <div className="mt-4 grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_10rem] border-t border-slate-200 pt-4">
                        <div>
                            <label
                                htmlFor="sidebar_position"
                                className="text-sm font-semibold text-[#0b2238]"
                            >
                                Sidebar position
                            </label>
                            <p
                                id="sidebar_position_note"
                                className="mt-1 text-sm text-slate-600"
                            >
                                Choose which side of the desktop workspace
                                displays the sidebar.
                            </p>
                        </div>
                        <div className="w-full min-w-0">
                            <StyledSelect
                                id="sidebar_position"
                                aria-describedby="sidebar_position_note"
                                value={sidebar_position}
                                options={[
                                    { value: "left", label: "Left" },
                                    { value: "right", label: "Right" },
                                ]}
                                on_change={(next) =>
                                    set_sidebar_position(
                                        next === "right" ? "right" : "left",
                                    )
                                }
                                className="min-h-11"
                            />
                        </div>
                    </div>
                </Card>
            )}
            {current.id === "reference-data" &&
                can_manage_reference_data &&
                user && <ReferenceDataPanel key={user.account_UUID} />}
            {current.id === "notifications" && (
                <div className="space-y-4">
                    <Card title="Notification preferences">
                        <dl className="divide-y divide-slate-200 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                                <dt className="font-medium text-[#0b2238]">
                                    In-app notifications
                                </dt>
                                <dd className="text-slate-600">
                                    {can_read_notifications
                                        ? "Managed by your assigned role"
                                        : "Not assigned"}
                                </dd>
                            </div>
                            {can_read_notifications && (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                                    <dt className="font-medium text-[#0b2238]">
                                        WhatsApp
                                    </dt>
                                    <dd className="text-slate-600">
                                        Managed by your organization
                                    </dd>
                                </div>
                            )}
                        </dl>
                        <p className="mt-4 text-xs leading-5 text-slate-500">
                            Personal delivery changes are not available yet.
                            Required operational and compliance alerts remain
                            governed by the system.
                        </p>
                    </Card>
                    {can_read_notifications && user && (
                        <InboxPreferences
                            key={user.account_UUID}
                            account_id={user.account_UUID}
                        />
                    )}
                </div>
            )}
        </section>
    );
}
