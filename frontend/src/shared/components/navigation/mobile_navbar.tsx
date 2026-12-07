import {
    useAuth,
    type SessionUser,
} from "../../../features/auth/hooks/auth_context";
import LogoutAction from "./logout_action";
import { Bell, CalendarDays, Menu, X } from "lucide-react";
import { useRef } from "react";
import { Link, useLocation } from "react-router";
import NavigationLinks from "./navigation_links";
import { navigation_items } from "./navigation_items";
import {
    administration_path_active,
    get_administration_tabs,
} from "./administration";
import {
    get_inventory_access,
    get_workspace,
    is_pilot_or_captain,
    type Workspace,
} from "./workspace";
import { has_availability_access } from "../../../features/personnel/config/availability_access";

const priorities: Record<Workspace, string[]> = {
    administrator: [
        "/administration",
        "/aircraft",
        "/personnel",
        "/inventory",
        "/maintenance",
        "/logbook",
        "/personnel/availability",
    ],
    inventory: ["/inventory", "/aircraft", "/maintenance", "/personnel"],
    mechanic: ["/maintenance", "/aircraft", "/inventory", "/personnel"],
    pilot: [
        "/logbook",
        "/aircraft",
        "/personnel/availability",
        "/personnel",
        "/maintenance",
    ],
    inventory_mechanic: [
        "/inventory",
        "/maintenance",
        "/aircraft",
        "/personnel",
    ],
    pilot_mechanic: [
        "/logbook",
        "/maintenance",
        "/aircraft",
        "/personnel/availability",
        "/inventory",
        "/personnel",
    ],
    default: [
        "/inventory",
        "/maintenance",
        "/aircraft",
        "/logbook",
        "/administration",
        "/personnel",
    ],
};
const features: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/inventory": "Inventory",
    "/aircraft": "Aircraft",
    "/maintenance": "Maintenance",
    "/logbook": "Logbook",
    "/notifications": "Notifications",
};
const additional_links = [
    {
        to: "/personnel/availability",
        label: "Availability",
        icon: CalendarDays,
    },
    { to: "/notifications", label: "Alerts", icon: Bell },
];
const compact_labels: Record<string, string> = {
    "/administration": "Manage",
    "/personnel/availability": "Availability",
};
function available(user: SessionUser | null, to: string) {
    if (!user) return false;
    if (to === "/administration")
        return get_administration_tabs(user.features).length > 0;
    if (to === "/personnel/availability")
        return has_availability_access(
            user.features,
            is_pilot_or_captain(user),
        );
    if (to === "/personnel") return true;
    return Boolean(features[to] && user.features.includes(features[to]));
}
function primary_links(user: SessionUser | null) {
    const order = [
        ...new Set([
            "/dashboard",
            ...priorities[get_workspace(user)],
            "/administration",
            "/inventory",
            "/maintenance",
            "/aircraft",
            "/logbook",
            "/personnel/availability",
            "/notifications",
            "/personnel",
        ]),
    ];
    return order
        .filter((to) => available(user, to))
        .slice(0, 4)
        .flatMap((to) => {
            const item = [...navigation_items, ...additional_links].find(
                (link) => link.to === to,
            );
            if (!item) return [];
            return [
                {
                    ...item,
                    label:
                        to === "/inventory" &&
                        get_inventory_access(user) === "read"
                            ? "Stock availability"
                            : item.label,
                },
            ];
        });
}
function path_active(to: string, pathname: string) {
    if (to === "/administration") return administration_path_active(pathname);
    if (to === "/personnel" && pathname.startsWith("/personnel/availability"))
        return false;
    return pathname === to || pathname.startsWith(to + "/");
}

export default function MobileNavbar() {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const menu_ref = useRef<HTMLDialogElement>(null);
    const links = primary_links(user);
    const more_active = !links.some((item) => path_active(item.to, pathname));

    function close_menu() {
        menu_ref.current?.close();
    }

    return (
        <>
            <nav
                aria-label="Mobile navigation"
                className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white/95 p-1.5 shadow-lg backdrop-blur-md md:hidden print:hidden"
            >
                <div className="flex gap-0.5">
                    {links.map(({ to, label, icon: Icon }) => {
                        const active = path_active(to, pathname);
                        return (
                            <Link
                                key={to}
                                to={to}
                                aria-label={label}
                                title={label}
                                aria-current={active ? "page" : undefined}
                                className={`flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-center text-[10px] leading-tight font-medium focus-visible:outline-2 focus-visible:outline-[#1d4ed8] sm:text-xs ${active ? "bg-[#eaf0ff] text-[#1d4ed8]" : "text-slate-600 hover:bg-slate-100"}`}
                            >
                                <Icon
                                    size={21}
                                    aria-hidden="true"
                                    className="shrink-0"
                                />
                                <span className="max-w-full wrap-anywhere">
                                    {compact_labels[to] ?? label}
                                </span>
                            </Link>
                        );
                    })}
                    <button
                        type="button"
                        onClick={() => menu_ref.current?.showModal()}
                        aria-haspopup="dialog"
                        aria-controls="mobile_menu"
                        className={`flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-center text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-[#1d4ed8] sm:text-xs ${more_active ? "bg-[#eaf0ff] text-[#1d4ed8]" : "text-slate-600 hover:bg-slate-100"}`}
                    >
                        <Menu size={21} aria-hidden="true" />
                        <span>More</span>
                    </button>
                </div>
            </nav>

            <dialog
                ref={menu_ref}
                id="mobile_menu"
                aria-labelledby="mobile_menu_title"
                className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-[#0b2238] p-4 text-white shadow-xl backdrop:bg-black/50"
            >
                <div className="mb-4 flex items-center justify-between">
                    <h2 id="mobile_menu_title" className="text-lg font-bold">
                        CISTRS Navigation
                    </h2>
                    <button
                        type="button"
                        autoFocus
                        onClick={close_menu}
                        aria-label="Close navigation"
                        className="flex size-11 items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
                    >
                        <X size={22} aria-hidden="true" />
                    </button>
                </div>

                <nav aria-label="All features" className="flex flex-col gap-1">
                    <NavigationLinks on_navigate={close_menu} />
                    {additional_links
                        .filter(({ to }) => available(user, to))
                        .map(({ to, label, icon: Icon }) => (
                            <Link
                                key={to}
                                to={to}
                                onClick={close_menu}
                                aria-current={
                                    path_active(to, pathname)
                                        ? "page"
                                        : undefined
                                }
                                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-white ${path_active(to, pathname) ? "bg-[#1d4ed8] text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}
                            >
                                <Icon
                                    size={20}
                                    aria-hidden="true"
                                    className="shrink-0"
                                />
                                {label}
                            </Link>
                        ))}
                    <NavigationLinks support on_navigate={close_menu} />
                </nav>
                <LogoutAction on_request={close_menu} />
            </dialog>
        </>
    );
}
