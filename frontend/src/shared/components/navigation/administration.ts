const administration_tabs = [
    { to: "/users", label: "User Accounts", feature: "User Accounts" },
    {
        to: "/administration/reference-data",
        label: "Reference data",
        feature: "User Accounts",
    },
    { to: "/audit", label: "Activity Log", feature: "Audit Trail" },
] as const;

export function get_administration_tabs(features: readonly string[] = []) {
    return administration_tabs.filter(({ feature }) =>
        features.includes(feature),
    );
}

export function administration_path_active(pathname: string) {
    const path = pathname.toLowerCase().replace(/\/+$/, "");
    return (
        path === "/administration" ||
        administration_tabs.some(
            ({ to }) => path === to || path.startsWith(to + "/"),
        )
    );
}
