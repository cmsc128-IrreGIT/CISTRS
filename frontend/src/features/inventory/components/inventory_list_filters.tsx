import ResponsiveFilterToolbar from "../../../shared/components/forms/responsive_filter_toolbar";
import FormSelect from "../../../shared/components/ui/form_select";
import type { ReactNode } from "react";
import FormField from "../../../shared/components/forms/form_field";
import SearchInput from "../../../shared/components/forms/search_input";
import type { InventoryItem } from "../types/inventory_types";
import type useInventoryFilters from "../hooks/use_inventory_filters";

import {
    AVAILABLE_STOCK_FILTER_LABELS,
    STOCK_FILTER_LABELS,
    INVENTORY_FILTER_SELECT,
} from "../constants/inventory_constants";

export default function InventoryListFilters({
    items,
    filters,
    action,
    show_category = true,
    read_only = false,
}: {
    items: InventoryItem[];
    filters: ReturnType<typeof useInventoryFilters>;
    action?: ReactNode;
    show_category?: boolean;
    read_only?: boolean;
}) {
    const search_label = read_only
        ? "Search stock availability"
        : "Search inventory";
    const stock_options = read_only
        ? AVAILABLE_STOCK_FILTER_LABELS
        : STOCK_FILTER_LABELS;
    const locations = [
        ...new Map(
            items.flatMap((item) =>
                (item.locations ?? []).map(
                    (entry) =>
                        [entry.location_UUID, entry.location_name] as const,
                ),
            ),
        ),
    ].sort((first, second) => first[1].localeCompare(second[1]));

    return (
        <ResponsiveFilterToolbar
            active_count={
                [
                    filters.category,
                    filters.location,
                    filters.stock_filter,
                ].filter(Boolean).length
            }
            search_active={Boolean(filters.search.trim())}
            on_clear={action ? undefined : filters.clear_filters}
            className="filter-toolbar inline-record-toolbar mb-5 rounded-md bg-[#f5f8fa] p-4"
        >
            <div className="filter-toolbar-search">
                <p className="mb-1 text-sm font-medium text-[#0b2238]">
                    {search_label}
                </p>
                <SearchInput
                    value={filters.search}
                    on_change={filters.set_search}
                    label={search_label}
                    placeholder="Item or part number"
                />
            </div>
            {show_category && filters.categories.length > 0 && (
                <div className="filter-toolbar-field">
                    <FormField id="inventory_category" label="Category">
                        {(props) => (
                            <FormSelect
                                {...props}
                                className={INVENTORY_FILTER_SELECT}
                                value={filters.category}
                                onChange={(event) =>
                                    filters.set_category(
                                        event.currentTarget.value,
                                    )
                                }
                            >
                                <option value="">All categories</option>
                                {filters.categories.map((category) => (
                                    <option key={category}>{category}</option>
                                ))}
                            </FormSelect>
                        )}
                    </FormField>
                </div>
            )}
            <div className="filter-toolbar-field">
                <FormField id="inventory_location" label="Location">
                    {(props) => (
                        <FormSelect
                            {...props}
                            className={INVENTORY_FILTER_SELECT}
                            value={filters.location}
                            onChange={(event) =>
                                filters.set_location(event.currentTarget.value)
                            }
                        >
                            <option value="">All locations</option>
                            {locations.map(([id, label]) => (
                                <option key={id} value={id}>
                                    {label}
                                </option>
                            ))}
                        </FormSelect>
                    )}
                </FormField>
            </div>
            <div className="filter-toolbar-field">
                <FormField id="stock_filter" label="Stock status">
                    {(props) => (
                        <FormSelect
                            {...props}
                            className={INVENTORY_FILTER_SELECT}
                            value={filters.stock_filter}
                            onChange={(event) =>
                                filters.set_stock_filter(
                                    event.currentTarget.value,
                                )
                            }
                        >
                            <option value="">All statuses</option>
                            {Object.entries(stock_options).map(
                                ([value, label]) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ),
                            )}
                        </FormSelect>
                    )}
                </FormField>
            </div>
            {action && <div className="filter-toolbar-actions">{action}</div>}
        </ResponsiveFilterToolbar>
    );
}
