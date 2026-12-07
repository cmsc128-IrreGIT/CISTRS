import { get_inventory_access } from "../../../shared/components/navigation/workspace";
import type { SessionUser } from "../hooks/auth_context";

const DASHBOARD = "/dashboard";

export function get_sign_in_destination(user: SessionUser, requested: unknown) {
    // A baseline-only account must land on a page it can actually access.
    const fallback =
        !user.features.includes("Dashboard") &&
        user.features.includes("Availability")
            ? "/personnel/availability"
            : DASHBOARD;

    if (
        typeof requested !== "string" ||
        !requested.startsWith("/") ||
        requested.startsWith("//") ||
        requested.includes("\\")
    ) {
        return fallback;
    }
    const path = new URL(requested, "https://cistrs.invalid").pathname
        .replace(/\/+$/, "")
        .toLowerCase();
    const section = path.split("/")[1];
    const features = user.features ?? [];
    if (["403", "404", "login"].includes(section)) return fallback;
    if (section === "users" && !features.includes("User Accounts"))
        return fallback;
    if (section === "audit" && !features.includes("Audit Trail"))
        return fallback;
    if (section === "personnel") {
        // Every signed-in user may view the basic directory.
        if (path === "/personnel") return requested;
        // Availability is the dedicated recording workspace, not a public tab.
        if (path === "/personnel/availability") {
            return features.includes("Availability") ? requested : "/personnel";
        }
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
