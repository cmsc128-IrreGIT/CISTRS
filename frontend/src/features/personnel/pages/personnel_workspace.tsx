import { Navigate, Outlet, useMatch } from "react-router";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";

import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import { useAuth } from "../../auth/hooks/auth_context";
import { usePersonnelRecords } from "../hooks/use_personnel_directory";
import type { PersonnelDirectoryContext } from "../hooks/use_personnel_directory";

function DirectoryOutlet({
    account_id,
    can_manage,
    full_access,
    can_view_availability,
    can_read_availability,
    personal_roster,
    availability_employee_id,
}: {
    account_id: string;
    can_manage: boolean;
    full_access: boolean;
    can_view_availability: boolean;
    can_read_availability: boolean;
    personal_roster: boolean;
    availability_employee_id?: string;
}) {
    const directory = usePersonnelRecords(
        account_id,
        true,
        full_access,
        can_read_availability,
        availability_employee_id,
        personal_roster,
    );
    if (directory.denied) return <Navigate to="/403" replace />;

    if (directory.loading || directory.error) {
        return (
            <section className="space-y-4">
                <WorkspaceBreadcrumbs current="Personnel" />
                <Card>
                    {directory.error ? (
                        <>
                            <p
                                role="alert"
                                className="mb-3 text-sm text-red-700"
                            >
                                {directory.error.message}
                            </p>
                            <Button
                                variant="secondary"
                                onClick={directory.reload}
                            >
                                Retry
                            </Button>
                        </>
                    ) : (
                        <ScreenLoading label="Loading personnel…" />
                    )}
                </Card>
            </section>
        );
    }

    const context: PersonnelDirectoryContext = {
        ...directory,
        can_manage,
        full_access,
        can_view_availability,
        can_read_availability,
    };
    return <Outlet context={context} />;
}

export default function PersonnelWorkspace() {
    const { user } = useAuth();
    const directory_route = useMatch({ path: "/personnel", end: true });
    const availability_route = useMatch({
        path: "/personnel/availability",
        end: true,
    });
    if (!user) return <Navigate to="/403" replace />;
    const has_personnel = user.features.includes("Personnel");
    const full_access =
        has_personnel && user.features.includes("User Accounts");
    const can_view_availability = user.features.includes("Availability");
    const manages_availability =
        can_view_availability && user.features.includes("User Accounts");
    // Directory is shared; employee details, forms and documents are admin-only.
    if (!full_access && !directory_route && !availability_route)
        return <Navigate to="/403" replace />;
    if (availability_route && !can_view_availability)
        return <Navigate to="/personnel" replace />;
    // Switching between the shared directory and a personal roster must discard
    // the previous roster, but admin detail navigation keeps the shared context.
    const personal_roster = Boolean(availability_route && !full_access);
    return (
        <DirectoryOutlet
            key={`${user.account_UUID}:${personal_roster ? "personal" : "directory"}`}
            account_id={user.account_UUID}
            full_access={full_access}
            can_manage={full_access}
            can_view_availability={can_view_availability}
            can_read_availability={has_personnel || can_view_availability}
            personal_roster={personal_roster}
            availability_employee_id={
                availability_route && !manages_availability
                    ? user.emp_UUID
                    : undefined
            }
        />
    );
}
