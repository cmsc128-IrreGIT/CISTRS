import {
    get_inventory_access,
    is_pilot_or_captain,
} from "../../../shared/components/navigation/workspace";
import { has_availability_access } from "../../personnel/config/availability_access";
import { get_administration_tabs } from "../../../shared/components/navigation/administration";
import type { SessionUser } from "../hooks/auth_context";

const DASHBOARD = "/dashboard";

export function get_sign_in_destination(user: SessionUser, requested: unknown) {
    const features = user.features ?? [];
    const can_view_availability = has_availability_access(
        features,
        is_pilot_or_captain(user),
    );
    // The legacy baseline grant is not recording authority for non-pilots.
    const fallback =
        !features.includes("Dashboard") && features.includes("Availability")
            ? can_view_availability
                ? "/personnel/availability"
                : "/personnel"
            : DASHBOARD;
    const availability_fallback = features.includes("Dashboard")
        ? DASHBOARD
        : "/personnel";

    if (
        typeof requested !== "string" ||
        !requested.startsWith("/") ||
        requested.startsWith("//") ||
        requested.includes("\\")
    ) {
        return fallback;
    }
    const url = new URL(requested, "https://cistrs.invalid");
    const path = url.pathname.replace(/\/+$/, "").toLowerCase();
    const section = path.split("/")[1];
    if (!path) return fallback;
    if (["403", "404", "login"].includes(section)) return fallback;
    // A genuine deep link may resume only if the new session can open it.
    if (section === "administration") {
        const tabs = get_administration_tabs(features);
        if (
            !tabs.length ||
            (path !== "/administration" &&
                !tabs.some(
                    ({ to }) => path === to || path.startsWith(to + "/"),
                ))
        )
            return fallback;
    }
    if (section === "aircraft" && !features.includes("Aircraft"))
        return fallback;
    if (section === "maintenance" && !features.includes("Maintenance"))
        return fallback;
    if (section === "logbook" && !features.includes("Logbook")) return fallback;
    if (section === "users" && !features.includes("User Accounts"))
        return fallback;
    if (section === "audit" && !features.includes("Audit Trail"))
        return fallback;
    if (section === "personnel") {
        // Resolve the retired query-string tab and the current recording route
        // with the same role check as PersonnelWorkspace.
        if (
            path === "/personnel" &&
            url.searchParams.get("tab") === "availability"
        ) {
            return can_view_availability
                ? "/personnel/availability"
                : availability_fallback;
        }
        if (path === "/personnel/availability") {
            return can_view_availability ? requested : availability_fallback;
        }
        // Every signed-in user may view the basic directory.
        if (path === "/personnel") return requested;
        // Basic Directory details are shared; the workspace enforces ownership
        // for documents and administrative routes independently.
        if (/^\/personnel\/[^/]+$/.test(path) && path !== "/personnel/new")
            return requested;
        if (path === `/personnel/${user.emp_UUID.toLowerCase()}/documents`)
            return requested;
        if (
            !features.includes("Personnel") ||
            !features.includes("User Accounts")
        )
            return "/personnel";
    }
    if (section === "inventory") {
        const access = get_inventory_access(user);
        if (access === "none") return fallback;
        if (access === "read") return "/inventory";
    }
    return requested;
}
