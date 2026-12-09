// CISTRS: clean detail navigation v1
import useRecordDetailNavigation from "../../../shared/hooks/use_record_detail_navigation";
import {
    logbook_readable_reference,
    logbook_navigation_label,
} from "../../../shared/utils/record_route_reference";
import { Link, Outlet, useParams } from "react-router";
import EmptyState from "../../../shared/components/feedback/empty_state";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import Card from "../../../shared/components/ui/card";
import LoadingState from "../../../shared/components/feedback/loading_state";
import ErrorState from "../../../shared/components/feedback/error_state";
import { button_styles } from "../../../shared/styles/button_styles";
import LogbookDetails from "../components/logbook_details";
import { useLogbookData } from "../hooks/use_logbook";
import { entry_reference } from "../utils/logbook_entries";

export default function LogbookDetailsPage() {
    const { entry_id: route_entry_id } = useParams();
    const { records, is_loading, error, reload } = useLogbookData();
    const entry = useRecordDetailNavigation(
        "logbook",
        route_entry_id,
        records,
        (row) => row.sector_UUID,
        logbook_readable_reference,
        logbook_navigation_label,
        !is_loading && !error,
    );

    return (
        <section aria-labelledby="page_title" className="space-y-4">
            <WorkspaceBreadcrumbs
                parents={[{ label: "Logbook", to: "/logbook" }]}
                current={entry ? entry_reference(entry) : "Entry not found"}
            />
            {is_loading ? (
                <Card>
                    <LoadingState message="Loading logbook entry…" />
                </Card>
            ) : error ? (
                <Card>
                    <ErrorState description={error} on_retry={reload} />
                </Card>
            ) : entry ? (
                <LogbookDetails entry={entry} />
            ) : (
                <Card>
                    <EmptyState
                        title="Entry not found"
                        description="Open the Logbook and select the flight. A route-only link does not identify an individual flight."
                        action={
                            <Link
                                to="/logbook"
                                className={button_styles("secondary")}
                            >
                                Return to logbook
                            </Link>
                        }
                    />
                </Card>
            )}
            {entry && <Outlet />}
        </section>
    );
}
