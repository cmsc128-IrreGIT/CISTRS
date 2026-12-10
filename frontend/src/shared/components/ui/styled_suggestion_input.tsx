import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import useAnchoredPopup from "../../hooks/use_anchored_popup";
import mountSelectScrollTrack from "./select_scroll_track";

type Props = {
    id: string;
    name?: string;
    options: readonly string[];
    value: string;
    on_change: (value: string) => void;
    placeholder?: string;
    maxLength?: number;
    disabled?: boolean;
    required?: boolean;
    className?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
};

// Editable combobox: suggestions assist entry, but never restrict its value.
export default function StyledSuggestionInput({
    id,
    name,
    options,
    value,
    on_change,
    placeholder,
    maxLength,
    disabled = false,
    required,
    className = "",
    ...accessibility
}: Props) {
    const root = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const track = useRef<HTMLDivElement>(null);
    const thumb = useRef<HTMLDivElement>(null);
    const [open, set_open] = useState(false);
    const [filter, set_filter] = useState(false);
    const [active, set_active] = useState(-1);
    const items = [...new Set(options)].filter(
        (option) =>
            option &&
            (maxLength === undefined || option.length <= maxLength) &&
            (!filter ||
                option.toLowerCase().includes(value.trim().toLowerCase())),
    );
    const expanded = open && !disabled && items.length > 0;
    const active_index = Math.min(active, items.length - 1);
    const list_id = id + "-suggestions";
    useAnchoredPopup(expanded, input, panel, "select");
    useEffect(() => {
        if (!expanded || !list.current || !track.current || !thumb.current)
            return;
        return mountSelectScrollTrack(
            list.current,
            track.current,
            thumb.current,
        );
    }, [expanded]);
    useEffect(() => {
        if (!open) return;
        function outside(event: PointerEvent) {
            if (root.current && !event.composedPath().includes(root.current))
                set_open(false);
        }
        function focus_outside(event: FocusEvent) {
            const element = root.current;
            const target = event.target;
            if (
                element &&
                target instanceof Node &&
                !element.contains(target) &&
                !target.contains(element)
            )
                set_open(false);
        }
        document.addEventListener("pointerdown", outside);
        document.addEventListener("focusin", focus_outside);
        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("focusin", focus_outside);
        };
    }, [open]);
    useEffect(() => {
        const container = list.current;
        const option = document.getElementById(list_id + "-" + active_index);
        if (!expanded || !container || !option) return;
        const a = container.getBoundingClientRect();
        const b = option.getBoundingClientRect();
        if (b.top < a.top) container.scrollTop -= a.top - b.top;
        else if (b.bottom > a.bottom)
            container.scrollTop += b.bottom - a.bottom;
    }, [expanded, active_index, list_id]);

    function show_all() {
        set_filter(false);
        set_active(-1);
        set_open(true);
    }
    function choose(option: string) {
        if (disabled) return;
        on_change(option);
        set_open(false);
        set_active(-1);
        input.current?.focus({ preventScroll: true });
    }
    return (
        <div ref={root} className="relative min-w-0 w-full">
            <input
                {...accessibility}
                ref={input}
                id={id}
                name={name}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded={expanded}
                aria-controls={expanded ? list_id : undefined}
                aria-activedescendant={
                    expanded && active_index >= 0
                        ? list_id + "-" + active_index
                        : undefined
                }
                autoComplete="off"
                value={value}
                placeholder={placeholder}
                maxLength={maxLength}
                disabled={disabled}
                required={required}
                className={className + " pr-10"}
                onClick={() => {
                    if (!open) show_all();
                }}
                onChange={(event) => {
                    on_change(event.currentTarget.value);
                    set_filter(true);
                    set_active(-1);
                    set_open(true);
                }}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === "Escape" && open) {
                        event.preventDefault();
                        event.stopPropagation();
                        set_open(false);
                        return;
                    }
                    if (event.key === "Tab") {
                        set_open(false);
                        return;
                    }
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        if (!options.length) return;
                        event.preventDefault();
                        if (!expanded) {
                            set_filter(false);
                            set_open(true);
                            set_active(
                                event.key === "ArrowDown"
                                    ? 0
                                    : Number.MAX_SAFE_INTEGER,
                            );
                        } else if (event.key === "ArrowDown") {
                            set_active((active_index + 1) % items.length);
                        } else {
                            set_active(
                                active_index <= 0
                                    ? items.length - 1
                                    : active_index - 1,
                            );
                        }
                    } else if (
                        event.key === "Enter" &&
                        expanded &&
                        active_index >= 0
                    ) {
                        event.preventDefault();
                        choose(items[active_index]);
                    }
                }}
            />
            <button
                type="button"
                tabIndex={-1}
                disabled={disabled || !options.length}
                aria-label={expanded ? "Hide suggestions" : "Show suggestions"}
                aria-expanded={expanded}
                aria-controls={expanded ? list_id : undefined}
                onPointerDown={(event) => {
                    if (event.pointerType === "mouse") event.preventDefault();
                }}
                onClick={() => {
                    input.current?.focus({ preventScroll: true });
                    if (expanded) set_open(false);
                    else show_all();
                }}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-slate-600 disabled:opacity-50"
            >
                <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={expanded ? "rotate-180" : ""}
                />
            </button>
            {expanded && (
                <div
                    ref={panel}
                    className="cistrs-select-popup absolute top-full z-30 mt-1 max-h-56 w-full rounded-md border border-slate-200 bg-white p-1 shadow-lg"
                >
                    <div
                        ref={list}
                        id={list_id}
                        role="listbox"
                        aria-label="Suggestions"
                        data-styled-select-scroll
                        className="cistrs-select-scroll"
                    >
                        {items.map((option, index) => (
                            <button
                                key={option}
                                id={list_id + "-" + index}
                                role="option"
                                type="button"
                                tabIndex={-1}
                                aria-selected={value === option}
                                onPointerMove={(event) => {
                                    if (event.pointerType === "mouse")
                                        set_active(index);
                                }}
                                onPointerDown={(event) => {
                                    if (event.pointerType === "mouse")
                                        event.preventDefault();
                                }}
                                onClick={() => choose(option)}
                                className={
                                    "flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-sm " +
                                    (active_index === index
                                        ? "bg-[#eaf0ff] text-[#1d4ed8]"
                                        : "text-[#172b3a]") +
                                    (value === option ? " font-medium" : "")
                                }
                            >
                                <span className="min-w-0 break-words">
                                    {option}
                                </span>
                                {value === option && (
                                    <Check
                                        size={15}
                                        aria-hidden="true"
                                        className="shrink-0 text-[#1d4ed8]"
                                    />
                                )}
                            </button>
                        ))}
                    </div>
                    <div
                        ref={track}
                        className="cistrs-select-track"
                        aria-hidden="true"
                        hidden
                    >
                        <div ref={thumb} className="cistrs-select-thumb" />
                    </div>
                </div>
            )}
        </div>
    );
}
