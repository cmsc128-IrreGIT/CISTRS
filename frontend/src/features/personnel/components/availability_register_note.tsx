import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";

const preview_limit = 32;
const preview_width = 240;

export default function AvailabilityRegisterNote({
    notes,
    name,
}: {
    notes: string;
    name: string;
}) {
    const [expanded, set_expanded] = useState(false);
    const [available_width, set_available_width] = useState(preview_width);
    const [overflows, set_overflows] = useState(false);
    const host_ref = useRef<HTMLDivElement>(null);
    const measure_ref = useRef<HTMLSpanElement>(null);
    const text_id = useId();
    const clean_note = notes.trim();
    const single_line = clean_note.replace(/\s+/g, " ");
    const lengthy =
        single_line.length > preview_limit || /[\r\n]/.test(clean_note);
    const preview =
        single_line.length > preview_limit
            ? (single_line
                  .slice(0, preview_limit)
                  .replace(/\s+\S*$/, "")
                  .trim() || single_line.slice(0, preview_limit)) + "\u2026"
            : single_line;

    useEffect(() => {
        const host = host_ref.current;
        const measure_text = measure_ref.current;
        const primary_cell =
            host?.closest("tr")?.previousElementSibling?.firstElementChild;
        if (!host || !measure_text || !(primary_cell instanceof HTMLElement))
            return;
        let frame = 0;
        let active = true;
        const measure = () => {
            if (!host.clientWidth || !primary_cell.clientWidth) return;
            const padding = getComputedStyle(primary_cell);
            const content_width =
                primary_cell.clientWidth -
                parseFloat(padding.paddingLeft) -
                parseFloat(padding.paddingRight);
            // Keep the preview inside the personnel track, with a small safety
            // margin. On the narrowest phones allow enough room for More.
            const width = Math.max(
                0,
                Math.min(
                    host.clientWidth,
                    preview_width,
                    Math.max(112, content_width - 8),
                ),
            );
            set_available_width(width);
            set_overflows(
                measure_text.getBoundingClientRect().width > width + 0.5,
            );
        };
        const schedule = () => {
            if (!active) return;
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(measure);
        };
        const observer =
            typeof ResizeObserver === "undefined"
                ? undefined
                : new ResizeObserver(schedule);
        observer?.observe(host);
        observer?.observe(primary_cell);
        window.addEventListener("resize", schedule);
        void document.fonts?.ready.then(schedule);
        schedule();
        return () => {
            active = false;
            cancelAnimationFrame(frame);
            observer?.disconnect();
            window.removeEventListener("resize", schedule);
        };
    }, [clean_note]);

    const expandable = lengthy || overflows;
    return (
        <div
            className="availability-note-host"
            ref={host_ref}
            role="group"
            aria-label={`Note for ${name}`}
        >
            <span className="availability-note-measure" aria-hidden="true">
                <span ref={measure_ref}>
                    <span className="font-medium">Note:</span> {single_line}
                </span>
            </span>
            <div
                className="availability-register-note availability-register-note-motion"
                data-expanded={expanded}
                style={
                    {
                        "--availability-note-preview-width": `${available_width}px`,
                    } as CSSProperties
                }
            >
                <span id={text_id} className="availability-note-copy">
                    <span className="font-medium">Note:</span>{" "}
                    {expanded ? clean_note : preview}
                </span>
                {(expandable || expanded) && (
                    <button
                        type="button"
                        className="availability-note-motion-toggle"
                        aria-expanded={expanded}
                        aria-controls={text_id}
                        aria-label={`${expanded ? "Less" : "More"} note for ${name}`}
                        onClick={() => set_expanded((current) => !current)}
                    >
                        {expanded ? "Less" : "More"}
                        <span
                            className="availability-note-motion-arrow"
                            aria-hidden="true"
                        >
                            {expanded ? (
                                <ChevronLeft size={12} />
                            ) : (
                                <ChevronRight size={12} />
                            )}
                        </span>
                    </button>
                )}
            </div>
        </div>
    );
}
