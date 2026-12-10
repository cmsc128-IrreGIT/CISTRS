import ResponsiveFilterToolbar from "../../../shared/components/forms/responsive_filter_toolbar";
import FormSelect from "../../../shared/components/ui/form_select";
import { useEffect, useId, useState } from "react";
import DateRangePicker from "../../../shared/components/forms/date_range_picker";
import Button from "../../../shared/components/ui/button";
import { FieldHelp } from "../../../shared/components/forms/form_field";
import Card from "../../../shared/components/ui/card";
import StatusBadge, {
    type StatusTone,
} from "../../../shared/components/ui/status_badge";
import DataTable from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import SearchInput from "../../../shared/components/forms/search_input";
import { DEFAULT_TABLE_PAGE_SIZE } from "../../../shared/constants/pagination_constants";
import {
    InventoryBreadcrumbs,
    InventoryTabs,
} from "../components/inventory_workspace";
import { INVENTORY_FILTER_SELECT } from "../constants/inventory_constants";
import { inventory_today } from "../utils/inventory_workflows";
import { get_inventory_changes } from "../services/inventory_services";
import type {
    InventoryChange,
    InventoryChangeAction,
    InventoryChangePage,
} from "../types/inventory_types";

const actions = [
    "RECEIPT",
    "ISSUE",
    "ADJUSTMENT",
    "RETURN",
    "TRANSFER",
    "CREATE",
    "UPDATE",
    "DEACTIVATE",
    "REACTIVATE",
] as const satisfies readonly InventoryChangeAction[];

const action_labels: Record<InventoryChangeAction, string> = {
    RECEIPT: "Received",
    ISSUE: "Issued",
    ADJUSTMENT: "Adjusted",
    RETURN: "Returned",
    TRANSFER: "Transferred",
    CREATE: "Part created",
    UPDATE: "Part updated",
    DEACTIVATE: "Part decommissioned",
    REACTIVATE: "Part reactivated",
};

const activity_tones: Record<InventoryChangeAction, StatusTone> = {
    RECEIPT: "success",
    ISSUE: "info",
    ADJUSTMENT: "neutral",
    RETURN: "success",
    TRANSFER: "info",
    CREATE: "neutral",
    UPDATE: "info",
    DEACTIVATE: "danger",
    REACTIVATE: "success",
};

const timestamp_format = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: true,
});

function format_timestamp(value: string) {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp)
        ? timestamp_format.format(timestamp)
        : "-";
}

function affected_part(row: InventoryChange) {
    if (!row.part_name && !row.part_number) return "Inventory";
    return `${row.part_name ?? "Part"}${
        row.part_number ? ` (${row.part_number})` : ""
    }`;
}

function activity_details(row: InventoryChange) {
    const summary = row.summary.trim();
    const details = { summary, change: "—" };
    if (row.source === "stock") {
        const quantity = / \(location quantity (-?\d+) -> (-?\d+)\)$/.exec(
            summary,
        );
        const description = quantity
            ? summary.slice(0, quantity.index)
            : summary;
        const destination =
            row.action === "ISSUE" && row.aircraft_registration
                ? `${row.location_name} to aircraft ${row.aircraft_registration}`
                : row.location_name;
        const end = destination ? description.indexOf(`${destination} - `) : -1;
        const remarks_start =
            end >= 0 && destination ? end + destination.length : -1;
        return {
            summary:
                remarks_start >= 0
                    ? description.slice(0, remarks_start)
                    : description,
            change: quantity
                ? `Location quantity: ${quantity[1]} → ${quantity[2]}`
                : "—",
        };
    }

    const separator = summary.indexOf(": ");
    if (separator < 0) return details;

    if (
        row.action === "UPDATE" &&
        summary.startsWith("Updated inventory part ")
    ) {
        return {
            ...details,
            summary: summary.slice(0, separator),
            change: summary.slice(separator + 2).replaceAll(" -> ", " → "),
        };
    }
    if (
        row.action === "DEACTIVATE" &&
        summary.startsWith("Decommissioned inventory part ")
    ) {
        return {
            ...details,
            summary: summary.slice(0, separator),
        };
    }
    return details;
}

