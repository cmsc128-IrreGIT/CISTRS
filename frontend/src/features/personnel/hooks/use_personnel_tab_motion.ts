import { useLayoutEffect, useRef } from "react";

type TabMotion = { from: string; to: string; started: number };
// Only navigation geometry is carried across the two route mounts. No records,
// account data, or filter state are cached here.
let pending_motion: TabMotion | undefined;

const arrival_timeout = 8000;
const ready_selector =
    '[role="region"][aria-label="Personnel directory"], [role="region"][aria-label="Personnel availability"], .personal-calendar-layout';

export default function usePersonnelTabMotion(
    active: "directory" | "availability",
) {
    const indicator_ref = useRef<HTMLSpanElement>(null);
    const arrival_ref = useRef<TabMotion | undefined>(undefined);

    useLayoutEffect(() => {
        const indicator = indicator_ref.current;
        const nav = indicator?.closest<HTMLElement>(
            'nav[aria-label="Personnel sections"]',
        );
        const page = nav?.closest<HTMLElement>(".personnel-mobile-page");
        if (
            !indicator ||
            !nav ||
            !page ||
            typeof indicator.animate !== "function" ||
            typeof window.matchMedia !== "function" ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
            return;

        const current = nav.querySelector<HTMLAnchorElement>(
            'a[aria-current="page"]',
        );
        if (!current) return;
        const links = Array.from(
            nav.querySelectorAll<HTMLAnchorElement>("a[href]"),
        );
        const remember = (event: MouseEvent) => {
            if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
            )
                return;
            const target =
                event.target instanceof Element
                    ? event.target.closest<HTMLAnchorElement>("a[href]")
                    : null;
            const selected = nav.querySelector<HTMLAnchorElement>(
                'a[aria-current="page"]',
            );
            if (
                !target ||
                !selected ||
                !links.includes(target) ||
                target === selected ||
                target.pathname === selected.pathname ||
                (target.target && target.target !== "_self")
            )
                return;
            pending_motion = {
                from: selected.pathname,
                to: target.pathname,
                started: performance.now(),
            };
        };
        nav.addEventListener("click", remember, true);

        // The links remount between Directory and Availability. Recover the
        // previous tab from the navigation intent, not from a hard-coded width.
        if (
            pending_motion?.to === current.pathname &&
            performance.now() - pending_motion.started < 5000
        ) {
            arrival_ref.current = pending_motion;
            pending_motion = undefined;
        }
        const arrival = arrival_ref.current;
        const previous =
            arrival?.to === current.pathname &&
            performance.now() - arrival.started < 5000
                ? links.find((link) => link.pathname === arrival.from)
                : undefined;
        if (!previous)
            return () => nav.removeEventListener("click", remember, true);

        const animations: Animation[] = [];
        // Keep skeleton geometry and status announcements. Only its visual
        // appearance is delayed, so quick requests do not flash a skeleton.
        page.dataset.personnelTabArriving = "true";

        let done = false;
        const finish_arrival = () => {
            if (done) return;
            done = true;
            delete page.dataset.personnelTabArriving;
            observer?.disconnect();
            if (timeout !== undefined) window.clearTimeout(timeout);
        };
        const reveal_ready = () => {
            if (done) return;
            const ready = page.querySelector<HTMLElement>(ready_selector);
            if (ready) {
                animations.push(
                    ready.animate([{ opacity: 0.84 }, { opacity: 1 }], {
                        duration: 140,
                        easing: "ease-out",
                    }),
                );
                finish_arrival();
            } else if (page.querySelector('[role="alert"]')) {
                finish_arrival();
            }
        };
        const observer = new MutationObserver(reveal_ready);
        observer.observe(page, { childList: true, subtree: true });
        const timeout = window.setTimeout(finish_arrival, arrival_timeout);
        reveal_ready();

        return () => {
            nav.removeEventListener("click", remember, true);
            finish_arrival();
            for (const animation of animations) animation.cancel();
        };
    }, [active]);

    return indicator_ref;
}
