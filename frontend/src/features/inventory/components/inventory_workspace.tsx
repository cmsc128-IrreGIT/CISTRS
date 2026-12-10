import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import WorkspaceTabs from "../../../shared/components/navigation/workspace_tabs";
import { Link, useMatch } from "react-router";
import {
    INVENTORY_TABS,
    inventory_tab_style,
} from "../constants/inventory_constants";

export function InventoryBreadcrumbs({
    current,
    read_only = false,
}: {
    current?: string;
    read_only?: boolean;
}) {
    const label = read_only ? "Stock availability" : "Inventory";
    return (
        <WorkspaceBreadcrumbs
            current={current ?? label}
            parents={current ? [{ label, to: "/inventory" }] : []}
        />
    );
}

export function InventoryTabs() {
    const match = useMatch("/inventory/:section?");
    const current =
        match?.params.section === "new"
            ? "/inventory"
            : match?.pathnameBase.toLowerCase();
    return (
        <WorkspaceTabs label="Inventory sections">
            {INVENTORY_TABS.map(({ label, to, icon: Icon }) => {
                const active = current === to;
                return (
                    <Link
                        key={to}
                        to={to}
                        aria-current={active ? "page" : undefined}
                        className={inventory_tab_style(active)}
                    >
                        <Icon size={16} aria-hidden="true" />
                        {label}
                    </Link>
                );
            })}
        </WorkspaceTabs>
    );
}