function performed_by(row: InventoryChange) {
    const name = row.actor_name?.trim();
    const username = row.actor_username?.trim().toLowerCase();
    if (!name || name.toLowerCase() === username) return "Unknown";

    const parts = name.split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]}` : name;
}

export function InventoryChanges({ part_id }: { part_id?: string }) {
    const [page, set_page] = useState(1);
    const [page_size, set_page_size] = useState(DEFAULT_TABLE_PAGE_SIZE);
    const [search, set_search] = useState("");
    const [action, set_action] = useState<InventoryChangeAction | "">("");
    const [from, set_from] = useState("");
    const [to, set_to] = useState("");
    const today = inventory_today();
    const invalid_date_range = Boolean(from && to && from > to);
    const date_filter_id = useId();
    const [data, set_data] = useState<InventoryChangePage>();
    const [error, set_error] = useState("");
    const [loading, set_loading] = useState(true);
    const [retry, set_retry] = useState(0);

    useEffect(() => {
        if (invalid_date_range) return;
        const controller = new AbortController();
        void get_inventory_changes(
            {
                part_UUID: part_id,
                q: search.trim() || undefined,
                action: action || undefined,
                from: from || undefined,
                to: to || undefined,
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
                            : "Unable to load inventory change history.",
                    );
            })
            .finally(() => {
                if (!controller.signal.aborted) set_loading(false);
            });
        return () => controller.abort();
    }, [
        action,
        from,
        invalid_date_range,
        page,
        page_size,
        part_id,
        retry,
        search,
        to,
    ]);

    function reset_filters() {
        set_page(1);
        set_loading(true);
        set_error("");
    }

    return (
        <>
            <div className="mb-4 mt-4 relative flex items-center gap-1">
                <h2 className="font-semibold text-[#0b2238]">
                    Inventory activity
                </h2>
                <FieldHelp
                    id={`${date_filter_id}_inventory_activity_help`}
                    label="Inventory activity"
                    text="Review inventory stock movements and changes to part records. Stock History remains the detailed quantity ledger."
                />
            </div>
            <div className="inventory-change-filter-container">
                <div className="inventory-change-range-region">
                    <ResponsiveFilterToolbar
                        active_count={
                            [action, from || to].filter(Boolean).length
                        }
                        search_active={Boolean(search.trim())}
                        on_clear={() => {
                            set_search("");
                            set_action("");
                            set_from("");
                            set_to("");
                            reset_filters();
                        }}
                        className="record-range-toolbar inventory-change-range-toolbar inventory-change-filter-grid filter-toolbar mb-4 rounded-lg bg-slate-50 p-3 inventory-changes-responsive-toolbar"
                    >
                        <div className="filter-toolbar-search grid gap-1.5">
                            <p
                                aria-hidden="true"
                                className="text-sm text-slate-700"
                            >
                                Search changes
                            </p>
                            <SearchInput
                                label="Search inventory changes"
                                placeholder="Item or activity"
                                value={search}
                                on_change={(value) => {
                                    set_search(value);
                                    set_page(1);
                                    set_loading(true);
                                    set_error("");
                                }}
                            />
                        </div>
                        <label className="filter-toolbar-field grid gap-1.5 text-sm font-medium">
                            Action
                            <FormSelect
                                className={INVENTORY_FILTER_SELECT}
                                value={action}
                                onChange={(event) => {
                                    const value = event.currentTarget.value;
                                    set_action(
                                        actions.find(
                                            (option) => option === value,
                                        ) ?? "",
                                    );
                                    reset_filters();
                                }}
                            >
                                <option value="">All actions</option>
                                {actions.map((value) => (
                                    <option key={value} value={value}>
                                        {action_labels[value]}
                                    </option>
                                ))}
                            </FormSelect>
                        </label>
                        <div className="filter-toolbar-field record-range-field grid gap-1.5 text-sm font-medium">
                            <label htmlFor={`${date_filter_id}_range`}>
                                Date range
                            </label>
                            <DateRangePicker
                                id={`${date_filter_id}_range`}
                                from={from}
                                to={to}
                                max_date={today}
                                className={INVENTORY_FILTER_SELECT}
                                on_change={(start, end) => {
                                    if (start === from && end === to) return;
                                    set_from(start);
                                    set_to(end);
                                    reset_filters();
                                }}
                            />
                        </div>
                    </ResponsiveFilterToolbar>
                </div>
                {invalid_date_range && (
                    <p
                        id={`${date_filter_id}_range_error`}
                        role="alert"
                        className="mt-2 text-sm text-red-700"
                    >
                        The end date must be on or after the start date.
                    </p>
                )}
            </div>
            {invalid_date_range ? null : error ? (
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
                    label="Loading inventory change history..."
                />
            ) : (
                <>
                    {loading && (
                        <p
                            role="status"
                            className="mb-2 text-sm text-slate-500"
                        >
                            Updating inventory changes...
                        </p>
                    )}
                    <DataTable
                        inventory
                        caption="Inventory change history"
                        empty_title="No inventory changes found"
                        empty_description="Stock movements and part record changes will appear here."
                        get_row_key={(row) => row.change_UUID}
                        rows={
                            data?.records.map((row) => ({
                                ...row,
                                details: activity_details(row),
                            })) ?? []
                        }
                        columns={[
                            {
                                id: "created_at",
                                header: "When",
                                render: (row) =>
                                    format_timestamp(row.created_at),
                            },
                            {
                                id: "action",
                                header: "Action",
                                render: (row) => (
                                    <StatusBadge
                                        tone={activity_tones[row.action]}
                                    >
                                        {action_labels[row.action]}
                                    </StatusBadge>
                                ),
                            },
                            {
                                id: "record",
                                header: "Affected record",
                                render: (row) => affected_part(row),
                            },
                            {
                                id: "summary",
                                header: "Summary",
                                render: (row) => (
                                    <span className="font-normal leading-relaxed">
                                        {row.details.summary}
                                    </span>
                                ),
                            },
                            {
                                id: "change",
                                header: "Change",
                                render: (row) => row.details.change,
                            },
                            {
                                id: "actor",
                                header: "Performed by",
                                render: performed_by,
                            },
                        ]}
                    />
                    {data && (
                        <Pagination
                            page={page}
                            page_size={page_size}
                            default_page_size={DEFAULT_TABLE_PAGE_SIZE}
                            total_items={data.total}
                            item_label="change"
                            plural_label="changes"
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
        </>
    );
}

export default function InventoryChangesPage() {
    return (
        <section aria-labelledby="page_title" className="min-w-0 space-y-4">
            <InventoryBreadcrumbs current="Change History" />
            <h1 id="page_title" className="sr-only">
                Inventory Change History
            </h1>
            <Card>
                <InventoryTabs />
                <InventoryChanges />
            </Card>
        </section>
    );
}
