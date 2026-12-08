import { Search, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, useId } from "react";

type SearchInputProps = {
    rotating_placeholders?: readonly string[];
    value: string;
    on_change: (value: string) => void;
    label?: string;
    placeholder?: string;
    className?: string;
};

// CISTRS: opt-in rotating search hints.
const hint_interval_ms = 4000;
const motion_query = "(prefers-reduced-motion: reduce)";

function reduced_motion_snapshot() {
    return (
        typeof window === "undefined" ||
        (typeof window.matchMedia === "function" &&
            window.matchMedia(motion_query).matches)
    );
}

function subscribe_motion(callback: () => void) {
    if (
        typeof window === "undefined" ||
        typeof window.matchMedia !== "function"
    )
        return () => {};
    const media = window.matchMedia(motion_query);
    media.addEventListener?.("change", callback);
    return () => media.removeEventListener?.("change", callback);
}

function useSearchHint(
    base: string,
    hints: readonly string[] | undefined,
    value: string,
) {
    const [focused, set_focused] = useState(false);
    const [index, set_index] = useState(0);
    const reduced_motion = useSyncExternalStore(
        subscribe_motion,
        reduced_motion_snapshot,
        () => true,
    );
    const count = hints?.length ?? 0;
    const enabled = count > 0 && !focused && !value && !reduced_motion;

    // One pass, then return to the original placeholder. No continuous motion.
    useEffect(() => {
        if (!enabled || index > count) return;
        const timer = window.setTimeout(
            () => set_index((current) => current + 1),
            hint_interval_ms,
        );
        return () => window.clearTimeout(timer);
    }, [enabled, index, count]);

    const current =
        enabled && index > 0 && index <= count ? hints?.[index - 1] : undefined;
    return {
        placeholder: current ?? base,
        animation: current ? (index % 2 ? "a" : "b") : undefined,
        set_focused,
    };
}

export default function SearchInput({
    rotating_placeholders,
    value,
    on_change,
    label = "Search records",
    placeholder = "Search...",
    className = "",
}: SearchInputProps) {
    const hint = useSearchHint(placeholder, rotating_placeholders, value);

    const input_id = useId();

    return (
        <div className={`relative ${className}`}>
            <label htmlFor={input_id} className="sr-only">
                {label}
            </label>

            <Search
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
                data-search-hint={hint.animation}
                onFocus={() => hint.set_focused(true)}
                onBlur={() => hint.set_focused(false)}
                id={input_id}
                type="search"
                value={value}
                onChange={(event) => on_change(event.currentTarget.value)}
                placeholder={hint.placeholder}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-[#1d4ed8] [&::-webkit-search-cancel-button]:appearance-none"
            />

            {value && (
                <button
                    type="button"
                    onClick={() => {
                        on_change("");
                        document.getElementById(input_id)?.focus();
                    }}
                    aria-label={`Clear ${label.toLowerCase()}`}
                    className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
                >
                    <X size={16} aria-hidden="true" />
                </button>
            )}
        </div>
    );
}
