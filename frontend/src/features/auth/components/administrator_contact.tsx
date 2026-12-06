import {
    ChevronDown,
    Copy,
    ExternalLink,
    Mail,
    MessageCircle,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

// These are explicitly approved PUBLIC support contacts, not employee records
// or credentials. Vite includes VITE_* values in the browser bundle.
function approved_email(raw: string) {
    const email = raw.trim();
    const match =
        /^([A-Za-z0-9_+.-]{1,64})@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/.exec(
            email,
        );
    if (!match || email.length > 254) return null;
    const [, local, domain] = match;
    if (local.startsWith(".") || local.endsWith(".") || local.includes(".."))
        return null;
    if (
        domain
            .split(".")
            .some(
                (label) =>
                    label.length > 63 ||
                    label.startsWith("-") ||
                    label.endsWith("-"),
            )
    )
        return null;
    return email;
}

function approved_whatsapp(raw: string) {
    const number = raw.trim();
    // Require international digits, optionally with a leading +. Never accept a URL.
    if (!/^\+?[1-9][0-9]{6,14}$/.test(number)) return null;
    return number.replace(/^\+/, "");
}

export default function AdministratorContact() {
    const email = approved_email(import.meta.env.VITE_SUPPORT_EMAIL ?? "");
    const whatsapp = approved_whatsapp(
        import.meta.env.VITE_SUPPORT_WHATSAPP ?? "",
    );
    const [email_menu_open, set_email_menu_open] = useState(false);
    const [copy_feedback, set_copy_feedback] = useState("");
    const email_root = useRef<HTMLDivElement>(null);
    const email_trigger = useRef<HTMLButtonElement>(null);
    const email_menu_id = useId();

    useEffect(() => {
        if (!email_menu_open) return;
        function dismiss_outside(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !email_root.current?.contains(event.target)
            ) {
                set_email_menu_open(false);
            }
        }
        document.addEventListener("pointerdown", dismiss_outside);
        return () =>
            document.removeEventListener("pointerdown", dismiss_outside);
    }, [email_menu_open]);

    function close_email_menu() {
        set_email_menu_open(false);
        email_trigger.current?.focus();
    }

    async function copy_email() {
        if (!email) return;
        close_email_menu();
        set_copy_feedback("");
        try {
            await navigator.clipboard.writeText(email);
            set_copy_feedback("Email copied to clipboard.");
        } catch {
            set_copy_feedback(
                "Could not copy the email. Please copy it manually.",
            );
        }
    }

    const action_style =
        "flex min-h-10 w-full items-center gap-2.5 rounded-md px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0b2238] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d4ed8] text-xs sm:text-[13px]";
    const row_style =
        "contact-inline-row [&>svg:last-child]:col-start-3 [&>svg:last-child]:row-end-3 [&>svg:last-child]:row-start-1 sm:[&>svg:last-child]:col-start-4 sm:[&>svg:last-child]:row-end-2 group grid min-h-12 min-w-0 grid-cols-[1rem_minmax(0,1fr)_1rem] items-center gap-x-2 gap-y-1 sm:grid-cols-[1rem_4.25rem_minmax(0,1fr)_1rem] sm:gap-2 px-3 py-3 transition-colors hover:bg-blue-50 focus-visible:relative focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1d4ed8]";
    const value_style =
        "col-start-2 row-start-2 min-w-0 wrap-anywhere text-left sm:col-start-3 sm:row-start-1 sm:text-right leading-5 font-medium text-[#1d4ed8] group-hover:underline group-focus-visible:underline text-xs sm:text-[13px]";
    const display_number =
        whatsapp && whatsapp.startsWith("63") && whatsapp.length === 12
            ? "+63 " +
              whatsapp.slice(2, 5) +
              " " +
              whatsapp.slice(5, 8) +
              " " +
              whatsapp.slice(8)
            : whatsapp
              ? "+" + whatsapp
              : "";

    return (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-[13px] sm:text-sm">
            <p className="border-b border-slate-200 px-3 py-3 font-semibold text-[#0b2238]">
                Administrator contact
            </p>
            {email || whatsapp ? (
                <div className="divide-y divide-slate-200">
                    {email && (
                        <div
                            ref={email_root}
                            className="relative"
                            onBlur={(event) => {
                                if (
                                    !event.currentTarget.contains(
                                        event.relatedTarget,
                                    )
                                ) {
                                    set_email_menu_open(false);
                                }
                            }}
                            onKeyDown={(event) => {
                                if (event.key === "Escape" && email_menu_open) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    close_email_menu();
                                }
                            }}
                        >
                            <button
                                ref={email_trigger}
                                type="button"
                                className={`${row_style} w-full text-left`}
                                aria-label={`Email ${email}`}
                                aria-expanded={email_menu_open}
                                aria-controls={email_menu_id}
                                onClick={() => {
                                    set_copy_feedback("");
                                    set_email_menu_open((open) => !open);
                                }}
                            >
                                <Mail
                                    size={16}
                                    aria-hidden="true"
                                    className="text-slate-500"
                                />
                                <span className="font-medium text-slate-600 text-xs sm:text-[13px]">
                                    Email
                                </span>
                                <span className={`${value_style} select-text`}>
                                    {email}
                                </span>
                                <ChevronDown
                                    size={14}
                                    aria-hidden="true"
                                    className={`text-slate-400 transition-transform group-hover:text-[#1d4ed8] ${email_menu_open ? "rotate-180" : ""}`}
                                />
                            </button>
                            <div
                                id={email_menu_id}
                                role="group"
                                aria-label="Email options"
                                hidden={!email_menu_open}
                                className="absolute right-2 top-full z-30 w-56 max-w-[calc(100%-1rem)] rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                            >
                                <a
                                    className={action_style}
                                    href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    referrerPolicy="no-referrer"
                                    aria-label="Open in Gmail (opens in a new tab)"
                                    onClick={close_email_menu}
                                >
                                    <ExternalLink
                                        size={15}
                                        aria-hidden="true"
                                        className="shrink-0 text-slate-500"
                                    />
                                    Open in Gmail
                                </a>
                                <a
                                    className={action_style}
                                    href={`mailto:${email}`}
                                    onClick={close_email_menu}
                                >
                                    <Mail
                                        size={15}
                                        aria-hidden="true"
                                        className="shrink-0 text-slate-500"
                                    />
                                    Open email app
                                </a>
                                <div className="my-1 border-t border-slate-200" />
                                <button
                                    type="button"
                                    className={action_style}
                                    onClick={() => void copy_email()}
                                >
                                    <Copy
                                        size={15}
                                        aria-hidden="true"
                                        className="shrink-0 text-slate-500"
                                    />
                                    Copy email address
                                </button>
                            </div>
                            <p
                                role="status"
                                className={
                                    copy_feedback
                                        ? "px-3 pb-2 text-right text-xs leading-5 text-slate-600"
                                        : "sr-only"
                                }
                            >
                                {copy_feedback}
                            </p>
                        </div>
                    )}
                    {whatsapp && (
                        <a
                            className={row_style}
                            href={`https://api.whatsapp.com/send?phone=${whatsapp}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            referrerPolicy="no-referrer"
                            aria-label={`Chat on WhatsApp ${display_number} (opens in a new tab)`}
                        >
                            <MessageCircle
                                size={16}
                                aria-hidden="true"
                                className="text-slate-500"
                            />
                            <span className="font-medium text-slate-600 text-xs sm:text-[13px]">
                                WhatsApp
                            </span>
                            <span className={value_style}>
                                {display_number}
                            </span>
                            <ExternalLink
                                size={14}
                                aria-hidden="true"
                                className="text-[#1d4ed8]"
                            />
                        </a>
                    )}
                </div>
            ) : (
                <p className="px-3 py-3 leading-6">
                    Please ask your organization how to reach your
                    administrator. An email address has not been configured yet.
                </p>
            )}
        </div>
    );
}
