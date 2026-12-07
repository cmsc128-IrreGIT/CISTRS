import { Navigate } from "react-router";
import ReferenceDataPanel from "../../account/components/reference_data_panel";
import { useAuth } from "../../auth/hooks/auth_context";

export default function ReferenceDataPage() {
    const { user } = useAuth();
    if (!user?.features.includes("User Accounts"))
        return <Navigate to="/403" replace />;
    return (
        <section
            className="@container/settings min-w-0 space-y-4"
            aria-label="Reference data"
        >
            <ReferenceDataPanel key={user.account_UUID} />
        </section>
    );
}
