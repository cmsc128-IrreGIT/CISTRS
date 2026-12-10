import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SearchInput from "../../src/shared/components/forms/search_input";

function motion(reduced: boolean) {
    vi.stubGlobal(
        "matchMedia",
        vi.fn().mockReturnValue({
            matches: reduced,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }),
    );
}
function tick(ms = 4000) {
    act(() => {
        vi.advanceTimersByTime(ms);
    });
}
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});
const hints = ["By route", "By aircraft", "By pilot", "By delay"];
it("rotates once, keeps the accessible label, then settles on the base hint", () => {
    vi.useFakeTimers();
    motion(false);
    render(
        <SearchInput
            value=""
            on_change={vi.fn()}
            label="Search entries"
            placeholder="Search flights"
            rotating_placeholders={hints}
        />,
    );
    const input = screen.getByRole("searchbox", { name: "Search entries" });
    expect(input).toHaveAttribute("placeholder", "Search flights");
    for (const hint of hints) {
        tick();
        expect(input).toHaveAttribute("placeholder", hint);
    }
    tick();
    expect(input).toHaveAttribute("placeholder", "Search flights");
    tick(20000);
    expect(input).toHaveAttribute("placeholder", "Search flights");
    expect(input).not.toHaveAttribute("data-search-hint");
});
it("pauses on focus and while the field contains text", () => {
    vi.useFakeTimers();
    motion(false);
    const on_change = vi.fn();
    const { rerender } = render(
        <SearchInput
            value=""
            on_change={on_change}
            placeholder="Search flights"
            rotating_placeholders={hints}
        />,
    );
    const input = screen.getByRole("searchbox");
    tick();
    expect(input).toHaveAttribute("placeholder", "By route");
    fireEvent.focus(input);
    tick(20000);
    expect(input).toHaveAttribute("placeholder", "Search flights");
    expect(input).not.toHaveAttribute("data-search-hint");
    fireEvent.change(input, { target: { value: "CEB" } });
    expect(on_change).toHaveBeenCalledWith("CEB");
    rerender(
        <SearchInput
            value="CEB"
            on_change={on_change}
            placeholder="Search flights"
            rotating_placeholders={hints}
        />,
    );
    fireEvent.blur(input);
    tick(20000);
    expect(input).toHaveValue("CEB");
    expect(input).not.toHaveAttribute("data-search-hint");
});
it("does not animate reduced-motion or ordinary search fields", () => {
    vi.useFakeTimers();
    motion(true);
    render(
        <>
            <SearchInput
                value=""
                on_change={vi.fn()}
                label="Flights"
                placeholder="Search flights"
                rotating_placeholders={hints}
            />
            <SearchInput
                value=""
                on_change={vi.fn()}
                label="Items"
                placeholder="Search inventory"
            />
        </>,
    );
    tick(20000);
    expect(screen.getByRole("searchbox", { name: "Flights" })).toHaveAttribute(
        "placeholder",
        "Search flights",
    );
    expect(screen.getByRole("searchbox", { name: "Items" })).toHaveAttribute(
        "placeholder",
        "Search inventory",
    );
});
