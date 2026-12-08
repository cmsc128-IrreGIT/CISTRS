import { ChevronRight } from "lucide-react";

/** The visible label only; the parent owns navigation, permissions and focus. */
export default function ViewDetailsLabel() {
    return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="underline underline-offset-4">View details</span>
            <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
        </span>
    );
}
