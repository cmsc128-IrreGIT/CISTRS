import { Plus } from "lucide-react";
import { useContext } from "react";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import useRecordHighlight from "../../../shared/hooks/use_record_highlight";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import Pagination from "../../../shared/components/ui/pagination";
import { Link, Outlet, useLocation, useSearchParams } from "react-router";
import { AuthContext } from "../../auth/hooks/auth_context";
import { get_inventory_access } from "../../../shared/components/navigation/workspace";
import InventoryListFilters from "../components/inventory_list_filters";
import {
    InventoryBreadcrumbs,
    InventoryTabs,
} from "../components/inventory_workspace";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import { button_styles } from "../../../shared/styles/button_styles";
import InventoryTable from "../components/inventory_table";
import useActiveInventory from "../hooks/use_active_inventory";
import useInventoryFilters from "../hooks/use_inventory_filters";

import {
    AVAILABLE_STOCK_FILTER_LABELS,
    STOCK_FILTER_LABELS,
    STOCK_FILTER_PARAM,
} from "../constants/inventory_constants";

export default function InventoryPage() {
    const inventory = useActiveInventory();
    const highlight = useRecordHighlight();
    const {
        items: active_items,
        all_items,
        is_loading,
        error,
        reload,
    } = inventory;
    const { search: location_search } = useLocation();

    const read_only =
        get_inventory_access(useContext(AuthContext)?.user ?? null) === "read";
    const [params, set_params] = useSearchParams();
    const requested_stock = params.get(STOCK_FILTER_PARAM) ?? "";
    const stock_filter = Object.hasOwn(
        read_only ? AVAILABLE_STOCK_FILTER_LABELS : STOCK_FILTER_LABELS,
        requested_stock,
    )
        ? requested_stock
        : "";
    // Lookup users see only available items and locations holding positive stock.
    // Keep the item total intact: the location filter is not a stock adjustment.
    const lookup_items = read_only
        ? active_items
              .filter((item) => item.total_quantity > 0)
              .map((item) => ({
                  ...item,
                  locations: (item.locations ?? []).filter(
                      (entry) => entry.current_quantity > 0,
                  ),
              }))
        : active_items;
    function set_stock_filter(value: string) {
        const next = new URLSearchParams(params);
        if (value) next.set(STOCK_FILTER_PARAM, value);
        else next.delete(STOCK_FILTER_PARAM);
        set_params(next, { replace: true });
    }

    const filters = useInventoryFilters(
        lookup_items,
        stock_filter,
        set_stock_filter,
    );
    const {
        search,
        category,
        location,
        filtered_items,
        is_filtered,
        clear_filters,
    } = filters;

    const results = [...filtered_items].sort((first, second) =>
        first.part_name.localeCompare(second.part_name),
    );
    const part_matches = (item: (typeof active_items)[number]) =>
        item.part_UUID === highlight?.id ||
        item.part_number.trim().toUpperCase() === highlight?.id;
    const target_row_index = highlight ? results.findIndex(part_matches) : -1;
    const highlight_row =
        highlight && target_row_index >= 0
            ? { id: results[target_row_index].part_UUID, ref: highlight.ref }
            : undefined;
    const { visible_rows, footer } = useTablePagination(
        results,
        JSON.stringify([search, stock_filter, category, location]),
        undefined,
        target_row_index,
        read_only,
    );
    return (
        <section aria-labelledby="page_title" className="space-y-4">
            <InventoryBreadcrumbs read_only={read_only} />
            <h1 id="page_title" className="sr-only">
                {read_only ? "Stock availability" : "Inventory"}
            </h1>
            <Card>
                {read_only ? (
                    <h2 className="mb-4 font-semibold text-[#0b2238]">
                        Parts available
                    </h2>
                ) : (
                    <InventoryTabs />
                )}
                <InventoryListFilters
                    items={lookup_items}
                    filters={filters}
                    read_only={read_only}
                    action={
                        <>
                            {is_filtered && (
                                <Button
                                    data-compact-filter-clear=""
                                    variant="ghost"
                                    onClick={clear_filters}
                                >
                                    Clear filters
                                </Button>
                            )}
                            {!read_only && (
                                <Link
                                    to={{
                                        pathname: "new",
                                        search: location_search,
                                    }}
                                    state={{ from_inventory: true }}
                                    className={button_styles("primary")}
                                >
                                    <Plus size={17} aria-hidden="true" /> Add
                                    item
                                </Link>
                            )}
                        </>
                    }
                />
                {!is_loading &&
                    !error &&
                    highlight &&
                    !active_items.some(
                        (item) =>
                            part_matches(item) &&
                            (!read_only || item.total_quantity > 0),
                    ) && (
                        <p
                            role="status"
                            className="mb-3 text-sm text-slate-600"
                        >
                            The item linked from this notification is
                            unavailable.
                        </p>
                    )}
                {is_loading ? (
                    <ScreenLoading compact label="Loading inventory…" />
                ) : error ? (
                    <div
                        role="alert"
                        className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                        <p>{error}</p>

                        <button
                            type="button"
                            onClick={reload}
                            className="mt-2 font-medium underline underline-offset-4"
                        >
                            Try again
                        </button>
                    </div>
                ) : (
                    <InventoryTable
                        rows={visible_rows}
                        is_filtered={is_filtered}
                        show_category={filters.categories.length > 0}
                        read_only={read_only}
                        highlight_row={highlight_row}
                    />
                )}
                {!is_loading && !error && (
                    <Pagination {...footer} item_label="item" />
                )}
            </Card>
            <Outlet context={{ ...inventory, items: all_items }} />
        </section>
    );
}
