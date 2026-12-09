// CISTRS: clean detail navigation v1
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import {
    detail_navigation_id,
    detail_navigation_segment,
    detail_navigation_state,
    find_detail_navigation_record,
} from "../utils/record_route_reference";
import type { DetailNavigationModule } from "../utils/record_route_reference";

type Reader<T> = (row: T) => string;

// This resolver is also used by the nested edit form, so every request still
// uses the exact selected UUID rather than the decorative route segment.
export function useDetailNavigationRecord<T>(
    module: DetailNavigationModule,
    route: string | undefined,
    rows: readonly T[],
    get_id: Reader<T>,
    get_reference: Reader<T>,
): T | undefined {
    const { state } = useLocation();
    return find_detail_navigation_record(
        rows,
        route,
        state,
        module,
        get_id,
        get_reference,
    );
}

export default function useRecordDetailNavigation<T>(
    module: DetailNavigationModule,
    route: string | undefined,
    rows: readonly T[],
    get_id: Reader<T>,
    get_reference: Reader<T>,
    get_label: Reader<T>,
    ready: boolean,
): T | undefined {
    const { pathname, search, hash, state } = useLocation();
    const navigate = useNavigate();
    const record = find_detail_navigation_record(
        rows,
        route,
        state,
        module,
        get_id,
        get_reference,
    );
    const id = record ? get_id(record) : undefined;
    const label = record ? get_label(record) : undefined;
    const reference =
        id && label ? detail_navigation_segment(id, label) : undefined;
    useEffect(() => {
        if (!ready || !route || !reference || !id) return;
        if (
            route === reference &&
            detail_navigation_id(state, module, route) === id.toLowerCase()
        )
            return;
        const segments = pathname.split("/");
        if (segments[1] !== module || !segments[2]) return;
        if (segments[2] !== route && segments[2] !== encodeURIComponent(route))
            return;
        segments[2] = encodeURIComponent(reference);
        void navigate(
            { pathname: segments.join("/"), search, hash },
            {
                replace: true,
                state: detail_navigation_state(state, module, reference, id),
            },
        );
    }, [
        ready,
        route,
        reference,
        id,
        pathname,
        search,
        hash,
        state,
        module,
        navigate,
    ]);
    return record;
}
