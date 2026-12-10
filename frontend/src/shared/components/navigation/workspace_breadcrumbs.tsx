import { ArrowLeft } from "lucide-react";
import { Fragment } from "react";
import { Link } from "react-router";
import { useBackButtonPosition } from "../../hooks/use_sidebar_preference";

export default function WorkspaceBreadcrumbs({
    current,
    parents = [],
    back,
}: {
    current: string;
    parents?: { label: string; to?: string }[];
    back?: { to: string; label: string };
}) {
    // CISTRS mobile parent navigation: a stable destination also works on direct entry.
    const back_position = useBackButtonPosition();
    const parent = [...parents].reverse().find((item) => Boolean(item.to));
    const back_to = back?.to ?? parent?.to ?? "/dashboard";
    const back_label = back?.label ?? parent?.label ?? "Dashboard";
    return (
        <>
            <nav
                aria-label="Back navigation"
                className={`flex min-w-0 lg:hidden print:hidden ${back_position === "left" ? "justify-start" : "justify-end"}`}
            >
                <Link
                    to={back_to}
                    className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-sm font-medium text-[#526273] transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[#0b2238] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
                >
                    <ArrowLeft
                        size={16}
                        aria-hidden="true"
                        className="shrink-0"
                    />
                    <span className="min-w-0 wrap-anywhere">
                        Back to {back_label}
                    </span>
                </Link>
            </nav>
            <nav
                aria-label="Breadcrumb"
                className="hidden lg:flex flex-wrap items-center gap-2 text-sm text-[#0b2238]"
            >
                <Link to="/dashboard" className="text-link">
                    Dashboard
                </Link>
                {parents.map(({ label, to }) => (
                    <Fragment key={label}>
                        <span aria-hidden="true">›</span>
                        {to ? (
                            <Link to={to} className="wrap-anywhere text-link">
                                {label}
                            </Link>
                        ) : (
                            <span className="wrap-anywhere">{label}</span>
                        )}
                    </Fragment>
                ))}
                <span aria-hidden="true">›</span>
                <span
                    aria-current="page"
                    className="wrap-anywhere font-semibold"
                >
                    {current}
                </span>
            </nav>
        </>
    );
}
