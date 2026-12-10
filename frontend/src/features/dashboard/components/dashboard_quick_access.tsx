import type { SessionUser } from "../../auth/hooks/auth_context";
import { get_administration_tabs } from "../../../shared/components/navigation/administration";
import { navigation_items } from "../../../shared/components/navigation/navigation_items";
import {
    get_inventory_access,
    get_workspace,
    type Workspace,
} from "../../../shared/components/navigation/workspace";
import type { DashboardSummary } from "./dashboard_overview";

// Add only useful, permitted destinations that have no summary or panel yet.
// Keep the Overview compact; the sidebar and mobile More menu retain all links.
const priorities: Record<Workspace, string[]> = {
    administrator: [],
    inventory: ["/inventory", "/aircraft", "/administration"],
    mechanic: ["/maintenance", "/aircraft", "/inventory", "/administration"],
    pilot: ["/logbook", "/aircraft", "/administration"],
    inventory_mechanic: [
        "/inventory",
        "/maintenance",
        "/aircraft",
        "/administration",
    ],
    pilot_mechanic: [
        "/logbook",
        "/maintenance",
        "/aircraft",
        "/inventory",
        "/administration",
    ],
    default: [
        "/administration",
        "/personnel",
        "/inventory",
        "/maintenance",
        "/aircraft",
        "/logbook",
    ],
};
const feature_by_path: Record<string, string> = {
    "/inventory": "Inventory",
    "/aircraft": "Aircraft",
    "/maintenance": "Maintenance",
    "/logbook": "Logbook",
    "/personnel": "Personnel",
};
export default function dashboard_quick_access(
    user: SessionUser | null,
    covered_paths: readonly string[],
    remaining: number,
): DashboardSummary[] {
    if (!user || remaining <= 0) return [];
    const features = user.features;
    return priorities[get_workspace(user)]
        .filter((to) => {
            if (covered_paths.includes(to)) return false;
            if (to === "/administration")
                return get_administration_tabs(features).length > 0;
            return features.includes(feature_by_path[to]);
        })
        .flatMap((to) => {
            const item = navigation_items.find((entry) => entry.to === to);
            if (!item) return [];
            return [
                {
                    to,
                    icon: item.icon,
                    label:
                        to === "/inventory" &&
                        get_inventory_access(user) === "read"
                            ? "Stock availability"
                            : item.label,
                },
            ];
        })
        .slice(0, remaining);
}
