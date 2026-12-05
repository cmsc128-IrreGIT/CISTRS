import {
    has_availability_access,
    has_availability_management,
    has_availability_read_access,
} from "../config/availability_access";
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
    employee_id,
    admin,
    private_view,
    can_view_availability,
    can_read_availability,
    can_view_qualifications,
    qualification_only,
    personal_roster,
    availability_employee_id,
    record_view_id,
}: {
    account_id: string;
    employee_id: string;
    admin: boolean;
    private_view: boolean;
    can_view_availability: boolean;
    can_read_availability: boolean;
    can_view_qualifications: boolean;
    qualification_only: boolean;
    personal_roster: boolean;
    availability_employee_id?: string;
    record_view_id?: string;
}) {
    const directory = usePersonnelRecords(
        account_id,
        true,
        admin,
        can_read_availability,
        availability_employee_id,
        personal_roster,
        record_view_id,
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
        can_manage: admin,
        full_access: admin || private_view,
        employee_id,
        can_view_qualifications,
        qualification_only,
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
    const detail_route = useMatch({
        path: "/personnel/:personnel_id",
        end: true,
    });
    const document_route = useMatch({
        path: "/personnel/:personnel_id/documents",
        end: true,
    });
    if (!user) return <Navigate to="/403" replace />;
    const has_personnel = user.features.includes("Personnel");
    const admin = has_personnel && user.features.includes("User Accounts");
    const can_view_availability = has_availability_access(user.features);
    const manages_availability = has_availability_management(user.features);
    const target = (document_route ?? detail_route)?.params.personnel_id;
    const record_route =
        !directory_route &&
        !availability_route &&
        target !== "new" &&
        Boolean(target);
    const own_record = record_route && target === user.emp_UUID;
    const professional_view =
        record_route && !document_route && has_personnel && !own_record;
    // Basic details are shared; edits and other employees' documents remain restricted.
    if (
        !admin &&
        !directory_route &&
        !availability_route &&
        !own_record &&
        !(record_route && !document_route)
    )
        return <Navigate to="/403" replace />;
    if (availability_route && !can_view_availability)
        return <Navigate to="/personnel" replace />;
    const personal_roster = Boolean(availability_route && !admin);
    const record_view_id = !admin && record_route ? target : undefined;
    // A new scope remounts the loader, preventing private data from persisting in
    // a different employee's view or in the shared Directory.
    return (
        <DirectoryOutlet
            key={`${user.account_UUID}:${record_view_id ?? (personal_roster ? "personal" : "directory")}`}
            account_id={user.account_UUID}
            employee_id={user.emp_UUID}
            admin={admin}
            private_view={Boolean(own_record)}
            can_view_qualifications={has_personnel}
            qualification_only={!admin && Boolean(professional_view)}
            can_view_availability={can_view_availability}
            can_read_availability={has_availability_read_access(user.features)}
            personal_roster={personal_roster}
            availability_employee_id={
                record_view_id ??
                (availability_route && !manages_availability
                    ? user.emp_UUID
                    : undefined)
            }
            record_view_id={record_view_id}
        />
    );
}
