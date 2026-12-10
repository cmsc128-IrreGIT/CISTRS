import type { SessionUser } from "../../../features/auth/hooks/auth_context";

export type Workspace =
    | "administrator"
    | "inventory"
    | "mechanic"
    | "pilot"
    | "inventory_mechanic"
    | "pilot_mechanic"
    | "default";

export function is_pilot_or_captain(user: SessionUser | null) {
    const labels = [
        ...(user?.roles ?? []),
        user?.position?.position_name ?? "",
    ];
    return /\b(pilot|captain|first officer)\b/i.test(labels.join(" "));
}

const full_workspace_features = [
    "Dashboard",
    "Inventory",
    "Aircraft",
    "Maintenance",
    "Logbook",
    "Personnel",
    "Availability",
    "Notifications",
    "User Accounts",
] as const;

export function has_full_workspace_access(user: SessionUser | null) {
    return full_workspace_features.every((feature) =>
        user?.features.includes(feature),
    );
}

export function get_workspace(user: SessionUser | null): Workspace {
    if (has_full_workspace_access(user)) return "administrator";
    return get_position_workspace(user);
}

function get_position_workspace(user: SessionUser | null): Workspace {
    const roles = user?.roles ?? [];
    const identify = (labels: string[]) => {
        const name = labels.join(" ").toLowerCase();
        if (
            /\b(admin|administrator|accountable manager|president|ceo)\b/.test(
                name,
            )
        )
            return "administrator";
        const inventory = /\binventory\b/.test(name);
        const mechanic = /\b(mechanic|maintenance)\b/.test(name);
        const pilot = /\b(pilot|captain|first officer)\b/.test(name);
        if (pilot && mechanic) return "pilot_mechanic";
        if (inventory && mechanic) return "inventory_mechanic";
        if (pilot) return "pilot";
        if (mechanic) return "mechanic";
        if (inventory) return "inventory";
        return "default";
    };
    const workspace = identify(roles);
    return workspace === "default"
        ? identify([user?.position?.position_name ?? ""])
        : workspace;
}

export function workspace_access_label(user: SessionUser | null) {
    if (has_full_workspace_access(user)) return "Administrator";
    const features = user?.features ?? [];
    const assigned: string[] = [];
    if (features.includes("Inventory")) {
        assigned.push(
            get_inventory_access(user) === "read"
                ? "Stock availability"
                : "Inventory",
        );
    }
    for (const feature of ["Maintenance", "Aircraft", "Logbook", "Personnel"]) {
        if (features.includes(feature)) assigned.push(feature);
    }
    if (
        features.includes("User Accounts") ||
        features.includes("Audit Trail")
    ) {
        assigned.push("System Management");
    }
    return assigned.join(" · ") || "No core modules assigned";
}

export function position_label(user: SessionUser | null) {
    return user?.position?.position_name?.trim() || "Account";
}

export function get_inventory_access(user: SessionUser | null) {
    if (!user?.features?.includes("Inventory")) return "none";
    const workspace = get_position_workspace(user);
    return workspace === "mechanic" || workspace === "pilot_mechanic"
        ? "read"
        : "manage";
}
