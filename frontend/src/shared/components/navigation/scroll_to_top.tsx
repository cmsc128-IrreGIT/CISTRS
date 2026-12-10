import { ChevronUp } from "lucide-react";
import { useSyncExternalStore } from "react";

// CISTRS: workspace back to top. The workspace uses document scrolling.
function subscribe(on_change: () => void) {
    window.addEventListener("scroll", on_change, { passive: true });
    return () => window.removeEventListener("scroll", on_change);
}
function is_scrolled() {
    return window.scrollY > 400;
}
function server_snapshot() {
    return false;
}

export default function ScrollToTop({
    sidebar_position,
}: {
    sidebar_position: "left" | "right";
}) {
    const visible = useSyncExternalStore(
        subscribe,
        is_scrolled,
        server_snapshot,
    );
    if (!visible) return null;
    return (
        <button
            type="button"
            aria-label="Back to top"
            title="Back to top"
            className="cistrs-scroll-top"
            data-sidebar-position={sidebar_position}
            onClick={() => {
                document
                    .getElementById("main_content")
                    ?.focus({ preventScroll: true });
                const reduced_motion = window.matchMedia?.(
                    "(prefers-reduced-motion: reduce)",
                ).matches;
                window.scrollTo({
                    top: 0,
                    behavior: reduced_motion ? "instant" : "smooth",
                });
            }}
        >
            <ChevronUp size={20} aria-hidden="true" />
        </button>
    );
}
