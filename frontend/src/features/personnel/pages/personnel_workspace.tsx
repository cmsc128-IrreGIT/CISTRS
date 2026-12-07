import {
    find_personnel_route_record,
    personnel_profile_path,
    personnel_uuid_pattern,
} from "../utils/personnel_routes";
import { list_staff_directory } from "../services/personnel_service";
import { useEffect, useMemo, useState } from "react";
import {
    has_availability_access,
    has_availability_management,
    has_availability_read_access,
} from "../config/availability_access";
import { is_pilot_or_captain } from "../../../shared/components/navigation/workspace";
import { useLocation, Navigate, Outlet, useMatch } from "react-router";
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
    const location = useLocation();
    const route_match = useMatch({
        path: "/personnel/:personnel_id/*",
        end: true,
    });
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
    const route = route_match?.params.personnel_id;
    const suffix = route_match?.params["*"] ?? "";
    if (route && ["", "edit", "documents"].includes(suffix)) {
        const record = find_personnel_route_record(
            context.rows,
            route,
            context.employee_id,
        );
        if (record) {
            const canonical =
                personnel_profile_path(record, context) +
                (suffix ? "/" + suffix : "");
            if (location.pathname !== canonical)
                return (
                    <Navigate
                        to={canonical + location.search + location.hash}
                        state={location.state}
                        replace
                    />
                );
        }
    }
    return <Outlet context={context} />;
}

// A result is tied to both the current account and the requested alias. A
// previous account's lookup can never grant private access after switching users.
function usePersonnelAlias(
    account: string | undefined,
    alias: string | undefined,
) {
    // Fresh identity per account/alias transition: never reuse an earlier lookup
    // merely because the user navigated back to the same employee number.
    const request = useMemo(() => ({ account, alias }), [account, alias]);
    const [result, set_result] = useState<{
        request: typeof request;
        id?: string;
        error?: string;
    }>();
    const [attempt, set_attempt] = useState(0);
    useEffect(() => {
        if (!request.account || !request.alias) return;
        const controller = new AbortController();
        void list_staff_directory(controller.signal)
            .then((rows) => {
                if (controller.signal.aborted) return;
                const row = find_personnel_route_record(rows, request.alias);
                set_result(
                    row
                        ? { request, id: row.id }
                        : { request, error: "Personnel record not found." },
                );
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted)
                    set_result({
                        request,
                        error:
                            cause instanceof Error
                                ? cause.message
                                : "Unable to locate personnel record.",
                    });
            });
        return () => controller.abort();
    }, [request, attempt]);
    const current = result?.request === request ? result : undefined;
    return {
        id: current?.id,
        error: current?.error,
        loading: Boolean(alias && !current),
        retry: () => {
            set_result(undefined);
            set_attempt((value) => value + 1);
        },
    };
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
    const raw_target = (document_route ?? detail_route)?.params.personnel_id;
    const is_admin = Boolean(
        user?.features.includes("Personnel") &&
        user.features.includes("User Accounts"),
    );
    // For non-admins, only the own-profile alias or the existing own UUID may
    // enter the standalone legacy document route. Others' documents stay denied.
    const alias =
        user &&
        !is_admin &&
        !directory_route &&
        !availability_route &&
        detail_route &&
        raw_target &&
        raw_target !== "new" &&
        raw_target !== "me" &&
        raw_target !== user.emp_UUID &&
        !personnel_uuid_pattern.test(raw_target)
            ? raw_target
            : undefined;
    const resolution = usePersonnelAlias(user?.account_UUID, alias);
    if (!user) return <Navigate to="/403" replace />;
    if (resolution.loading || resolution.error)
        return (
            <section className="space-y-4">
                <WorkspaceBreadcrumbs current="Personnel" />
                <Card>
                    {resolution.error ? (
                        <>
                            <p
                                role="alert"
                                className="mb-3 text-sm text-red-700"
                            >
                                {resolution.error}
                            </p>
                            <Button
                                variant="secondary"
                                onClick={resolution.retry}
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
    const has_personnel = user.features.includes("Personnel");
    const admin = has_personnel && user.features.includes("User Accounts");
    const pilot = is_pilot_or_captain(user);
    const can_view_availability = has_availability_access(user.features, pilot);
    const manages_availability = has_availability_management(user.features);
    const target =
        raw_target === "me"
            ? user.emp_UUID
            : alias
              ? resolution.id
              : raw_target;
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
            can_read_availability={has_availability_read_access(
                user.features,
                pilot,
            )}
            personal_roster={personal_roster}
            availability_employee_id={
                manages_availability ? record_view_id : user.emp_UUID
            }
            record_view_id={record_view_id}
        />
    );
}
