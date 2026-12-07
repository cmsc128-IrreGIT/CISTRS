import type { ReactNode } from "react";

type CardProps = {
    children: ReactNode;
    title?: string;
    title_help?: ReactNode;
    action?: ReactNode;
    className?: string;
    compact?: boolean;
    header_tone?: "default" | "navy" | "subtle";
};

export default function Card({
    children,
    title,
    title_help,
    action,
    className = "",
    compact = false,
    header_tone = "default",
}: CardProps) {
    return (
        <div
            className={`rounded-xl border border-slate-200 bg-white ${className}`}
        >
            {(title || action) && (
                <div
                    className={`flex flex-wrap items-center justify-between gap-3 border-b ${header_tone === "navy" ? "rounded-t-[11px] border-[#152e45] bg-[#152e45]" : header_tone === "subtle" ? "rounded-t-[11px] border-slate-200 bg-slate-50" : "border-slate-200"} ${compact ? "px-4 py-2" : "px-5 py-3"}`}
                >
                    {title &&
                        (title_help ? (
                            <div className="relative flex min-w-0 flex-1 items-center gap-1">
                                <h2
                                    className={`text-base font-semibold ${header_tone === "navy" ? "text-white" : "text-slate-900"}`}
                                >
                                    {title}
                                </h2>
                                {title_help}
                            </div>
                        ) : (
                            <h2
                                className={`text-base font-semibold ${header_tone === "navy" ? "text-white" : "text-slate-900"}`}
                            >
                                {title}
                            </h2>
                        ))}
                    {action}
                </div>
            )}

            <div className={compact ? "p-3" : "p-4 md:p-5"}>{children}</div>
        </div>
    );
}
