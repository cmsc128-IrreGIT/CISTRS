import { useState } from "react";
import ResponsiveFilterToolbar from "../../../shared/components/forms/responsive_filter_toolbar";
import SearchInput from "../../../shared/components/forms/search_input";
import FormSelect from "../../../shared/components/ui/form_select";
import { employee_name } from "../../../shared/utils/employee_name";
import { INVENTORY_FILTER_SELECT } from "../constants/inventory_constants";
import { STOCK_HISTORY_DATE_RANGES } from "../constants/stock_history_constants";
import Card from "../../../shared/components/ui/card";
import Button from "../../../shared/components/ui/button";
import Pagination from "../../../shared/components/ui/pagination";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import {
    InventoryBreadcrumbs,
    InventoryTabs,
} from "../components/inventory_workspace";
import {
    StockMovementDetails,
    StockMovementTable,
} from "../components/stock_movements";
import useInventoryHistory from "../hooks/use_inventory_history";
import type { InventoryTransaction } from "../types/inventory_types";

export default function InventoryCorrectionsPage() {
    const { history, is_loading, error, reload } = useInventoryHistory();
    const [selected, set_selected] = useState<InventoryTransaction | null>(
        null,
    );
    const [search, set_search] = useState("");
    const [location, set_location] = useState("");
    const [days, set_days] = useState("");
    const rows = history.filter((row) => row.transaction_type === "ADJUSTMENT");
    const locations = [
        ...new Set(rows.map((row) => row.status.location.location_name)),
    ].sort((first, second) => first.localeCompare(second));
    const term = search.trim().toLowerCase();
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (Number(days) - 1));
    const cutoff_day = new Date(
        cutoff.getTime() - cutoff.getTimezoneOffset() * 60_000,
    )
        .toISOString()
        .slice(0, 10);
    const filtered = rows.filter(
        (row) =>
            (!location || row.status.location.location_name === location) &&
            (!days ||
                (row.movement_date
                    ? row.movement_date.slice(0, 10) >= cutoff_day
                    : Date.parse(row.created_at) >= cutoff.getTime())) &&
            [
                row.status.part.part_name,
                row.status.part.part_number,
                row.status.location.location_name,
                row.status.location.storage_area ?? "",
                employee_name(row.updater),
                row.remarks ?? "",
                row.reference ?? "",
            ].some((value) => value.toLowerCase().includes(term)),
    );
    const active = Boolean(term || location || days);
    function clear_filters() {
        set_search("");
        set_location("");
        set_days("");
    }
    const { visible_rows, footer } = useTablePagination(
        filtered,
        JSON.stringify([term, location, days]),
        undefined,
        -1,
        true,
    );
    return (
        <section aria-labelledby="page_title" className="space-y-4">
            <InventoryBreadcrumbs current="Stock corrections" />
            <h1 id="page_title" className="sr-only">
                Stock corrections
            </h1>
            <Card>
                <InventoryTabs />
                <ResponsiveFilterToolbar
                    active_count={[location, days].filter(Boolean).length}
                    search_active={Boolean(term)}
                    on_clear={clear_filters}
                    className="filter-toolbar inline-record-toolbar mb-4 rounded-md bg-[#f5f8fa] p-4"
                >
                    <div className="filter-toolbar-search grid gap-1.5">
                        <p aria-hidden="true" className="text-sm font-medium">
                            Search
                        </p>
                        <SearchInput
                            value={search}
                            on_change={set_search}
                            label="Search stock corrections"
                            placeholder="Item, part number, or recorded by"
                        />
                    </div>
                    <label className="filter-toolbar-field grid gap-1.5 text-sm font-medium">
                        Location
                        <FormSelect
                            className={INVENTORY_FILTER_SELECT}
                            value={location}
                            onChange={(event) =>
                                set_location(event.currentTarget.value)
                            }
                        >
                            <option value="">All locations</option>
                            {locations.map((name) => (
                                <option key={name} value={name}>
                                    {name}
                                </option>
                            ))}
                        </FormSelect>
                    </label>
                    <label className="filter-toolbar-field grid gap-1.5 text-sm font-medium">
                        Date range
                        <FormSelect
                            className={INVENTORY_FILTER_SELECT}
                            value={days}
                            onChange={(event) =>
                                set_days(event.currentTarget.value)
                            }
                        >
                            <option value="">All dates</option>
                            {STOCK_HISTORY_DATE_RANGES.map((day) => (
                                <option key={day} value={day}>
                                    Last {day} days
                                </option>
                            ))}
                        </FormSelect>
                    </label>
                    <div className="filter-toolbar-actions">
                        {active && (
                            <Button variant="ghost" onClick={clear_filters}>
                                Clear search and filters
                            </Button>
                        )}
                    </div>
                </ResponsiveFilterToolbar>
                {is_loading ? (
                    <ScreenLoading
                        compact
                        label="Loading stock corrections..."
                    />
                ) : error ? (
                    <div role="alert">
                        <p className="text-sm text-red-700">{error}</p>
                        <Button variant="ghost" onClick={() => void reload()}>
                            Try again
                        </Button>
                    </div>
                ) : (
                    <>
                        <StockMovementTable
                            rows={visible_rows}
                            has_history={rows.length > 0}
                            show_reference={false}
                            on_view={set_selected}
                        />
                        <Pagination {...footer} item_label="adjustment" />
                    </>
                )}
            </Card>
            {selected && (
                <StockMovementDetails
                    selected={selected}
                    on_close={() => set_selected(null)}
                />
            )}
        </section>
    );
}
