import { Database, History, Users } from "lucide-react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../../auth/hooks/auth_context";
import { get_administration_tabs } from "../../../shared/components/navigation/administration";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import WorkspaceTabs from "../../../shared/components/navigation/workspace_tabs";
import Card from "../../../shared/components/ui/card";
import { workspace_tab_style } from "../../../shared/styles/tab_styles";

const tab_icons = {
    "/users": Users,
    "/administration/reference-data": Database,
    "/audit": History,
} as const;

export default function AdministrationWorkspace() {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const path = pathname.toLowerCase().replace(/\/+$/, "");
    const tabs = get_administration_tabs(user?.features);
    if (!tabs.length) return <Navigate to="/403" replace />;
    if (path === "/administration") {
        return <Navigate to={tabs[0].to} replace />;
    }
    const active = tabs.find(
        ({ to }) => path === to || path.startsWith(to + "/"),
    );
    if (!active) return <Navigate to="/403" replace />;

    const detail =
        active.to === "/users" && path !== "/users" && path !== "/users/new";
    return (
        <div className="min-w-0 max-w-full space-y-4">
            <WorkspaceBreadcrumbs
                parents={[
                    { label: "System Management", to: "/administration" },
                    ...(detail ? [{ label: active.label, to: active.to }] : []),
                ]}
                current={detail ? "Account details" : active.label}
                back={
                    !detail &&
                    (active.to === "/users" || active.to === tabs[0].to)
                        ? { to: "/dashboard", label: "Dashboard" }
                        : undefined
                }
            />
            <Card compact className="min-w-0 max-w-full">
                <WorkspaceTabs label="System Management sections">
                    {tabs.map(({ to, label }) => {
                        const Icon = tab_icons[to];
                        return (
                            <NavLink
                                key={to}
                                to={to}
                                className={({ isActive }) =>
                                    workspace_tab_style(isActive)
                                }
                            >
                                <Icon
                                    size={16}
                                    aria-hidden="true"
                                    className="shrink-0"
                                />
                                {label}
                            </NavLink>
                        );
                    })}
                </WorkspaceTabs>
                <Outlet />
            </Card>
        </div>
    );
}
