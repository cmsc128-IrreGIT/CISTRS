import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ScrollToTop from "../../src/shared/components/navigation/scroll_to_top";

// CISTRS: workspace back to top.
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});
it("shows the arrow only after meaningful scroll and hides it on return", () => {
    vi.stubGlobal("scrollY", 0);
    render(<ScrollToTop sidebar_position="left" />);
    expect(
        screen.queryByRole("button", { name: "Back to top" }),
    ).not.toBeInTheDocument();
    vi.stubGlobal("scrollY", 500);
    fireEvent.scroll(window);
    expect(
        screen.getByRole("button", { name: "Back to top" }),
    ).toBeInTheDocument();
    vi.stubGlobal("scrollY", 0);
    fireEvent.scroll(window);
    expect(
        screen.queryByRole("button", { name: "Back to top" }),
    ).not.toBeInTheDocument();
});
it.each([false, true])(
    "returns to the top and respects reduced motion (%s)",
    (reduced) => {
        vi.stubGlobal("scrollY", 500);
        vi.stubGlobal(
            "matchMedia",
            vi.fn(() => ({ matches: reduced })),
        );
        const scroll = vi
            .spyOn(window, "scrollTo")
            .mockImplementation(() => {});
        render(
            <>
                <main id="main_content" tabIndex={-1} />
                <ScrollToTop sidebar_position="right" />
            </>,
        );
        const button = screen.getByRole("button", { name: "Back to top" });
        expect(button).toHaveAttribute("data-sidebar-position", "right");
        fireEvent.click(button);
        expect(scroll).toHaveBeenCalledWith({
            top: 0,
            behavior: reduced ? "instant" : "smooth",
        });
        expect(screen.getByRole("main")).toHaveFocus();
    },
);
