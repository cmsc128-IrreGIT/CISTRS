import { useEffect, useState } from "react";
import { DEFAULT_TABLE_PAGE_SIZE } from "../../../shared/constants/pagination_constants";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import StatusBadge, {
    type StatusTone,
} from "../../../shared/components/ui/status_badge";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import SearchInput from "../../../shared/components/forms/search_input";
import {
    list_audit_events,
    type AuditEventPage,
    type AuditEvent,
} from "../services/audit_service";

const page_size_default = DEFAULT_TABLE_PAGE_SIZE;
const timestamp_format = new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
});

const action_labels: Record<string, string> = {
    CREATE: "Added",
    UPDATE: "Updated",
    DEACTIVATE: "Deactivated",
    REACTIVATE: "Reactivated",
    DELETE: "Deleted",
    ASSIGN: "Assigned",
    RETURN: "Returned",
    STATUS_CHANGE: "Status changed",
};

function is_reference_data(record_type: string) {
    return (
        record_type === "ReferenceCatalog" || record_type === "ReferenceOption"
    );
}

function format_action(row: AuditEvent) {
    if (is_reference_data(row.record_type) || row.record_type === "Base") {
        if (row.action === "DEACTIVATE") return "Disabled";
        if (row.action === "REACTIVATE") return "Enabled";
    }
    return action_labels[row.action] ?? row.action;
}

function action_tone(action: string): StatusTone {
    switch (action) {
        case "CREATE":
        case "REACTIVATE":
            return "success";
        case "UPDATE":
        case "STATUS_CHANGE":
        case "ASSIGN":
        case "RETURN":
            return "info";
        case "DELETE":
            return "danger";
        default:
            return "neutral";
    }
}

