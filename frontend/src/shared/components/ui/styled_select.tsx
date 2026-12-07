import useAnchoredPopup from "../../hooks/use_anchored_popup";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Option = string | { value: string; label: string; disabled?: boolean };
type Props = {
    id: string;
    name?: string;
    options: readonly Option[];
    defaultValue?: string;
    value?: string;
    on_change?: (value: string) => void;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    className?: string;
    "aria-label"?: string;
    "aria-labelledby"?: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
};

// The list remains a real scroll container. This track is a pointer-only
// alternative to the native thumb; keyboard users scroll via the combobox.
function mountSelectScrollTrack(
    list: HTMLDivElement,
    track: HTMLDivElement,
    thumb: HTMLDivElement,
) {
    let drag: { id: number; offset: number } | undefined;
    function sync() {
        const max = Math.max(0, list.scrollHeight - list.clientHeight);
        track.hidden = max === 0;
        if (!max) return;
        const height = track.clientHeight;
        const thumb_height = Math.min(
            height,
            Math.max(28, (height * list.clientHeight) / list.scrollHeight),
        );
        thumb.style.height = `${thumb_height}px`;
        thumb.style.top = `${((height - thumb_height) * list.scrollTop) / max}px`;
    }
    function move(event: PointerEvent) {
        if (!drag || event.pointerId !== drag.id) return;
        const rect = track.getBoundingClientRect();
        const travel = track.clientHeight - thumb.offsetHeight;
        if (travel > 0) {
            const fraction = Math.max(
                0,
                Math.min(1, (event.clientY - rect.top - drag.offset) / travel),
            );
            list.scrollTop = fraction * (list.scrollHeight - list.clientHeight);
            sync();
        }
    }
    function start(event: PointerEvent) {
        if (event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = thumb.getBoundingClientRect();
        const on_thumb =
            event.clientY >= rect.top && event.clientY <= rect.bottom;
        drag = {
            id: event.pointerId,
            offset: on_thumb ? event.clientY - rect.top : rect.height / 2,
        };
        track.setPointerCapture(event.pointerId);
        if (!on_thumb) move(event);
    }
    function stop(event: PointerEvent) {
        if (drag?.id !== event.pointerId) return;
        drag = undefined;
        if (track.hasPointerCapture(event.pointerId))
            track.releasePointerCapture(event.pointerId);
    }
    function wheel(event: WheelEvent) {
        event.preventDefault();
        const scale =
            event.deltaMode === 1
                ? 16
                : event.deltaMode === 2
                  ? list.clientHeight
                  : 1;
        list.scrollTop += event.deltaY * scale;
    }
    sync();
    const observer =
        typeof ResizeObserver === "undefined"
            ? undefined
            : new ResizeObserver(sync);
    observer?.observe(list);
    const mutation = new MutationObserver(sync);
    mutation.observe(list, {
        childList: true,
        subtree: true,
        characterData: true,
    });
    list.addEventListener("scroll", sync, { passive: true });
    track.addEventListener("pointerdown", start);
    track.addEventListener("pointermove", move);
    track.addEventListener("pointerup", stop);
    track.addEventListener("pointercancel", stop);
    track.addEventListener("lostpointercapture", stop);
    track.addEventListener("wheel", wheel, { passive: false });
    return () => {
        observer?.disconnect();
        mutation.disconnect();
        list.removeEventListener("scroll", sync);
        track.removeEventListener("pointerdown", start);
        track.removeEventListener("pointermove", move);
        track.removeEventListener("pointerup", stop);
        track.removeEventListener("pointercancel", stop);
        track.removeEventListener("lostpointercapture", stop);
        track.removeEventListener("wheel", wheel);
    };
}

export default function StyledSelect({
    id,
    name,
    options,
    defaultValue,
    value: controlled,
    on_change,
    placeholder = "Select an option",
    disabled = false,
    required,
    className = "",
    "aria-label": accessible_label,
    "aria-labelledby": labelled_by,
    "aria-describedby": described_by,
    "aria-invalid": invalid,
}: Props) {
    const items = options.map((option) =>
        typeof option === "string"
            ? { value: option, label: option, disabled: false }
            : option,
    );
    const [internal, set_internal] = useState(() =>
        items.some((item) => item.value === defaultValue)
            ? (defaultValue ?? "")
            : (items[0]?.value ?? ""),
    );
    const value = controlled ?? internal;
    const [open, set_open] = useState(false);
    const [active, set_active] = useState(0);
    const [keyboard_navigation, set_keyboard_navigation] = useState(true);
    const root_ref = useRef<HTMLDivElement>(null);
    const trigger_ref = useRef<HTMLButtonElement>(null);
    const popup_ref = useRef<HTMLDivElement>(null);
    const list_ref = useRef<HTMLDivElement>(null);
    const track_ref = useRef<HTMLDivElement>(null);
    const thumb_ref = useRef<HTMLDivElement>(null);
    const list_id = `${id}-options`;
    const expanded = open && !disabled && items.length > 0;
    useAnchoredPopup(expanded, trigger_ref, popup_ref, "select");
    useEffect(() => {
        const list = list_ref.current;
        const track = track_ref.current;
        const thumb = thumb_ref.current;
        if (!expanded || !list || !track || !thumb) return;
        return mountSelectScrollTrack(list, track, thumb);
    }, [expanded]);
    const selected_index = items.findIndex((item) => item.value === value);
    const active_index = Math.max(0, Math.min(active, items.length - 1));
    const selected_label = items[selected_index]?.label ?? placeholder;

    useEffect(() => {
        if (!expanded) return;
        // CISTRS touch-safe popup dismissal: a tap can temporarily focus an ancestor.
        function outside(event: PointerEvent) {
            const element = root_ref.current;
            if (element && !event.composedPath().includes(element))
                set_open(false);
        }
        function focus_outside(event: FocusEvent) {
            const element = root_ref.current;
            const target = event.target;
            if (
                !element ||
                !(target instanceof Node) ||
                element.contains(target) ||
                target.contains(element)
            )
                return;
            set_open(false);
        }
        document.addEventListener("pointerdown", outside);
        document.addEventListener("focusin", focus_outside);
        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("focusin", focus_outside);
        };
    }, [expanded]);
    useEffect(() => {
        if (expanded && keyboard_navigation) {
            const list = list_ref.current;
            const option = document.getElementById(
                `${list_id}-${active_index}`,
            );
            if (list && option) {
                const list_rect = list.getBoundingClientRect();
                const option_rect = option.getBoundingClientRect();
                if (option_rect.top < list_rect.top)
                    list.scrollTop -= list_rect.top - option_rect.top;
                else if (option_rect.bottom > list_rect.bottom)
                    list.scrollTop += option_rect.bottom - list_rect.bottom;
            }
        }
    }, [expanded, active_index, list_id, keyboard_navigation]);

    function show(index = Math.max(0, selected_index)) {
        if (!items.length || disabled) return;
        const next = items[index]?.disabled
            ? items.findIndex((item) => !item.disabled)
            : index;
        if (next < 0) return;
        set_keyboard_navigation(true);
        set_active(next);
        set_open(true);
    }
    function choose(index: number) {
        const item = items[index];
        if (!item || item.disabled || disabled) return;
        if (controlled === undefined) set_internal(item.value);
        on_change?.(item.value);
        set_open(false);
        trigger_ref.current?.focus({ preventScroll: true });
    }
    return (
        <div ref={root_ref} className="relative min-w-0 w-full">
            {name && (
                <input
                    type="hidden"
                    name={name}
                    value={value}
                    disabled={disabled}
                />
            )}
            <button
                ref={trigger_ref}
                id={id}
                type="button"
                role="combobox"
                data-value={value}
                aria-haspopup="listbox"
                aria-expanded={expanded}
                aria-controls={expanded ? list_id : undefined}
                aria-activedescendant={
                    expanded ? `${list_id}-${active_index}` : undefined
                }
                aria-label={accessible_label}
                aria-labelledby={labelled_by}
                aria-required={required || undefined}
                aria-describedby={described_by}
                aria-invalid={invalid}
                disabled={disabled}
                className={`flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-slate-200 bg-white py-2 pr-3.5 pl-3 text-left text-sm text-[#172b3a] hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${className}`}
                onClick={() => (expanded ? set_open(false) : show())}
                onKeyDown={(event) => {
                    set_keyboard_navigation(true);
                    if (event.key === "Escape" && expanded) {
                        event.preventDefault();
                        event.stopPropagation();
                        set_open(false);
                        return;
                    }
                    if (event.key === "Tab") {
                        set_open(false);
                        return;
                    }
                    if (!items.length) return;
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        if (!expanded) show();
                        else
                            set_active((index) => {
                                const delta =
                                    event.key === "ArrowDown" ? 1 : -1;
                                for (
                                    let step = 1;
                                    step <= items.length;
                                    step++
                                ) {
                                    const next =
                                        (index + delta * step + items.length) %
                                        items.length;
                                    if (!items[next]?.disabled) return next;
                                }
                                return index;
                            });
                    } else if (
                        expanded &&
                        (event.key === "Home" || event.key === "End")
                    ) {
                        event.preventDefault();
                        const next =
                            event.key === "Home"
                                ? items.findIndex((item) => !item.disabled)
                                : items
                                      .map((item, index) =>
                                          item.disabled ? -1 : index,
                                      )
                                      .reduce(
                                          (last, index) =>
                                              Math.max(last, index),
                                          -1,
                                      );
                        if (next >= 0) set_active(next);
                    } else if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (expanded) choose(active_index);
                        else show();
                    } else if (
                        event.key.length === 1 &&
                        !event.ctrlKey &&
                        !event.metaKey &&
                        !event.altKey
                    ) {
                        const index = items.findIndex(
                            (item) =>
                                !item.disabled &&
                                item.label
                                    .toLowerCase()
                                    .startsWith(event.key.toLowerCase()),
                        );
                        if (index >= 0) {
                            event.preventDefault();
                            show(index);
                        }
                    }
                }}
            >
                <span className="min-w-0 truncate">{selected_label}</span>
                <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={`shrink-0 text-slate-600 transition-transform ${expanded ? "rotate-180" : ""}`}
                />
            </button>
            {expanded && (
                <div
                    ref={popup_ref}
                    className="cistrs-select-popup absolute top-full z-30 mt-1 max-h-56 w-full rounded-md border border-slate-200 bg-white p-1 shadow-lg"
                >
                    <div
                        ref={list_ref}
                        id={list_id}
                        role="listbox"
                        data-styled-select-scroll
                        className="cistrs-select-scroll"
                    >
                        {items.map((item, index) => (
                            <button
                                type="button"
                                tabIndex={-1}
                                key={item.value}
                                id={`${list_id}-${index}`}
                                role="option"
                                data-value={item.value}
                                disabled={item.disabled}
                                aria-disabled={item.disabled || undefined}
                                aria-selected={value === item.value}
                                onPointerMove={(event) => {
                                    if (
                                        event.pointerType !== "mouse" ||
                                        item.disabled
                                    )
                                        return;
                                    set_keyboard_navigation(false);
                                    set_active(index);
                                }}
                                onPointerDown={(event) => {
                                    if (event.pointerType === "mouse")
                                        event.preventDefault();
                                }}
                                onClick={() => choose(index)}
                                className={`flex min-h-9 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 text-left items-center justify-between gap-2 rounded px-2.5 py-1.5 text-sm ${active_index === index ? "bg-[#eaf0ff] text-[#1d4ed8]" : "text-[#172b3a]"} ${value === item.value ? "font-medium" : ""}`}
                            >
                                <span>{item.label}</span>
                                {value === item.value && (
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
                        ref={track_ref}
                        className="cistrs-select-track"
                        aria-hidden="true"
                        hidden
                    >
                        <div ref={thumb_ref} className="cistrs-select-thumb" />
                    </div>
                </div>
            )}
        </div>
    );
}
