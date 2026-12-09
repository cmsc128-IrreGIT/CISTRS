import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import DashboardPanel from "./dashboard_panel";
import DashboardOverflowText from "./dashboard_overflow_text";

export type DashboardSummary = {
    label: string;
    value?: ReactNode;
    icon: LucideIcon;
    to?: string;
    tone?: "warning" | "danger";
    hint?: string;
    detail?: string;
    inline_value?: boolean;
};

const tones = {
    neutral: "border-[#dbe3ed] text-[#0b2238]",
    warning: "border-[#ba7a23] bg-[#fff5dd] text-[#855000]",
    danger: "border-[#e35860] bg-[#feedef] text-[#a81820]",
};

const today_format = new Intl.DateTimeFormat("en-GB", { dateStyle: "full" });

export default function DashboardOverview({
    summaries,
    today,
    balanced_four = false,
}: {
    summaries: DashboardSummary[];
    today: Date;
    balanced_four?: boolean;
}) {
    return (
        <DashboardPanel
            title="Overview"
            className="dashboard-overview"
            header_end={
                <time
                    dateTime={new Date(
                        today.getTime() - today.getTimezoneOffset() * 60_000,
                    )
                        .toISOString()
                        .slice(0, 10)}
                    className="text-right text-xs text-slate-600"
                >
                    {today_format.format(today)}
                </time>
            }
        >
            <div
                className="dashboard-overview-grid grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3"
                data-balanced-four={
                    balanced_four && summaries.length === 4 ? "true" : undefined
                }
            >
                {summaries.map(
                    ({
                        label,
                        value,
                        icon: Icon,
                        to,
                        tone,
                        hint,
                        detail,
                        inline_value,
                    }) => {
                        const className = `flex min-h-16 min-w-0 flex-col justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium ${tones[tone ?? "neutral"]}`;
                        const has_count = typeof value === "number";
                        const content = (
                            <>
                                <div className="flex min-w-0 items-center gap-2">
                                    <span
                                        data-overview-icon=""
                                        className={`grid size-6 shrink-0 place-items-center rounded-md ${tone ? "" : "bg-[#e9f0f8]"}`}
                                    >
                                        <Icon size={16} aria-hidden="true" />
                                    </span>
                                    <span className="min-w-0 flex-1 wrap-anywhere">
                                        <DashboardOverflowText text={label} />
                                        {detail && (
                                            <span className="mt-0.5 block text-xs font-normal leading-tight">
                                                {detail}
                                            </span>
                                        )}
                                    </span>
                                    {has_count && (
                                        <span className="shrink-0 text-2xl leading-none font-bold tabular-nums">
                                            {value}
                                        </span>
                                    )}
                                    {/* Personal availability is a compact status rather than a second metric row. */}
                                    {inline_value &&
                                        !has_count &&
                                        value != null && (
                                            <div className="flex shrink-0 items-center">
                                                {value}
                                            </div>
                                        )}
                                    {to && (
                                        <ChevronRight
                                            size={12}
                                            className="shrink-0"
                                            aria-hidden="true"
                                        />
                                    )}
                                </div>
                                {!inline_value &&
                                    !has_count &&
                                    value != null && <div>{value}</div>}
                            </>
                        );
                        const title = hint ? `${label} · ${hint}` : label;
                        return to ? (
                            <Link
                                key={label}
                                to={to}
                                title={title}
                                data-overview-tone={tone ?? "neutral"}
                                className={`${className} hover:brightness-95`}
                            >
                                {content}
                            </Link>
                        ) : (
                            <div
                                key={label}
                                title={title}
                                data-overview-tone={tone ?? "neutral"}
                                className={className}
                            >
                                {content}
                            </div>
                        );
                    },
                )}
            </div>
        </DashboardPanel>
    );
}
