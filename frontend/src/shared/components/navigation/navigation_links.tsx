import { ClipboardCheck } from "lucide-react";
import { get_inventory_access, get_workspace } from "./workspace";
import { useAuth } from "../../../features/auth/hooks/auth_context";
import { Fragment } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { navigation_items } from "./navigation_items";
import {
    administration_path_active,
    get_administration_tabs,
} from "./administration";

type NavigationLinksProps = {
    collapsed?: boolean;
    grouped?: boolean;
    on_navigate?: () => void;
    support?: boolean;
};

export default function NavigationLinks({
    collapsed = false,
    grouped = false,
    on_navigate,
    support = false,
}: NavigationLinksProps) {
    const { user } = useAuth();
    const workspace = get_workspace(user);
    const { pathname } = useLocation();
    const admin_active = administration_path_active(pathname);
    const pilot = workspace === "pilot" || workspace === "pilot_mechanic";
    const features: Record<string, string> = {
        "/dashboard": "Dashboard",
        "/inventory": "Inventory",
        "/aircraft": "Aircraft",
        "/maintenance": "Maintenance",
        "/logbook": "Logbook",
    };
    // Every authenticated employee can browse the basic read-only Directory.
    const items = navigation_items
        .filter(
            (item) =>
                (support
                    ? item.to === "/settings" || item.to === "/help"
                    : item.to !== "/settings" && item.to !== "/help") &&
                (item.to !== "/settings" || Boolean(user)) &&
                (item.to !== "/administration" ||
                    get_administration_tabs(user?.features).length > 0) &&
                (!features[item.to] ||
                    user?.features?.includes(features[item.to])),
        )
        .map((item) =>
            item.to === "/inventory" && get_inventory_access(user) === "read"
                ? { ...item, label: "Stock availability" }
                : item,
        );
    const link_class = (active: boolean) =>
        `flex min-h-11 items-center rounded-lg text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            collapsed ? "mx-auto size-11 shrink-0 justify-center" : "gap-3 px-3"
        } ${
            active
                ? "bg-[#1d4ed8] text-white"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
        }`;
    return (
        <>
            {items.map(({ to, label, icon: Icon }) => (
                <Fragment key={to}>
                    {grouped &&
                        ["/personnel", "/administration"].includes(to) && (
                            <div
                                aria-hidden="true"
                                className={`my-2 h-px shrink-0 bg-white/10 ${collapsed ? "mx-auto w-7" : "mx-3"}`}
                            />
                        )}
                    {to === "/administration" ? (
                        <Link
                            to={to}
                            onClick={on_navigate}
                            title={collapsed ? label : undefined}
                            aria-label={collapsed ? label : undefined}
                            aria-current={admin_active ? "page" : undefined}
                            className={link_class(admin_active)}
                        >
                            <Icon
                                size={20}
                                aria-hidden="true"
                                className="shrink-0"
                            />
                            {!collapsed && <span>{label}</span>}
                        </Link>
                    ) : (
                        <NavLink
                            to={to}
                            onClick={on_navigate}
                            title={collapsed ? label : undefined}
                            aria-label={collapsed ? label : undefined}
                            className={({ isActive }) => link_class(isActive)}
                        >
                            <Icon
                                size={20}
                                aria-hidden="true"
                                className="shrink-0"
                            />
                            {!collapsed && <span>{label}</span>}
                        </NavLink>
                    )}
                    {to === "/logbook" && pilot && (
                        <span
                            aria-disabled="true"
                            title="Flight Checklist is unavailable"
                            className={`flex min-h-11 items-center rounded-lg text-sm text-slate-400 ${collapsed ? "mx-auto size-11 justify-center" : "gap-3 px-3"}`}
                        >
                            <ClipboardCheck size={20} aria-hidden="true" />
                            <span className={collapsed ? "sr-only" : undefined}>
                                Flight Checklist
                            </span>
                        </span>
                    )}
                </Fragment>
            ))}
        </>
    );
}
