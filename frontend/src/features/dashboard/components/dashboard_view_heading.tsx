import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type DashboardViewOption = {
    value: string;
    label: string;
    count?: number;
};

export default function DashboardViewHeading({
    title,
    value,
    options,
    on_change,
}: {
    title: string;
    value: string;
    options: DashboardViewOption[];
    on_change: (value: string) => void;
}) {
    const [open, set_open] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const id = useId();
    useEffect(() => {
        if (!open) return;
        function outside(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !root.current?.contains(event.target)
            )
                set_open(false);
        }
        function escape(event: KeyboardEvent) {
            if (event.key === "Escape") {
                set_open(false);
                trigger.current?.focus();
            }
        }
        document.addEventListener("pointerdown", outside);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("pointerdown", outside);
            document.removeEventListener("keydown", escape);
        };
    }, [open]);
    const active = options.find((option) => option.value === value);
    return (
        <div ref={root} className="relative min-w-0">
            <h2 className="text-base font-semibold">
                <button
                    ref={trigger}
                    type="button"
                    aria-expanded={open}
                    aria-controls={id}
                    title={`Change ${title.toLowerCase()} view`}
                    className="inline-flex max-w-full items-center gap-1 rounded-sm text-left hover:text-blue-800"
                    onClick={() => set_open((previous) => !previous)}
                >
                    <span>
                        {value === "all" ? title : (active?.label ?? title)}
                    </span>
                    <ChevronDown
                        size={15}
                        aria-hidden="true"
                        className={`shrink-0 text-slate-600 ${open ? "rotate-180" : ""}`}
                    />
                </button>
            </h2>
            {open && (
                <div
                    id={id}
                    role="group"
                    aria-label={`${title} views`}
                    className="absolute left-0 top-full z-30 mt-1 w-52 max-w-[calc(100vw-3rem)] rounded-md border border-[#dbe3ed] bg-white p-1 shadow-lg"
                >
                    {options.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            aria-pressed={option.value === value}
                            onClick={() => {
                                on_change(option.value);
                                set_open(false);
                                trigger.current?.focus();
                            }}
                            className={`flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-slate-100 ${option.value === value ? "bg-[#f4f7fa] font-semibold" : ""}`}
                        >
                            <span className="min-w-0 flex-1">
                                {option.label}
                            </span>
                            {option.count !== undefined && (
                                <span className="tabular-nums text-slate-600">
                                    {option.count}
                                </span>
                            )}
                            <span className="w-4 shrink-0">
                                {option.value === value && (
                                    <Check size={14} aria-hidden="true" />
                                )}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
