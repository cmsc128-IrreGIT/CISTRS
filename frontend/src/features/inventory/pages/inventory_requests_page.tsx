import { ChevronRight, Plus } from "lucide-react";
import { useContext, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import Button from "../../../shared/components/ui/button";
import ResponsiveFilterToolbar from "../../../shared/components/forms/responsive_filter_toolbar";
import SearchInput from "../../../shared/components/forms/search_input";
import FormSelect from "../../../shared/components/ui/form_select";
import { INVENTORY_FILTER_SELECT } from "../constants/inventory_constants";
import { STOCK_HISTORY_DATE_RANGES } from "../constants/stock_history_constants";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import type { TableColumn } from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import StatusBadge from "../../../shared/components/ui/status_badge";
import EmptyState from "../../../shared/components/feedback/empty_state";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import { AuthContext } from "../../auth/hooks/auth_context";
import {
    InventoryBreadcrumbs,
    InventoryTabs,
} from "../components/inventory_workspace";
import {
    RequestDetailsDialog,
    RequestResultDialog,
    RequestStockDialog,
} from "../components/inventory_request_dialog";
import { WorkflowError } from "../components/inventory_workflow_fields";
import { INVENTORY_CORRECTIONS_PATH } from "../constants/inventory_constants";
import {
    INVENTORY_REQUEST_PAGE_COPY,
    REQUEST_STATUS_LABELS,
} from "../constants/inventory_workflow_constants";
import useActiveInventory from "../hooks/use_active_inventory";
import useInventoryQuery from "../hooks/use_inventory_query";
import { get_restock_requests } from "../services/inventory_services";
import type { InventoryRequestPreview } from "../types/inventory_types";
import {
    can_review_inventory_requests,
    inventory_location_label,
    inventory_request_date,
} from "../utils/inventory_workflows";
import InventoryCorrectionsPage from "./inventory_corrections_page";
import { button_styles } from "../../../shared/styles/button_styles";

export default function InventoryRequestsPage({
    correction = false,
}: {
    correction?: boolean;
}) {
    return correction ? (
        <InventoryCorrectionsPage />
    ) : (
        <InventoryRestockRequestsPage />
    );
}

function InventoryRestockRequestsPage({
    correction = false,
}: {
    correction?: boolean;
}) {
    const user = useContext(AuthContext)?.user;
    const can_review = can_review_inventory_requests(
        user?.position?.position_name || user?.roles?.join(" ") || "",
    );
    const [params] = useSearchParams();
    const kind = correction ? "CORRECTION" : "RESTOCK";
    const copy = INVENTORY_REQUEST_PAGE_COPY[kind];
    const [creating, set_creating] = useState(false);
    const [selected, set_selected] = useState<InventoryRequestPreview>();
    const [message, set_message] = useState("");
    const { items, is_loading, error, reload } = useActiveInventory();
    const requests = useInventoryQuery(get_restock_requests, true);
    const rows = requests.rows;
    const [search, set_search] = useState("");
    const [status, set_status] = useState("");
    const [days, set_days] = useState("");
    const term = search.trim().toLowerCase();
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (Number(days) - 1));
    const filtered = rows.filter((row) => {
        return (
            (!status || row.status === status) &&
            (!days || Date.parse(row.created_at) >= cutoff.getTime()) &&
            [
                row.part.part_name,
                row.part.part_number,
                row.requester,
                row.location?.location_name ?? "",
                row.location?.storage_area ?? "",
            ].some((value) => value.toLowerCase().includes(term))
        );
    });
    const clear_filters = () => {
        set_search("");
        set_status("");
        set_days("");
    };
    const { visible_rows, footer } = useTablePagination(
        filtered,
        JSON.stringify([kind, term, status, days]),
        undefined,
        -1,
        true,
    );

    if (!correction && params.get("kind") === "correction") {
        return <Navigate replace to={INVENTORY_CORRECTIONS_PATH} />;
    }

    const columns: TableColumn<InventoryRequestPreview>[] = [
        {
            id: "date",
            header: "Date requested",
            render: (row) => inventory_request_date(row.created_at),
        },
        {
            id: "item",
            cell_class_name: "min-w-36 wrap-anywhere",
            header: "Item",
            render: (row) => row.part.part_name,
        },
        {
            id: "quantity",
            header: copy.quantity_header,
            render: (row) => `${row.quantity} ${row.part.unit_of_measure}`,
        },
        {
            id: "destination",
            header: copy.destination_header,
            render: (row) =>
                correction && row.location
                    ? inventory_location_label(row.location)
                    : inventory_request_date(row.needed_by),
        },
        {
            id: "requester",
            header: "Requested by",
            render: (row) => row.requester,
        },
        {
            id: "status",
            header: "Status",
            render: (row) => (
                <StatusBadge
                    tone={
                        row.status === "APPROVED"
                            ? "success"
                            : row.status === "RETURNED"
                              ? "danger"
                              : "warning"
                    }
                >
                    {row.status === "RETURNED"
                        ? "Rejected"
                        : REQUEST_STATUS_LABELS[row.status]}
                </StatusBadge>
            ),
        },
        {
            id: "action",
            header: "Action",
            render: (row) => (
                <Button
                    variant="ghost"
                    className="text-link"
                    onClick={() => set_selected(row)}
                >
                    {row.status === "PENDING" && can_review ? (
                        "Review"
                    ) : (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            View details{" "}
                            <ChevronRight
                                size={14}
                                className="shrink-0"
                                aria-hidden="true"
                            />
                        </span>
                    )}
                </Button>
            ),
        },
    ];

    return (
        <section aria-labelledby="page_title" className="space-y-4">
            <InventoryBreadcrumbs current={copy.title} />
            <h1 id="page_title" className="sr-only">
                {copy.title}
            </h1>
            <Card>
                <InventoryTabs />
                {!correction && (
                    <ResponsiveFilterToolbar
                        active_count={[status, days].filter(Boolean).length}
                        search_active={Boolean(term)}
                        on_clear={clear_filters}
                        className="filter-toolbar inline-record-toolbar mb-4 rounded-md bg-[#f5f8fa] p-4"
                    >
                        <div className="filter-toolbar-search grid gap-1.5">
                            <p
                                aria-hidden="true"
                                className="text-sm font-medium"
                            >
                                Search
                            </p>
                            <SearchInput
                                value={search}
                                on_change={set_search}
                                label="Search restock requests"
                                placeholder="Item, part number, or requester"
                            />
                        </div>
                        <label className="filter-toolbar-field grid gap-1.5 text-sm font-medium">
                            Status
                            <FormSelect
                                className={INVENTORY_FILTER_SELECT}
                                aria-label="Status"
                                value={status}
                                onChange={(event) =>
                                    set_status(event.currentTarget.value)
                                }
                            >
                                <option value="">All statuses</option>
                                <option value="PENDING">Submitted</option>
                                <option value="APPROVED">Approved</option>
                                <option value="RETURNED">Rejected</option>
                            </FormSelect>
                        </label>
                        <label className="filter-toolbar-field grid gap-1.5 text-sm font-medium">
                            Date requested
                            <FormSelect
                                className={INVENTORY_FILTER_SELECT}
                                aria-label="Date requested"
                                value={days}
                                onChange={(event) =>
                                    set_days(event.currentTarget.value)
                                }
                            >
                                <option value="">All dates</option>
                                {STOCK_HISTORY_DATE_RANGES.map((range) => (
                                    <option key={range} value={range}>
                                        Last {range} days
                                    </option>
                                ))}
                            </FormSelect>
                        </label>
                        <div className="filter-toolbar-actions">
                            <Button
                                className={button_styles("primary")}
                                disabled={!items.length}
                                onClick={() => set_creating(true)}
                            >
                                <Plus size={16} aria-hidden="true" /> Request
                                stock
                            </Button>
                        </div>
                    </ResponsiveFilterToolbar>
                )}
                {error || requests.error ? (
                    <>
                        <WorkflowError message={error || requests.error} />
                        <Button
                            variant="ghost"
                            onClick={() => {
                                if (error) void reload();
                                if (requests.error) void requests.reload();
                            }}
                        >
                            Try again
                        </Button>
                    </>
                ) : is_loading || requests.is_loading ? (
                    <ScreenLoading compact label="Loading inventory items…" />
                ) : !rows.length ? (
                    <EmptyState
                        title={copy.empty_title}
                        description={copy.empty_description}
                    />
                ) : !filtered.length ? (
                    <>
                        <EmptyState
                            title="No matching restock requests"
                            description="Try a different search or clear the filters."
                        />
                        <div className="flex justify-center">
                            <Button variant="secondary" onClick={clear_filters}>
                                Clear search and filters
                            </Button>
                        </div>
                    </>
                ) : (
                    <>
                        <DataTable
                            inventory
                            caption={copy.title}
                            columns={columns}
                            rows={visible_rows}
                            get_row_key={(row) => row.request_UUID}
                        />
                        <Pagination {...footer} item_label="request" />
                    </>
                )}
            </Card>
            {creating && (
                <RequestStockDialog
                    items={items}
                    on_close={() => set_creating(false)}
                    on_saved={() => {
                        void requests.refresh();
                        set_creating(false);
                        set_message("Restock request submitted");
                    }}
                />
            )}
            {selected && (
                <RequestDetailsDialog
                    key={selected.request_UUID}
                    request={selected}
                    can_review={can_review}
                    on_close={() => set_selected(undefined)}
                    on_reviewed={(status) => {
                        void requests.refresh();
                        if (status === "APPROVED") void reload();
                        set_selected(undefined);
                        set_message(
                            status === "APPROVED"
                                ? "Request approved"
                                : "Request rejected",
                        );
                    }}
                />
            )}
            {message && (
                <RequestResultDialog
                    message={message}
                    on_close={() => set_message("")}
                />
            )}
        </section>
    );
}
