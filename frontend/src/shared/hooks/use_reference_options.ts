import { useEffect, useState } from "react";
import { inventoryUnitKey } from "../utils/inventory_unit_names";
import { uniqueReferenceNames } from "../utils/reference_option_names";
import { api } from "../api/client";

type Catalog =
    | "inventory_categories"
    | "inventory_units"
    | "departments"
    | "maintenance_work_types"
    | "aircraft_document_types"
    | "ad_categories";

// Operational lookup lists contain enabled values only. Forms may retain their own existing value.
export default function useReferenceOptions(
    catalog: Catalog,
    enabled = true,
): string[] {
    const [state, set_state] = useState<{
        catalog: Catalog;
        names: string[];
    }>();
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        void Promise.resolve()
            .then(() =>
                api<unknown>(`/lookups/reference-options/${catalog}`, {
                    signal: controller.signal,
                }),
            )
            .then((rows) => {
                if (controller.signal.aborted || !Array.isArray(rows)) return;
                const names = rows.flatMap((row: unknown) => {
                    if (!row || typeof row !== "object" || !("name" in row))
                        return [];
                    return typeof row.name === "string" && row.name.trim()
                        ? [row.name]
                        : [];
                });
                set_state({
                    catalog,
                    names: uniqueReferenceNames(
                        names,
                        catalog === "inventory_units"
                            ? inventoryUnitKey
                            : undefined,
                    ),
                });
            })
            .catch(() => {
                /* Fail closed: never restore disabled options from hardcoded defaults. */
            });
        return () => controller.abort();
    }, [catalog, enabled]);
    return enabled && state?.catalog === catalog ? state.names : [];
}
