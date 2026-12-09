import type { ReactNode } from "react";

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

const tone_styles: Record<StatusTone, string> = {
    neutral: "bg-slate-100 text-slate-700",
    success: "bg-[#d4efdf] text-[#087443]",
    warning: "bg-amber-100 text-amber-900",
    danger: "bg-red-100 text-red-800",
    info: "bg-blue-100 text-blue-800",
};

type StatusBadgeProps = {
    children: ReactNode;
    tone?: StatusTone;
    variant?: "default" | "prominent";
};

export default function StatusBadge({
    children,
    tone = "neutral",
    variant = "default",
}: StatusBadgeProps) {
    return (
        <span
            data-status-tone={tone}
            data-status-variant={variant}
            className={`inline-flex shrink-0 items-center self-start whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${tone_styles[tone]}`}
        >
            {children}
        </span>
    );
}
