import { get_inventory_lookups } from "../services/inventory_services";
import useInventoryQuery from "./use_inventory_query";

const fetch_lookups = async () => [await get_inventory_lookups()];

export default function useInventoryLookups(enabled = true) {
    const { rows } = useInventoryQuery(fetch_lookups, enabled);
    return rows[0];
}