function format_record_type(record_type: string) {
    if (is_reference_data(record_type)) return "Reference data";
    return record_type.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

function format_summary(row: AuditEvent) {
    if (!is_reference_data(row.record_type)) return row.summary;
    // Catalog keys occur at the end of these generated reference-data messages.
    return row.summary.replace(
        /\b(in|to) ([a-z]+(?:[-_][a-z]+)+)$/,
        (_, preposition: string, key: string) => {
            const label = key.replace(/[-_]/g, " ").replace(/^ad /, "AD ");
            return `${preposition} ${label[0].toUpperCase()}${label.slice(1)}`;
        },
    );
}

export default function AuditHistoryPage() {
    const [page, set_page] = useState(1);
    const [page_size, set_page_size] = useState(page_size_default);
    const [search, set_search] = useState("");
    const [data, set_data] = useState<AuditEventPage>();
    const [error, set_error] = useState("");
    const [loading, set_loading] = useState(true);
    const [retry, set_retry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        void list_audit_events(
            {
                q: search.trim() || undefined,
                limit: page_size,
                offset: (page - 1) * page_size,
            },
            controller.signal,
        )
            .then((result) => {
                if (!controller.signal.aborted) set_data(result);
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted)
                    set_error(
                        cause instanceof Error
                            ? cause.message
                            : "Unable to load activity log.",
                    );
            })
            .finally(() => {
                if (!controller.signal.aborted) set_loading(false);
            });
        return () => controller.abort();
    }, [page, page_size, retry, search]);

    return (
        <section aria-labelledby="page_title" className="min-w-0 space-y-4">
            <h1 id="page_title" className="sr-only">
                Activity Log
            </h1>
            <Card title="Activity records" className="min-w-0">
                <p className="mb-4 text-sm text-slate-600">
                    Review recorded changes to system records, including who
                    made them and when.
                </p>
                <div className="filter-toolbar mb-4 rounded-lg bg-slate-50 p-3">
                    <div className="filter-toolbar-search grid gap-1.5">
                        <p
                            aria-hidden="true"
                            className="text-sm text-slate-700"
                        >
                            Search activity log
                        </p>
                        <SearchInput
                            label="Search activity log"
                            placeholder="Search action, record, details, or user"
                            value={search}
                            on_change={(value) => {
                                set_search(value);
                                set_page(1);
                                set_loading(true);
                                set_error("");
                            }}
                        />
                    </div>
                </div>
                {error ? (
                    <div className="space-y-3">
                        <p role="alert" className="text-sm text-red-700">
                            {error}
                        </p>
                        <Button
                            variant="secondary"
                            onClick={() => {
                                set_loading(true);
                                set_error("");
                                set_retry((current) => current + 1);
                            }}
                        >
                            Retry
                        </Button>
                    </div>
                ) : loading && !data ? (
                    <ScreenLoading compact label="Loading activity log…" />
                ) : (
                    <>
                        {loading && (
                            <p
                                role="status"
                                className="mb-2 text-sm text-slate-500"
                            >
                                Updating activity log…
                            </p>
                        )}
                        {!!data?.records.length && (
                            <p className="mb-2 text-xs text-slate-500 @min-[52rem]/workspace:hidden">
                                Scroll horizontally to see all columns.
                            </p>
                        )}
                        <DataTable
                            inventory
                            caption="Activity log"
                            empty_title="No activity records found"
                            empty_description="Successful record changes will appear here."
                            get_row_key={(row) => String(row.event_key)}
                            rows={data?.records ?? []}
                            columns={[
                                {
                                    id: "created_at",
                                    header: "Date and time",
                                    cell_class_name:
                                        "min-w-[8rem] align-top py-2.5! @min-[52rem]/workspace:py-4!",
                                    render: (row) => {
                                        const timestamp = Date.parse(
                                            row.created_at,
                                        );
                                        return Number.isFinite(timestamp)
                                            ? timestamp_format.format(timestamp)
                                            : "—";
                                    },
                                },
                                {
                                    id: "action",
                                    header: "Action",
                                    cell_class_name:
                                        "min-w-[6rem] align-top py-2.5! @min-[52rem]/workspace:py-4!",
                                    render: (row) => (
                                        <StatusBadge
                                            tone={action_tone(row.action)}
                                        >
                                            {format_action(row)}
                                        </StatusBadge>
                                    ),
                                },
                                {
                                    id: "record",
                                    header: "Record",
                                    cell_class_name:
                                        "min-w-[8rem] align-top py-2.5! @min-[52rem]/workspace:py-4! wrap-anywhere",
                                    render: (row) => (
                                        <strong>
                                            {format_record_type(
                                                row.record_type,
                                            )}
                                        </strong>
                                    ),
                                },
                                {
                                    id: "summary",
                                    header: "Details",
                                    cell_class_name:
                                        "min-w-[13rem] align-top py-2.5! @min-[52rem]/workspace:py-4! wrap-anywhere",
                                    render: (row) => format_summary(row),
                                },
                                {
                                    id: "actor",
                                    header: "Changed by",
                                    cell_class_name:
                                        "min-w-[10rem] align-top py-2.5! @min-[52rem]/workspace:py-4! wrap-anywhere",
                                    render: (row) => (
                                        <>
                                            <span className="block">
                                                {row.actor_name}
                                            </span>
                                            <span className="text-xs text-slate-500">
                                                {row.actor_username}
                                            </span>
                                        </>
                                    ),
                                },
                            ]}
                        />
                        {data && (
                            <Pagination
                                page={page}
                                page_size={page_size}
                                default_page_size={page_size_default}
                                total_items={data.total}
                                item_label="record"
                                plural_label="records"
                                on_page_change={(next_page) => {
                                    set_page(next_page);
                                    set_loading(true);
                                    set_error("");
                                }}
                                on_page_size_change={(size) => {
                                    set_page_size(size);
                                    set_page(1);
                                    set_loading(true);
                                    set_error("");
                                }}
                            />
                        )}
                    </>
                )}
            </Card>
        </section>
    );
}
