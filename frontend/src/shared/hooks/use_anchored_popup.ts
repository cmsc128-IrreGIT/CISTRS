import { useLayoutEffect } from "react";
import type { RefObject } from "react";

type PopupKind = "select" | "date" | "month" | "time";

// Imperative browser layout belongs outside React's hook/ref argument scope.
// The helper receives DOM nodes, not React refs, and owns their popup lifecycle.
function mountAnchoredPopup(
    anchor: HTMLButtonElement,
    popup: HTMLDivElement,
    kind: PopupKind,
) {
    const viewport = window.visualViewport;
    const gap = 4;
    const edge = 8;
    let elevated = false;
    const initial_styles = {
        position: "fixed",
        inset: "auto",
        margin: "0",
        transform: "none",
        "box-sizing": "border-box",
        "overflow-y": "auto",
        "overscroll-behavior": "contain",
        "z-index": "100",
        visibility: "hidden",
    };
    for (const [property, value] of Object.entries(initial_styles)) {
        popup.style.setProperty(property, value);
    }
    // Manual popovers preserve our existing click-away and keyboard handlers.
    // Fixed positioning is also the fallback for browsers without Popover API.
    if (typeof popup.showPopover === "function") {
        try {
            popup.setAttribute("popover", "manual");
            popup.showPopover();
            elevated = true;
        } catch {
            popup.removeAttribute("popover");
        }
    }
    function position() {
        if (!anchor.isConnected || !popup.isConnected) return;
        const rect = anchor.getBoundingClientRect();
        const left = (viewport?.offsetLeft ?? 0) + edge;
        const top = (viewport?.offsetTop ?? 0) + edge;
        const right =
            (viewport?.offsetLeft ?? 0) +
            (viewport?.width ?? document.documentElement.clientWidth) -
            edge;
        const bottom =
            (viewport?.offsetTop ?? 0) +
            (viewport?.height ?? document.documentElement.clientHeight) -
            edge;
        const rem =
            Number.parseFloat(
                getComputedStyle(document.documentElement).fontSize,
            ) || 16;
        const width = Math.max(
            1,
            Math.min(
                kind === "select"
                    ? rect.width
                    : (kind === "date" ? 18 : 17) * rem,
                right - left,
            ),
        );
        const preferred_left =
            kind === "time"
                ? rect.right - width
                : kind === "month"
                  ? rect.left + (rect.width - width) / 2
                  : rect.left;
        popup.style.setProperty("width", `${width}px`);
        popup.style.setProperty("max-width", `${width}px`);
        popup.style.setProperty(
            "left",
            `${Math.max(left, Math.min(preferred_left, right - width))}px`,
        );
        const list = popup.querySelector<HTMLDivElement>(
            "[data-styled-select-scroll]",
        );
        const content_height = list
            ? list.scrollHeight +
              Math.max(0, popup.offsetHeight - list.clientHeight)
            : popup.scrollHeight + popup.offsetHeight - popup.clientHeight;
        const desired = Math.min(
            content_height,
            kind === "select" ? 14 * rem : bottom - top,
        );
        const below = Math.max(0, bottom - rect.bottom - gap);
        const above = Math.max(0, rect.top - gap - top);
        const opens_up = below < desired && above > below;
        const available = opens_up ? above : below;
        // On very short viewports, use the viewport itself as the limit.
        // Keep the menu accessible even if neither side has usable space.
        const limit =
            available < Math.min(desired, 64) ? bottom - top : available;
        popup.style.setProperty(
            "max-height",
            `${Math.max(1, Math.floor(Math.min(limit, kind === "select" ? 14 * rem : bottom - top)))}px`,
        );
        const height = popup.getBoundingClientRect().height;
        const y = opens_up ? rect.top - gap - height : rect.bottom + gap;
        popup.style.setProperty(
            "top",
            `${Math.max(top, Math.min(y, bottom - height))}px`,
        );
        popup.style.setProperty("visibility", "visible");
    }
    position();
    const observer =
        typeof ResizeObserver === "undefined"
            ? undefined
            : new ResizeObserver(position);
    observer?.observe(anchor);
    observer?.observe(popup);
    function on_scroll(event: Event) {
        if (!(event.target instanceof Node && popup.contains(event.target)))
            position();
    }
    window.addEventListener("resize", position);
    window.addEventListener("scroll", on_scroll, true);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    return () => {
        observer?.disconnect();
        window.removeEventListener("resize", position);
        window.removeEventListener("scroll", on_scroll, true);
        viewport?.removeEventListener("resize", position);
        viewport?.removeEventListener("scroll", position);
        if (elevated && popup.isConnected) {
            try {
                popup.hidePopover();
            } catch {
                /* Already closed. */
            }
        }
        popup.removeAttribute("popover");
    };
}

export default function useAnchoredPopup(
    open: boolean,
    anchor_ref: RefObject<HTMLButtonElement | null>,
    popup_ref: RefObject<HTMLDivElement | null>,
    kind: PopupKind,
) {
    useLayoutEffect(() => {
        const anchor = anchor_ref.current;
        const popup = popup_ref.current;
        if (!open || !anchor || !popup) return;
        return mountAnchoredPopup(anchor, popup, kind);
    }, [open, anchor_ref, popup_ref, kind]);
}
