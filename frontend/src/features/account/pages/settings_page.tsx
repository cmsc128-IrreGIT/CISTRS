import DisplayContrastPreference from "../components/display_contrast_preference";
import DisplayThemePreference from "../components/display_theme_preference";
import {
    ChevronRight,
    Bell,
    LockKeyhole,
    MessageCircle,
    Monitor,
    UserRound,
} from "lucide-react";
import { useId, useState } from "react";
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
import AccountAvatar from "../../../shared/components/ui/account_avatar";
import { FieldHelp } from "../../../shared/components/forms/form_field";
import StatusBadge from "../../../shared/components/ui/status_badge";
import StyledSelect from "../../../shared/components/ui/styled_select";
import { button_styles } from "../../../shared/styles/button_styles";
import useSidebarPreference, {
    set_sidebar_collapsed,
    useSidebarPosition,
    set_sidebar_position,
    useBackButtonPosition,
    set_back_button_position,
} from "../../../shared/hooks/use_sidebar_preference";
import { workspace_tab_style } from "../../../shared/styles/tab_styles";

const tabs = [
    { id: "account", label: "Account", icon: UserRound },
    { id: "display", label: "Display", icon: Monitor },
    { id: "notifications", label: "Notifications", icon: Bell },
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
        <Card title="Inbox preferences" header_tone="subtle">
            <div className="grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_12rem]">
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
                        Choose what appears when you open your inbox.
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
            <div className="mt-4 flex justify-end border-t border-slate-200 pt-4">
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

function NotificationDelivery({ assigned }: { assigned: boolean }) {
    const help_id = useId();
    return (
        <Card
            title="Notification delivery"
            header_tone="subtle"
            title_help={
                <FieldHelp
                    id={help_id}
                    label="Notification delivery"
                    text="Personal delivery changes are not available. Required operational and compliance alerts are managed by the system."
                />
            }
        >
            <div className="divide-y divide-slate-200 text-sm">
                <div className="flex min-w-0 flex-wrap items-center gap-3 pb-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                        <Bell size={19} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-[#0b2238]">
                            In-app notifications
                        </h3>
                        <p className="mt-1 text-slate-600">
                            {assigned
                                ? "Managed by your assigned role"
                                : "Your role does not include this feature."}
                        </p>
                    </div>
                    <StatusBadge>
                        <LockKeyhole
                            size={13}
                            className="mr-1.5"
                            aria-hidden="true"
                        />
                        {assigned ? "Managed" : "Not assigned"}
                    </StatusBadge>
                </div>
                {assigned && (
                    <div className="flex min-w-0 flex-wrap items-center gap-3 pt-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                            <MessageCircle size={19} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <h3 className="font-semibold text-[#0b2238]">
                                WhatsApp
                            </h3>
                            <p className="mt-1 text-slate-600">
                                Managed by your organization
                            </p>
                        </div>
                        <StatusBadge>
                            <LockKeyhole
                                size={13}
                                className="mr-1.5"
                                aria-hidden="true"
                            />
                            Managed
                        </StatusBadge>
                    </div>
                )}
            </div>
        </Card>
    );
}

export default function SettingsPage() {
    const [params] = useSearchParams();
    const { user } = useAuth();
    const collapsed = useSidebarPreference();
    const sidebar_position = useSidebarPosition();
    const back_position = useBackButtonPosition();
    const can_manage_reference_data =
        user?.features.includes("User Accounts") ?? false;
    const visible_tabs = tabs;
    const current =
        visible_tabs.find((tab) => tab.id === params.get("tab")) ?? tabs[0];
    const can_read_notifications =
        user?.features.includes("Notifications") ?? false;

    if (params.get("tab") === "reference-data") {
        if (can_manage_reference_data)
            return <Navigate to="/administration/reference-data" replace />;
        return (
            <Navigate to="/403" replace state={{ source: "reference-data" }} />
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
            <Card compact className="min-w-0 max-w-full">
                <WorkspaceTabs label="Settings sections">
                    {visible_tabs.map(({ id, label, icon: Icon }) => (
                        <Link
                            key={id}
                            to={
                                id === "account"
                                    ? "/settings"
                                    : "/settings?tab=" + id
                            }
                            aria-current={
                                current.id === id ? "page" : undefined
                            }
                            className={workspace_tab_style(current.id === id)}
                        >
                            <Icon
                                size={16}
                                aria-hidden="true"
                                className="shrink-0"
                            />
                            {label}
                        </Link>
                    ))}
                </WorkspaceTabs>
                {current.id === "account" && (
                    <div className="space-y-4">
                        {user && (
                            <Card
                                title="Account information"
                                header_tone="subtle"
                            >
                                <div className="grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_auto]">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <AccountAvatar
                                            photo_url={user.photo_url}
                                            fallback={
                                                <UserRound
                                                    size={22}
                                                    aria-hidden="true"
                                                />
                                            }
                                            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#0b2238]"
                                        />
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
                                        <dt className="text-slate-600">
                                            Username
                                        </dt>
                                        <dd className="min-w-0 wrap-anywhere font-medium text-[#0b2238]">
                                            {user.username}
                                        </dd>
                                    </div>
                                    <div className="flex flex-wrap justify-between gap-2 pt-3">
                                        <dt className="text-slate-600">
                                            Session
                                        </dt>
                                        <dd className="font-medium text-green-700">
                                            Signed in
                                        </dd>
                                    </div>
                                </dl>
                            </Card>
                        )}
                        <Card title="Security" header_tone="subtle">
                            <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3 @lg/settings:grid-cols-[auto_minmax(0,1fr)_auto] @lg/settings:items-center">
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
                                        Never share your password or
                                        verification codes.
                                    </p>
                                </div>
                                <Link
                                    to="/forgot-password"
                                    className={button_styles(
                                        "secondary",
                                        "col-span-2 w-full max-w-full whitespace-normal text-center @lg/settings:col-span-1 @lg/settings:w-auto @lg/settings:justify-self-end",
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
                        </Card>
                    </div>
                )}
                {current.id === "display" && (
                    <Card title="Workspace display" header_tone="subtle">
                        <DisplayThemePreference />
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
                                    Applies to this browser on desktop and
                                    tablet.
                                </p>
                            </div>
                            <div className="w-full min-w-0">
                                <StyledSelect
                                    id="sidebar_view"
                                    aria-describedby="sidebar_view_note"
                                    value={collapsed ? "collapsed" : "expanded"}
                                    options={[
                                        {
                                            value: "expanded",
                                            label: "Expanded",
                                        },
                                        {
                                            value: "collapsed",
                                            label: "Collapsed",
                                        },
                                    ]}
                                    on_change={(next) =>
                                        set_sidebar_collapsed(
                                            next === "collapsed",
                                        )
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
                        <div className="mt-4 grid min-w-0 grid-cols-1 items-center gap-3 @lg/settings:grid-cols-[minmax(0,1fr)_10rem] border-t border-slate-200 pt-4">
                            <div>
                                <label
                                    htmlFor="back_button_position"
                                    className="text-sm font-semibold text-[#0b2238]"
                                >
                                    Back button position
                                </label>
                                <p
                                    id="back_button_position_note"
                                    className="mt-1 text-sm text-slate-600"
                                >
                                    Choose which side displays the Back button
                                    on mobile and tablet. Desktop breadcrumbs
                                    are unchanged.
                                </p>
                            </div>
                            <div className="w-full min-w-0">
                                <StyledSelect
                                    id="back_button_position"
                                    aria-describedby="back_button_position_note"
                                    value={back_position}
                                    options={[
                                        { value: "right", label: "Right" },
                                        { value: "left", label: "Left" },
                                    ]}
                                    on_change={(next) =>
                                        set_back_button_position(
                                            next === "left" ? "left" : "right",
                                        )
                                    }
                                    className="min-h-11"
                                />
                            </div>
                        </div>
                        <DisplayContrastPreference />
                    </Card>
                )}
                {current.id === "notifications" && (
                    <div className="space-y-4">
                        <NotificationDelivery
                            assigned={can_read_notifications}
                        />
                        {can_read_notifications && user && (
                            <InboxPreferences
                                key={user.account_UUID}
                                account_id={user.account_UUID}
                            />
                        )}
                    </div>
                )}
            </Card>
        </section>
    );
}
