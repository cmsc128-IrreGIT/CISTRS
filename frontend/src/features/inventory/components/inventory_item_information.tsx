import DetailsList from "../../../shared/components/ui/details_list";
import InventoryItemPhotoPanel from "./inventory_item_photo_panel";
import type { InventoryItem } from "../types/inventory_types";
import { format_inventory_expiry } from "../utils/inventory_dates";

export default function InventoryItemInformation({
    item,
    can_manage,
    on_photo_saved,
}: {
    item: InventoryItem;
    can_manage: boolean;
    on_photo_saved: () => void;
}) {
    return (
        <div className="inventory-information-container">
            <div className="inventory-information-grid grid gap-5">
                <div className="space-y-3">
                    <InventoryItemPhotoPanel
                        item={item}
                        can_manage={can_manage}
                        on_saved={on_photo_saved}
                    />
                    <p className="text-sm text-slate-500">Description</p>
                    <p className="break-words text-sm text-slate-800">
                        {item.description?.trim() || "No description recorded"}
                    </p>
                </div>
                <div className="min-w-0">
                    <DetailsList
                        entries={[
                            {
                                id: "part_number",
                                label: "Part number",
                                value: item.part_number,
                            },
                            {
                                id: "category",
                                label: "Category",
                                value: item.category?.trim() || "Not recorded",
                            },
                            {
                                id: "unit",
                                label: "Unit of measure",
                                value: item.unit_of_measure,
                            },
                            {
                                id: "minimum",
                                label: "Minimum stock level",
                                value: `${item.min_stock_level} ${item.unit_of_measure}`,
                            },
                            {
                                id: "supplier",
                                label: "Supplier",
                                value:
                                    item.suppliers.join(", ") || "Not recorded",
                            },
                            {
                                id: "manufacturer",
                                label: "Manufacturer",
                                value:
                                    item.manufacturers.join(", ") ||
                                    "Not recorded",
                            },
                            {
                                id: "locations",
                                label: "Inventory location",
                                value: item.locations.length ? (
                                    <ul role="list" className="space-y-1.5">
                                        {item.locations.map(
                                            ({
                                                status_UUID,
                                                location_name,
                                                storage_area,
                                            }) => (
                                                <li key={status_UUID}>
                                                    {location_name}
                                                    {storage_area && (
                                                        <span className="text-sm text-slate-600">
                                                            {" · "}
                                                            {storage_area}
                                                        </span>
                                                    )}
                                                </li>
                                            ),
                                        )}
                                    </ul>
                                ) : (
                                    "Not recorded"
                                ),
                            },
                            {
                                id: "expiry",
                                label: "Expiry",
                                value: format_inventory_expiry(item),
                            },
                            {
                                id: "serial_number",
                                label: "Serial number",
                                value: item.serial_number || "Not recorded",
                            },
                        ]}
                    />
                </div>
            </div>
        </div>
    );
}
