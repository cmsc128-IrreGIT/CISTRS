import { X, Info } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
export default function FormDialog({
    title,
    title_help,
    title_help_label = "Help with availability date ranges",
    children,
    on_close,
    compact = false,
    header_divider = true,
    soft_backdrop = false,
    wide = false,
    max_width,
    close_label = "Close form",
    is_busy = false,
}: {
    title: string;
    title_help?: string;
    title_help_label?: string;
    children: ReactNode;
    on_close: () => void;
    compact?: boolean;
    header_divider?: boolean;
    soft_backdrop?: boolean;
    wide?: boolean;
    max_width?: "xl" | "2xl" | "3xl";
    close_label?: string;
    is_busy?: boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();
    const [title_help_open, set_title_help_open] = useState(false);
    const title_help_id = `${id}-help`;
    const width_style = {
        xl: "max-w-xl",
        "2xl": "max-w-2xl",
        "3xl": "max-w-3xl",
    }[max_width ?? (wide || !compact ? "3xl" : "xl")];
    useEffect(() => {
        const dialog = ref.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
            dialog
                .querySelector<HTMLButtonElement>("[data-dialog-initial-focus]")
                ?.focus({ preventScroll: true });
        }
        return () => {
            dialog?.close();
        };
    }, []);
    return (
        <dialog
            ref={ref}
            data-soft-backdrop={soft_backdrop ? "" : undefined}
            aria-labelledby={id}
            onCancel={(event) => {
                event.preventDefault();
                if (!is_busy) on_close();
            }}
            aria-busy={is_busy || undefined}
            className={`fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-white p-0 text-[#172b3a] shadow-xl ${width_style} ${compact ? "backdrop:bg-[#0b2238]/50" : "backdrop:bg-[#0b2238]/65"}`}
        >
            <header
                className={`sticky top-0 z-10 flex items-center justify-between gap-4 ${header_divider ? "border-b border-slate-200" : ""} bg-white ${compact ? "px-4 py-2 sm:px-5" : "px-5 py-3 sm:px-7"}`}
            >
                <div className="flex min-w-0 items-center gap-2">
                    <h2 id={id} className="text-xl font-semibold">
                        {title}
                    </h2>
                    {title_help && (
                        <>
                            <button
                                type="button"
                                aria-label={title_help_label}
                                aria-describedby={title_help_id}
                                className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
                                onMouseEnter={() => set_title_help_open(true)}
                                onMouseLeave={() => set_title_help_open(false)}
                                onFocus={() => set_title_help_open(true)}
                                onBlur={() => set_title_help_open(false)}
                                onClick={() => set_title_help_open(true)}
                                onKeyDown={(event) => {
                                    if (
                                        event.key === "Escape" &&
                                        title_help_open
                                    ) {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        set_title_help_open(false);
                                    }
                                }}
                            >
                                <Info size={17} aria-hidden="true" />
                            </button>
                            <span
                                id={title_help_id}
                                role="tooltip"
                                className={
                                    title_help_open
                                        ? "absolute top-full left-4 z-20 mt-1 w-64 max-w-[calc(100%_-_2rem)] rounded-md bg-[#152e45] px-3 py-2 text-xs leading-relaxed text-white shadow-lg"
                                        : "sr-only"
                                }
                            >
                                {title_help}
                            </span>
                        </>
                    )}
                </div>
                <button
                    type="button"
                    aria-label={close_label}
                    data-dialog-initial-focus={title_help ? "" : undefined}
                    onClick={on_close}
                    disabled={is_busy}
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
                >
                    <X size={20} aria-hidden="true" />
                </button>
            </header>
            <div className={compact ? undefined : "p-5 sm:p-7"}>{children}</div>
        </dialog>
    );
}
