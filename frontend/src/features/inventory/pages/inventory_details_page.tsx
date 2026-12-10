import useReadableRecordPath from "../../../shared/hooks/use_readable_record_path";
import {
    inventory_readable_reference,
    find_readable_record,
    readable_record_segment,
} from "../../../shared/utils/record_route_reference";
import WorkspaceTabs from "../../../shared/components/navigation/workspace_tabs";
import { Archive, Pencil } from "lucide-react";
import { useContext, useState } from "react";
import {
    Link,
    Outlet,
    useLocation,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router";
import EmptyState from "../../../shared/components/feedback/empty_state";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import { get_inventory_access } from "../../../shared/components/navigation/workspace";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import { button_styles } from "../../../shared/styles/button_styles";
import { AuthContext } from "../../auth/hooks/auth_context";
import InventoryItemInformation from "../components/inventory_item_information";
import InventoryItemStockHistory from "../components/inventory_item_stock_history";
import InventoryItemUsage from "../components/inventory_item_usage";
import InventoryLifecycleDialog from "../components/inventory_lifecycle_dialog";
import InventoryStockWorkflowDialog from "../components/inventory_stock_workflow_dialog";
import type { STOCK_WORKFLOW_TITLES } from "../constants/inventory_workflow_constants";
import InventoryNotFound from "../components/inventory_not_found";
import { InventoryBreadcrumbs } from "../components/inventory_workspace";
import {
    INVENTORY_PRIMARY_ACTION,
    STOCK_STATUS_LABELS,
    STOCK_STATUS_STYLES,
    inventory_tab_style,
} from "../constants/inventory_constants";
import {
    INVENTORY_DETAIL_TAB_PARAM,
    INVENTORY_DETAIL_TABS,
} from "../constants/inventory_detail_constants";
import useInventory from "../hooks/use_inventory";
import { get_stock_status } from "../utils/stock_status";
import { decommission_inventory_item } from "../services/inventory_services";
import { InventoryChanges } from "./inventory_changes_page";

export default function InventoryDetailsPage() {
    const inventory = useInventory();

    return (
        <>
            <InventoryDetails inventory={inventory} />
            <Outlet context={inventory} />
        </>
    );
}

function InventoryDetails({
    inventory,
}: {
    inventory: ReturnType<typeof useInventory>;
}) {
    const { item_id: route_item_id } = useParams();
    const navigate = useNavigate();
    const [search_params] = useSearchParams();
    const { search } = useLocation();
    const read_only =
        get_inventory_access(useContext(AuthContext)?.user ?? null) === "read";
    const [decommission_id, set_decommission_id] = useState<string | null>(
        null,
    );
    const [workflow, set_workflow] = useState<{
        part_id: string;
        mode: keyof typeof STOCK_WORKFLOW_TITLES;
    }>();
    const { items, is_loading, error, reload, refresh } = inventory;

    const item = find_readable_record(
        items,
        route_item_id,
        (record) => record.part_UUID,
        inventory_readable_reference,
    );
    useReadableRecordPath(
        "inventory",
        route_item_id,
        item
            ? readable_record_segment(
                  items,
                  item,
                  (record) => record.part_UUID,
                  inventory_readable_reference,
              )
            : undefined,
        !is_loading && !error,
    );
    if (is_loading) {
        return (
            <Card>
                <ScreenLoading compact label="Loading inventory item…" />
            </Card>
        );
    }
    if (error) {
        return (
            <Card>
                <div role="alert" className="text-sm text-red-700">
                    <p>{error}</p>
                    <Button variant="ghost" onClick={() => void reload()}>
                        Try again
                    </Button>
                </div>
            </Card>
        );
    }
    if (!item) {
        return (
            <Card>
                <InventoryNotFound />
            </Card>
        );
    }

    const tabs = INVENTORY_DETAIL_TABS.filter(
        (tab) => !read_only || tab.read_only,
    );
    const selected_tab = search_params.get(INVENTORY_DETAIL_TAB_PARAM);
    const default_tab = INVENTORY_DETAIL_TABS[0];
    const active_tab =
        tabs.find((tab) => tab.id === selected_tab) ?? default_tab;
    const stock_status = get_stock_status(item);
    const decommissioned = item.decommissioned_at != null;

    return (
        <section aria-labelledby="page_title" className="min-w-0 space-y-4">
            <InventoryBreadcrumbs
                current={item.part_name}
                read_only={read_only}
            />
            <Card>
                <h1
                    id="page_title"
                    className="mb-3 min-w-0 wrap-anywhere text-2xl font-semibold tracking-tight text-[#0b2238]"
                >
                    {item.part_name}
                </h1>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-slate-100 px-3 py-3 sm:px-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
                        <h2 className="text-sm font-medium text-slate-600">
                            Current stock
                        </h2>
                        <div className="flex min-w-0 flex-wrap items-center gap-2 border-l border-slate-300 pl-3">
                            <p className="wrap-anywhere text-lg font-semibold tabular-nums text-[#0b2238]">
                                {item.total_quantity} {item.unit_of_measure}
                            </p>
                            <span
                                className={`rounded-md px-2 py-1 text-xs font-medium ${decommissioned ? "border border-slate-200 bg-white text-slate-700" : STOCK_STATUS_STYLES[stock_status]}`}
                            >
                                {decommissioned
                                    ? "Decommissioned"
                                    : STOCK_STATUS_LABELS[stock_status]}
                            </span>
                        </div>
                    </div>
                    {!read_only && !decommissioned && (
                        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                            <Button
                                className="flex-1 sm:flex-none"
                                onClick={() =>
                                    set_workflow({
                                        part_id: item.part_UUID,
                                        mode: "receive",
                                    })
                                }
                            >
                                Receive stock
                            </Button>
                            <Button
                                className={`flex-1 sm:flex-none ${INVENTORY_PRIMARY_ACTION}`}
                                disabled={item.total_quantity <= 0}
                                onClick={() =>
                                    set_workflow({
                                        part_id: item.part_UUID,
                                        mode: "issue",
                                    })
                                }
                            >
                                Issue stock
                            </Button>
                        </div>
                    )}
                </div>
            </Card>

            <Card>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <WorkspaceTabs
                        label="Item detail sections"
                        className="mb-0 flex-1 basis-[32rem]"
                    >
                        {tabs.map(({ id, label, icon: Icon }) => {
                            const params = new URLSearchParams(search_params);
                            if (id === default_tab.id)
                                params.delete(INVENTORY_DETAIL_TAB_PARAM);
                            else params.set(INVENTORY_DETAIL_TAB_PARAM, id);
                            const query = params.toString();
                            const active = active_tab.id === id;
                            return (
                                <Link
                                    key={id}
                                    to={{ search: query ? `?${query}` : "" }}
                                    aria-current={active ? "page" : undefined}
                                    className={inventory_tab_style(active)}
                                >
                                    <Icon size={16} aria-hidden="true" />{" "}
                                    {label}
                                </Link>
                            );
                        })}
                    </WorkspaceTabs>
                    {!read_only && (
                        <div className="flex flex-wrap gap-2">
                            {!decommissioned && (
                                <Button
                                    variant="secondary"
                                    onClick={() =>
                                        set_decommission_id(item.part_UUID)
                                    }
                                >
                                    <Archive size={17} aria-hidden="true" />{" "}
                                    Decommission
                                </Button>
                            )}
                            <Link
                                to={{ pathname: "edit", search }}
                                state={{ from_inventory: true }}
                                className={button_styles("secondary")}
                            >
                                <Pencil size={17} aria-hidden="true" /> Edit
                                details
                            </Link>
                        </div>
                    )}
                </div>
                <section aria-label={active_tab.label}>
                    {active_tab.id === "information" && (
                        <InventoryItemInformation
                            item={item}
                            can_manage={!read_only}
                            on_photo_saved={() => void refresh()}
                        />
                    )}
                    {active_tab.id === "stock-history" && (
                        <>
                            {!read_only &&
                                (!decommissioned ||
                                    item.total_quantity > 0) && (
                                    <div className="mb-3 flex justify-end">
                                        <Button
                                            variant="secondary"
                                            onClick={() =>
                                                set_workflow({
                                                    part_id: item.part_UUID,
                                                    mode: "correction",
                                                })
                                            }
                                        >
                                            Correct stock
                                        </Button>
                                    </div>
                                )}
                            <InventoryItemStockHistory
                                key={item.part_UUID}
                                part_id={item.part_UUID}
                            />
                        </>
                    )}
                    {active_tab.id === "record-changes" &&
                        (!read_only ? (
                            <InventoryChanges
                                key={item.part_UUID}
                                part_id={item.part_UUID}
                            />
                        ) : (
                            <EmptyState
                                title="Record changes are unavailable"
                                description="Past edits to this item aren’t available in this workspace yet."
                            />
                        ))}
                    {active_tab.id === "history-and-usage" && (
                        <InventoryItemUsage
                            key={item.part_UUID}
                            item={item}
                            read_only={read_only}
                            on_saved={() => void refresh()}
                        />
                    )}
                </section>
            </Card>

            {active_tab.id === "information" && (
                <p className="px-1 text-sm text-slate-600">
                    Stock availability reflects quantity only. Approval for
                    aircraft use is separate.
                </p>
            )}

            {workflow?.part_id === item.part_UUID &&
                !read_only &&
                !decommissioned && (
                    <InventoryStockWorkflowDialog
                        key={workflow.mode}
                        mode={workflow.mode}
                        item={item}
                        on_saved={() => void refresh()}
                        on_close={() => set_workflow(undefined)}
                    />
                )}

            {decommission_id === item.part_UUID &&
                !read_only &&
                !decommissioned && (
                    <InventoryLifecycleDialog
                        item={item}
                        on_close={() => set_decommission_id(null)}
                        on_saved={async (reason) => {
                            await decommission_inventory_item(
                                item.part_UUID,
                                reason,
                            );
                            await refresh();
                            navigate("/inventory/decommissioned");
                        }}
                    />
                )}
        </section>
    );
}
