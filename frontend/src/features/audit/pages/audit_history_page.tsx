import { useEffect, useState } from "react";
import { DEFAULT_TABLE_PAGE_SIZE } from "../../../shared/constants/pagination_constants";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import SearchInput from "../../../shared/components/forms/search_input";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import {
    list_audit_events,
    type AuditEventPage,
} from "../services/audit_service";

const page_size_default = DEFAULT_TABLE_PAGE_SIZE;
const timestamp_format = new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
});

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
                            : "Unable to load audit history.",
                    );
            })
            .finally(() => {
                if (!controller.signal.aborted) set_loading(false);
            });
        return () => controller.abort();
    }, [page, page_size, retry, search]);

    return (
        <section
            aria-labelledby="page_title"
            className="min-w-0 space-y-4"
        >
            <WorkspaceBreadcrumbs current="Audit Trail" />
            <h1 id="page_title" className="sr-only">
                Audit Trail
            </h1>
            <p className="text-sm text-slate-600">
                Review successful changes to system records and the users who
                performed them.
            </p>
            <Card>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-semibold text-[#0b2238]">
                        Audit events
                    </h2>
                </div>
                <div className="filter-toolbar mb-4 rounded-lg bg-slate-50 p-3">
                    <div className="filter-toolbar-search grid gap-1.5">
                        <p
                            aria-hidden="true"
                            className="text-sm text-slate-700"
                        >
                            Search audit history
                        </p>
                        <SearchInput
                            label="Search audit history"
                            placeholder="Search action, record, summary, or user"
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
                    <ScreenLoading
                        compact
                        label="Loading audit history…"
                    />
                ) : (
                    <>
                        {loading && (
                            <p
                                role="status"
                                className="mb-2 text-sm text-slate-500"
                            >
                                Updating audit history…
                            </p>
                        )}
                        <DataTable
                            inventory
                            caption="Audit history"
                            empty_title="No audit events found"
                            empty_description="Successful record changes will appear here."
                            get_row_key={(row) => row.audit_UUID}
                            rows={data?.records ?? []}
                            columns={[
                                {
                                    id: "created_at",
                                    header: "When",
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
                                    render: (row) => row.action,
                                },
                                {
                                    id: "record",
                                    header: "Affected record",
                                    render: (row) => (
                                        <span className="break-all">
                                            <strong>{row.record_type}</strong>
                                            <br />
                                            <code>{row.record_id}</code>
                                        </span>
                                    ),
                                },
                                {
                                    id: "summary",
                                    header: "Summary",
                                    render: (row) => row.summary,
                                },
                                {
                                    id: "actor",
                                    header: "Performed by",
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
                                item_label="event"
                                plural_label="events"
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
