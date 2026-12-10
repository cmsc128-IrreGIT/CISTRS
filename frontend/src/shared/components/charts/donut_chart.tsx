export type DonutChartEntry = { label: string; value: number; color: string };
type DonutChartProps = {
    data: DonutChartEntry[];
    label: string;
    compact?: boolean;
    summary_legend?: boolean;
    total_label?: string;
};
export default function DonutChart({
    data,
    label,
    compact = false,
    summary_legend = false,
    total_label,
}: DonutChartProps) {
    const total = data.reduce((sum, entry) => sum + entry.value, 0);
    const circumference = 2 * Math.PI * 44;
    const ring_width = summary_legend ? 17 : 14;
    const segments = data.map((entry, index) => {
        const length = total > 0 ? (entry.value / total) * circumference : 0;
        const previous = data
            .slice(0, index)
            .reduce((sum, item) => sum + item.value, 0);
        const offset = total > 0 ? -(previous / total) * circumference : 0;
        return { ...entry, length, offset };
    });
    return (
        <figure
            aria-label={label}
            className={
                summary_legend ? undefined : compact ? "space-y-5" : "space-y-4"
            }
        >
            <div
                className={`relative mx-auto ${compact ? "size-36" : "size-44"}`}
            >
                <svg
                    viewBox="0 0 120 120"
                    className="block h-full w-full"
                    aria-hidden="true"
                >
                    <circle
                        cx="60"
                        cy="60"
                        r="44"
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth={ring_width}
                    />
                    {segments
                        .filter((entry) => entry.value > 0)
                        .map((entry) => (
                            <circle
                                key={entry.label}
                                cx="60"
                                cy="60"
                                r="44"
                                fill="none"
                                stroke={entry.color}
                                strokeWidth={ring_width}
                                strokeDasharray={`${entry.length} ${circumference - entry.length}`}
                                strokeDashoffset={entry.offset}
                                transform="rotate(-90 60 60)"
                            />
                        ))}
                </svg>
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
                >
                    <span className="text-2xl font-bold text-[#0b2238]">
                        {total}
                    </span>
                    {(total_label || !compact) && (
                        <span className="text-xs text-slate-500">
                            {total_label ?? "Total"}
                        </span>
                    )}
                </div>
            </div>
            {summary_legend ? (
                <figcaption className="dashboard-aircraft-summary">
                    <ul>
                        {data.map(({ label, value, color }) => (
                            <li key={label}>
                                <span className="dashboard-aircraft-summary-label">
                                    <span
                                        aria-hidden="true"
                                        className="dashboard-aircraft-summary-dot"
                                        style={{ backgroundColor: color }}
                                    />
                                    <span>{label}</span>
                                </span>
                                <span className="dashboard-aircraft-summary-count tabular-nums">
                                    {value}
                                </span>
                            </li>
                        ))}
                    </ul>
                </figcaption>
            ) : (
                <figcaption>
                    <ul className="space-y-2">
                        {data.map(({ label, value, color }) => (
                            <li
                                key={label}
                                className={`flex items-center gap-2 text-slate-600 ${compact ? "text-xs" : "text-sm"}`}
                            >
                                <span
                                    aria-hidden="true"
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: color }}
                                />
                                <span className="flex-1">{label}</span>
                                <span className="font-semibold tabular-nums text-slate-900">
                                    {value}
                                </span>
                            </li>
                        ))}
                    </ul>
                </figcaption>
            )}
        </figure>
    );
}
