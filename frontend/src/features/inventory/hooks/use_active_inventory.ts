import useInventory from "./use_inventory";

export default function useActiveInventory(enabled = true) {
    const inventory = useInventory(enabled);

    return {
        ...inventory,
        all_items: inventory.items,
        items: inventory.items.filter(
            (item) => item.decommissioned_at == null,
        ),
    };
}
