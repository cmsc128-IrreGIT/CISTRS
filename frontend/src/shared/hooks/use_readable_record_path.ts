// CISTRS: readable record routes v1
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

// Replace only the detail segment after the record is known. Preserve filters,
// edit/status suffixes, hashes, and navigation state (including Back behavior).
export default function useReadableRecordPath(
    module: "aircraft" | "inventory" | "logbook" | "maintenance",
    route: string | undefined,
    reference: string | undefined,
    ready: boolean,
) {
    const location = useLocation();
    const navigate = useNavigate();
    const { pathname, search, hash, state } = location;
    useEffect(() => {
        if (!ready || !route || !reference || route === reference) return;
        const segments = pathname.split("/");
        if (segments[1] !== module || !segments[2]) return;
        if (segments[2] !== route && segments[2] !== encodeURIComponent(route))
            return;
        segments[2] = encodeURIComponent(reference);
        void navigate(
            { pathname: segments.join("/"), search, hash },
            { replace: true, state },
        );
    }, [
        module,
        route,
        reference,
        ready,
        pathname,
        search,
        hash,
        state,
        navigate,
    ]);
}
