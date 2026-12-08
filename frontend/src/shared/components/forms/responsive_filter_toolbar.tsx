import { SlidersHorizontal } from "lucide-react";
import { Children, useState, type ReactNode } from "react";

type Props = {
    expand_aircraft_on_focus?: boolean;
    aircraft_active?: boolean;
    expand_search_on_focus?: boolean;
    children: ReactNode;
    className?: string;
    active_count: number;
    search_active?: boolean;
    on_clear?: () => void;
};

/** Keeps the original desktop slots and reveals secondary filters on narrow cards. */
export default function ResponsiveFilterToolbar({
    expand_aircraft_on_focus = false,
    aircraft_active = false,
    expand_search_on_focus = false,
    children,
    className = "",
    active_count,
    search_active = false,
    on_clear,
}: Props) {
    const [search_engaged, set_search_engaged] = useState(false);
    const [expanded, set_expanded] = useState(false);
    const [search, ...remaining] = Children.toArray(children);
    const active = active_count > 0 || search_active;
    return (
        <div className="cistrs-mobile-filter-shell">
            <div
                data-search-expanded={
                    expand_search_on_focus &&
                    (search_engaged ||
                        search_active ||
                        (expand_aircraft_on_focus && aircraft_active))
                        ? "true"
                        : undefined
                }
                onFocusCapture={
                    expand_search_on_focus
                        ? (event) => {
                              const target = event.target;
                              if (!(target instanceof Element)) return;
                              if (target.closest(".filter-toolbar-search")) {
                                  set_search_engaged(true);
                              } else if (
                                  expand_aircraft_on_focus &&
                                  target.closest(
                                      "[data-logbook-aircraft-filter]",
                                  )
                              ) {
                                  // Pointer activation of a custom trigger completes before moving it.
                                  if (
                                      !target.matches("button") ||
                                      target.matches(":focus-visible")
                                  )
                                      set_search_engaged(true);
                              }
                          }
                        : undefined
                }
                onClickCapture={
                    expand_aircraft_on_focus
                        ? (event) => {
                              if (
                                  event.target instanceof Element &&
                                  event.target.closest(
                                      "[data-logbook-aircraft-filter]",
                                  )
                              )
                                  set_search_engaged(true);
                          }
                        : undefined
                }
                onBlurCapture={
                    expand_search_on_focus
                        ? (event) => {
                              if (
                                  !(event.relatedTarget instanceof Node) ||
                                  !event.currentTarget.contains(
                                      event.relatedTarget,
                                  )
                              ) {
                                  set_search_engaged(false);
                              }
                          }
                        : undefined
                }
                className={`${className} cistrs-responsive-toolbar`}
                data-compact-filters={expanded ? "expanded" : "collapsed"}
            >
                {search}
                <button
                    type="button"
                    className="cistrs-mobile-filter-toggle"
                    aria-label={
                        active_count
                            ? `Filters (${active_count} applied)`
                            : "Filters"
                    }
                    aria-expanded={expanded}
                    data-active={active_count > 0}
                    onClick={() => set_expanded((value) => !value)}
                >
                    <SlidersHorizontal size={19} aria-hidden="true" />
                    {active_count > 0 && (
                        <span
                            className="cistrs-mobile-filter-count"
                            aria-hidden="true"
                        >
                            {active_count}
                        </span>
                    )}
                </button>
                {active && on_clear && (
                    <div className="cistrs-mobile-filter-summary">
                        <span>
                            {active_count > 0
                                ? `${active_count} ${active_count === 1 ? "filter" : "filters"} applied`
                                : "Search applied"}
                        </span>
                        <button type="button" onClick={on_clear}>
                            Clear filters
                        </button>
                    </div>
                )}
                {remaining}
            </div>
        </div>
    );
}
