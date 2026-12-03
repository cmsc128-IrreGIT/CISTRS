import { Navigate, Outlet } from "react-router";
import { useAuth } from "../../auth/hooks/auth_context";

export default function AuditTrailWorkspace() {
    const { user } = useAuth();

    if (!user?.features.includes("Audit Trail"))
        return <Navigate to="/403" replace />;

    return <Outlet />;
}
