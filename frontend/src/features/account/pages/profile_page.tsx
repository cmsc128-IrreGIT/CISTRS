import {
    Bell,
    BookOpen,
    CalendarDays,
    ClipboardList,
    KeyRound,
    LayoutDashboard,
    Package,
    Pencil,
    Plane,
    ShieldCheck,
    Users,
    Wrench,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../../auth/hooks/auth_context";
import type { SessionUser } from "../../auth/hooks/auth_context";
import { get_personnel } from "../../personnel/services/personnel_service";
import type { PersonnelRecord } from "../../personnel/types/personnel_types";
import FormField from "../../../shared/components/forms/form_field";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import AccountAvatar from "../../../shared/components/ui/account_avatar";
import FormDialog from "../../../shared/components/ui/form_dialog";
import StatusBadge from "../../../shared/components/ui/status_badge";

export default function ProfilePage() {
    const { user } = useAuth();
    return user && <Profile key={user.account_UUID} user={user} />;
}

function Profile({ user }: { user: SessionUser }) {
    const [record, set_record] = useState<PersonnelRecord>();
    const [correcting, set_correcting] = useState(false);
    const [draft, set_draft] = useState("");
    const [copy_status, set_copy_status] = useState("");
    const can_read_personnel = user.features.includes("Personnel");

    useEffect(() => {
        if (!can_read_personnel) return;
        const controller = new AbortController();
        void get_personnel(user.emp_UUID, controller.signal)
            .then((person) => {
                if (!controller.signal.aborted) set_record(person);
            })
            .catch(() => {
                // The authenticated account fields remain available if the directory is unreachable.
            });
        return () => controller.abort();
    }, [can_read_personnel, user.emp_UUID]);

    const full_name = record?.name || user.full_name?.trim() || "";
    const name = full_name || user.username;
    const initials = name
        .split(/[\s._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase();
    const position =
        user.position?.position_name || record?.position || "Not recorded";
    const sections = [
        {
            title: "Account",
            entries: [
                { label: "Username", value: user.username, muted: false },
                {
                    label: "Work email",
                    value: record?.email || "Not available",
                    muted: !record?.email,
                },
            ],
        },
        {
            title: "Work information",
            entries: [
                {
                    label: "Position",
                    value: position,
                    muted: position === "Not recorded",
                },
                {
                    label: "Department",
                    value: record?.department || "Not available",
                    muted: !record?.department,
                },
            ],
        },
    ];
    const feature_icons: Record<string, typeof KeyRound> = {
        Dashboard: LayoutDashboard,
        Inventory: Package,
        Aircraft: Plane,
        Maintenance: Wrench,
        Logbook: BookOpen,
        Personnel: Users,
        Availability: CalendarDays,
        Notifications: Bell,
        "User Accounts": ShieldCheck,
        "Audit Trail": ClipboardList,
        "Aircraft Compliance Management": ShieldCheck,
    };
    const workspace_features = [...new Set(user.features)];

    async function copy_request() {
        const correction = draft.trim();
        if (!correction) return;
        try {
            await navigator.clipboard.writeText(
                `Profile correction request for ${name} (${user.username})\n\n${correction}`,
            );
            set_copy_status(
                "Request copied. Share it with your administrator.",
            );
        } catch {
            set_copy_status(
                "Clipboard unavailable. Select and copy the details to share with your administrator.",
            );
        }
    }

    return (
        <section aria-labelledby="page_title" className="space-y-4">
            <WorkspaceBreadcrumbs current="My profile" />
            <h1 id="page_title" className="sr-only">
                My profile
            </h1>
            <Card className="@container/profile min-w-0 max-w-full">
                <div className="grid min-w-0 gap-3 border-b border-slate-200 pb-4 @min-[34rem]/profile:grid-cols-[minmax(0,1fr)_auto] @min-[34rem]/profile:items-center">
                    <div className="flex min-w-0 items-center gap-3">
                        <AccountAvatar
                            photo_url={user.photo_url}
                            fallback={initials}
                            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-[#0b2238] @min-[34rem]/profile:size-16"
                        />
                        <div className="min-w-0 space-y-1">
                            <h2 className="wrap-anywhere text-lg font-semibold text-[#0b2238]">
                                {name}
                            </h2>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <p className="min-w-0 wrap-anywhere text-sm text-slate-600">
                                    {position}
                                </p>
                                <StatusBadge tone="success">Active</StatusBadge>
                            </div>
                        </div>
                    </div>
                    <Button
                        variant="secondary"
                        className="w-full max-w-full whitespace-normal text-center @min-[34rem]/profile:w-auto"
                        onClick={() => {
                            set_copy_status("");
                            set_correcting(true);
                        }}
                    >
                        <Pencil
                            size={16}
                            aria-hidden="true"
                            className="shrink-0"
                        />{" "}
                        Request correction
                    </Button>
                </div>
                <div className="mt-4 grid min-w-0 gap-4 @min-[40rem]/profile:grid-cols-2">
                    {sections.map(({ title, entries }) => (
                        <section
                            key={title}
                            className="flex min-w-0 flex-col gap-2"
                        >
                            <h3 className="font-semibold text-[#0b2238]">
                                {title}
                            </h3>
                            <dl className="min-w-0 flex-1 space-y-3 rounded-lg bg-slate-100 p-4">
                                {entries.map(({ label, value, muted }) => (
                                    <div key={label} className="min-w-0">
                                        <dt className="text-sm text-slate-600">
                                            {label}
                                        </dt>
                                        <dd
                                            className={`mt-1 wrap-anywhere ${muted ? "text-slate-600" : "font-medium text-slate-900"}`}
                                        >
                                            {value}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                    ))}
                </div>
                <section
                    className="mt-4 min-w-0 space-y-2"
                    aria-labelledby="profile_workspace_access"
                >
                    <h3
                        id="profile_workspace_access"
                        className="font-semibold text-[#0b2238]"
                    >
                        Workspace access
                    </h3>
                    <div className="min-w-0 rounded-lg bg-slate-100 p-4">
                        {workspace_features.length > 0 ? (
                            <ul className="flex min-w-0 flex-wrap gap-x-5 gap-y-3">
                                {workspace_features.map((feature) => {
                                    const Icon =
                                        Object.prototype.hasOwnProperty.call(
                                            feature_icons,
                                            feature,
                                        )
                                            ? feature_icons[feature]
                                            : KeyRound;
                                    return (
                                        <li
                                            key={feature}
                                            className="flex min-w-0 max-w-full items-start gap-2 text-sm text-slate-700"
                                        >
                                            <Icon
                                                size={17}
                                                aria-hidden="true"
                                                className="mt-0.5 shrink-0 text-slate-600"
                                            />
                                            <span className="min-w-0 wrap-anywhere">
                                                {feature}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <p className="text-sm text-slate-600">
                                Not assigned
                            </p>
                        )}
                    </div>
                </section>
            </Card>
            {correcting && (
                <FormDialog
                    title="Request profile correction"
                    compact
                    on_close={() => set_correcting(false)}
                >
                    <div className="space-y-3 p-4 sm:px-5">
                        <p className="text-sm text-slate-600">
                            Describe the correction and share it with your
                            administrator.
                        </p>
                        <FormField label="Correction details">
                            {(props) => (
                                <textarea
                                    {...props}
                                    rows={3}
                                    maxLength={1000}
                                    value={draft}
                                    placeholder="Enter the details to update"
                                    onChange={(event) => {
                                        set_draft(event.currentTarget.value);
                                        set_copy_status("");
                                    }}
                                    className="w-full resize-y rounded-lg border border-slate-300 p-3 text-sm"
                                />
                            )}
                        </FormField>
                        {copy_status && (
                            <p role="status" className="text-sm text-slate-600">
                                {copy_status}
                            </p>
                        )}
                    </div>
                    <div className="flex justify-end gap-2 border-t border-slate-200 p-4 sm:px-5">
                        <Button
                            variant="secondary"
                            onClick={() => set_correcting(false)}
                        >
                            Close
                        </Button>
                        <Button
                            disabled={!draft.trim()}
                            onClick={() => void copy_request()}
                        >
                            Copy request
                        </Button>
                    </div>
                </FormDialog>
            )}
        </section>
    );
}
