import {
    ArrowRight,
    CircleAlert,
    Eye,
    EyeOff,
    LoaderCircle,
    Lock,
    ShieldAlert,
    X,
} from "lucide-react";
import { useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import AuthBackdrop from "../../../shared/components/layouts/auth_backdrop";
import AuthPanel from "../components/auth_panel";
import { auth_link_style } from "../utils/auth_styles";
import { useAuth } from "../hooks/auth_context";
import {
    inactive_account_message,
    sign_in_error,
} from "../utils/sign_in_error";
import { get_sign_in_destination } from "../utils/sign_in_destination";

const input_style =
    "min-h-12 w-full px-3.5 py-2 text-base text-[#0b2238] sm:text-sm placeholder:text-sm placeholder:text-[#6b7584] sm:placeholder:text-slate-500 rounded-lg border border-slate-300 bg-slate-50 aria-invalid:border-red-600 focus:border-transparent focus:outline-2 focus:outline-offset-[-2px] focus:outline-[#1d4ed8] aria-invalid:focus:border-transparent aria-invalid:focus:outline-red-600";
const label_style = "mb-1.5 block text-sm font-semibold text-slate-700";

export default function LoginPage() {
    const [show_password, set_show_password] = useState(false);
    const [username_value, set_username_value] = useState("");
    const username_ref = useRef<HTMLInputElement>(null);
    const [error, set_error] = useState("");
    const inactive_account = error === inactive_account_message;
    const [field_errors, set_field_errors] = useState<{
        username?: string;
        password?: string;
    }>({});
    const [pending, set_pending] = useState(false);
    const submitting = useRef(false);
    const { user, login, loading, error: workspace_error, retry } = useAuth();
    const location = useLocation();
    const requested = (location.state as { from?: string } | null)?.from;

    if (user)
        return (
            <Navigate to={get_sign_in_destination(user, requested)} replace />
        );

    function clear_error(field: "username" | "password") {
        set_error("");
        set_field_errors((current) =>
            current[field] ? { ...current, [field]: undefined } : current,
        );
    }

    async function handle_submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current || inactive_account) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        const username = String(data.get("username") ?? "").trim();
        const password = String(data.get("password") ?? "");
        const errors = {
            username: !username
                ? "Username is required."
                : username.length > 200
                  ? "Username must be 200 characters or fewer."
                  : undefined,
            password: !password
                ? "Password is required."
                : password.length > 1024
                  ? "Password must be 1,024 characters or fewer."
                  : undefined,
        };
        set_error("");
        set_field_errors(errors);
        if (errors.username || errors.password) {
            const field = form.elements.namedItem(
                errors.username ? "username" : "password",
            );
            if (field instanceof HTMLInputElement) field.focus();
            return;
        }

        submitting.current = true;
        set_pending(true);
        try {
            await login(username, password);
        } catch (cause) {
            set_error(sign_in_error(cause));
        } finally {
            submitting.current = false;
            set_pending(false);
        }
    }

    return (
        <AuthBackdrop>
            <div className="mx-auto grid w-full max-w-[1600px] items-center gap-8 px-5 pt-7 pb-8 sm:px-9 sm:pb-12 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:px-14 lg:py-12">
                <section
                    aria-label="About CISTRS"
                    className="hidden self-end pb-[clamp(1rem,9vh,7rem)] lg:block"
                >
                    <p className="max-w-sm text-4xl leading-[1.12] font-bold tracking-tight xl:text-5xl">
                        Every record.
                        <br />
                        In one place.
                    </p>
                    <p className="mt-3 max-w-sm text-sm leading-6 text-slate-200">
                        Inventory, maintenance, and operational records for
                        Shuttle Air Services.
                    </p>
                    <div
                        role="group"
                        aria-label="Shuttle Air links"
                        className="mt-4 -ml-2 flex items-center gap-2"
                    >
                        <a
                            href="https://shuttleairservices.com/"
                            target="_blank"
                            rel="noopener noreferrer"
                            referrerPolicy="no-referrer"
                            aria-label="Shuttle Air website (opens in a new tab)"
                            className="group relative inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.75"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                                focusable="false"
                            >
                                <circle cx="12" cy="12" r="9" />
                                <ellipse cx="12" cy="12" rx="4" ry="9" />
                                <path d="M3 12h18" />
                            </svg>
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded bg-[#0b2238] px-2 py-1 text-xs font-medium text-white opacity-0 shadow-sm group-hover:opacity-100 group-focus-visible:opacity-100"
                            >
                                Website
                            </span>
                        </a>
                        <a
                            href="https://www.facebook.com/190307157498059/"
                            target="_blank"
                            rel="noopener noreferrer"
                            referrerPolicy="no-referrer"
                            aria-label="Shuttle Air Facebook (opens in a new tab)"
                            className="group relative inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                                aria-hidden="true"
                                focusable="false"
                            >
                                <path d="M14 21v-8h3l.5-3H14V8c0-1 .3-1.5 1.5-1.5H18V3.7c-.4-.1-1.5-.2-2.7-.2C12.5 3.5 11 5.2 11 8v2H8v3h3v8z" />
                            </svg>
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded bg-[#0b2238] px-2 py-1 text-xs font-medium text-white opacity-0 shadow-sm group-hover:opacity-100 group-focus-visible:opacity-100"
                            >
                                Facebook
                            </span>
                        </a>
                    </div>
                </section>
                <div className="mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end">
                    <AuthPanel labelled_by="page_title">
                        {loading ? (
                            <div
                                role="status"
                                className="space-y-3 py-8 text-center"
                            >
                                <LoaderCircle
                                    aria-hidden="true"
                                    className="mx-auto motion-safe:animate-spin"
                                    size={24}
                                />
                                <h1
                                    id="page_title"
                                    className="text-xl font-bold"
                                >
                                    Opening your workspace…
                                </h1>
                            </div>
                        ) : workspace_error ? (
                            <div className="space-y-4">
                                <h1
                                    id="page_title"
                                    className="text-2xl font-bold"
                                >
                                    Workspace unavailable
                                </h1>
                                <p
                                    role="alert"
                                    className="text-sm text-slate-700"
                                >
                                    {workspace_error}
                                </p>
                                <button
                                    type="button"
                                    onClick={retry}
                                    className="min-h-11 rounded-lg bg-[#0b2238] px-4 text-sm font-semibold text-white hover:bg-[#193951] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
                                >
                                    Retry connection
                                </button>
                            </div>
                        ) : (
                            <>
                                <h1
                                    id="page_title"
                                    className="text-2xl font-bold tracking-tight sm:text-3xl"
                                >
                                    Welcome back
                                </h1>
                                <p className="mt-2 text-sm text-slate-600">
                                    Sign in to your CISTRS workspace.
                                </p>

                                <p role="status" className="sr-only">
                                    {pending
                                        ? "Signing you in. Your workspace will open automatically."
                                        : ""}
                                </p>

                                <form
                                    onSubmit={handle_submit}
                                    noValidate
                                    aria-busy={pending}
                                    className="mt-6"
                                >
                                    {error && (
                                        <div
                                            className={`mb-4 rounded-lg border px-3 py-3 ${inactive_account ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-800"}`}
                                        >
                                            <div
                                                role="alert"
                                                className="flex items-start gap-2.5"
                                            >
                                                {inactive_account ? (
                                                    <ShieldAlert
                                                        aria-hidden="true"
                                                        size={18}
                                                        className="mt-0.5 shrink-0"
                                                    />
                                                ) : (
                                                    <CircleAlert
                                                        aria-hidden="true"
                                                        size={18}
                                                        className="mt-0.5 shrink-0"
                                                    />
                                                )}
                                                <div className="min-w-0 space-y-1">
                                                    <p className="text-sm leading-5 font-semibold">
                                                        {inactive_account
                                                            ? "Account inactive"
                                                            : "Unable to sign in"}
                                                    </p>
                                                    <p className="text-[13px] leading-5">
                                                        {error}
                                                    </p>
                                                </div>
                                            </div>
                                            {inactive_account && (
                                                <div className="mt-2.5 flex justify-end border-t border-amber-200 pt-2">
                                                    <Link
                                                        to="/forgot-password?reason=inactive"
                                                        className="inline-flex min-h-8 items-center gap-1.5 rounded-sm px-1 text-xs font-semibold text-amber-900 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
                                                    >
                                                        Contact administrator
                                                        <ArrowRight
                                                            aria-hidden="true"
                                                            size={14}
                                                        />
                                                    </Link>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    <fieldset
                                        disabled={pending}
                                        className="min-w-0 space-y-4"
                                    >
                                        <div>
                                            <label
                                                htmlFor="username"
                                                className={label_style}
                                            >
                                                Username
                                            </label>
                                            <div className="relative">
                                                <input
                                                    id="username"
                                                    name="username"
                                                    type="text"
                                                    autoComplete="username"
                                                    placeholder="Enter your username"
                                                    autoCapitalize="none"
                                                    spellCheck={false}
                                                    required
                                                    maxLength={200}
                                                    ref={username_ref}
                                                    value={username_value}
                                                    onChange={(event) => {
                                                        set_username_value(
                                                            event.currentTarget
                                                                .value,
                                                        );
                                                        clear_error("username");
                                                    }}
                                                    className={`${input_style} pr-12`}
                                                    aria-invalid={
                                                        field_errors.username
                                                            ? true
                                                            : undefined
                                                    }
                                                    aria-describedby={
                                                        field_errors.username
                                                            ? "username_error"
                                                            : undefined
                                                    }
                                                />
                                                {username_value && (
                                                    <button
                                                        type="button"
                                                        aria-label="Clear username"
                                                        aria-controls="username"
                                                        onClick={() => {
                                                            set_username_value(
                                                                "",
                                                            );
                                                            clear_error(
                                                                "username",
                                                            );
                                                            username_ref.current?.focus();
                                                        }}
                                                        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-lg text-slate-600 hover:text-[#0b2238] focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
                                                    >
                                                        <X
                                                            aria-hidden="true"
                                                            size={19}
                                                        />
                                                    </button>
                                                )}
                                            </div>
                                            {field_errors.username && (
                                                <p
                                                    id="username_error"
                                                    className="mt-1.5 flex items-start gap-1.5 text-xs leading-5 text-red-700"
                                                >
                                                    <CircleAlert
                                                        aria-hidden="true"
                                                        size={13}
                                                        className="mt-[3px] shrink-0"
                                                    />
                                                    <span>
                                                        {field_errors.username}
                                                    </span>
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="password"
                                                className={label_style}
                                            >
                                                Password
                                            </label>
                                            <div className="relative">
                                                <input
                                                    id="password"
                                                    name="password"
                                                    type={
                                                        show_password
                                                            ? "text"
                                                            : "password"
                                                    }
                                                    autoComplete="current-password"
                                                    placeholder="Enter your password"
                                                    required
                                                    onChange={() =>
                                                        clear_error("password")
                                                    }
                                                    className={`${input_style} cistrs-password pr-12`}
                                                    aria-invalid={
                                                        field_errors.password
                                                            ? true
                                                            : undefined
                                                    }
                                                    aria-describedby={
                                                        field_errors.password
                                                            ? "password_error"
                                                            : undefined
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    aria-label={
                                                        show_password
                                                            ? "Hide password"
                                                            : "Show password"
                                                    }
                                                    aria-pressed={show_password}
                                                    aria-controls="password"
                                                    onClick={() =>
                                                        set_show_password(
                                                            (previous) =>
                                                                !previous,
                                                        )
                                                    }
                                                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-lg text-slate-600 hover:text-[#0b2238] focus-visible:outline-2 focus-visible:outline-[#1d4ed8]"
                                                >
                                                    {show_password ? (
                                                        <EyeOff
                                                            size={19}
                                                            aria-hidden="true"
                                                        />
                                                    ) : (
                                                        <Eye
                                                            size={19}
                                                            aria-hidden="true"
                                                        />
                                                    )}
                                                </button>
                                            </div>
                                            {field_errors.password && (
                                                <p
                                                    id="password_error"
                                                    className="mt-1.5 flex items-start gap-1.5 text-xs leading-5 text-red-700"
                                                >
                                                    <CircleAlert
                                                        aria-hidden="true"
                                                        size={13}
                                                        className="mt-[3px] shrink-0"
                                                    />
                                                    <span>
                                                        {field_errors.password}
                                                    </span>
                                                </p>
                                            )}
                                            <div className="mt-2 text-right">
                                                <Link
                                                    to="/forgot-password"
                                                    className={`${auth_link_style} text-xs sm:text-sm`}
                                                >
                                                    Forgot password?
                                                </Link>
                                            </div>
                                        </div>

                                        <button
                                            type="submit"
                                            disabled={
                                                pending || inactive_account
                                            }
                                            className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] ${inactive_account ? "cursor-not-allowed bg-slate-200 text-slate-600" : "bg-[#0b2238] text-white hover:bg-[#193951] disabled:opacity-75"}`}
                                        >
                                            {pending && (
                                                <LoaderCircle
                                                    aria-hidden="true"
                                                    className="motion-safe:animate-spin"
                                                    size={17}
                                                />
                                            )}
                                            {inactive_account && (
                                                <Lock
                                                    aria-hidden="true"
                                                    size={15}
                                                />
                                            )}
                                            {pending ? "Signing in…" : "Log in"}
                                        </button>
                                    </fieldset>
                                </form>

                                <p className="mt-5 flex items-center gap-1 border-t border-slate-200 pt-4 text-center text-slate-600 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-2 flex-row flex-wrap justify-center text-xs sm:text-sm">
                                    <span>Need an account?</span>
                                    <Link
                                        to="/signup"
                                        className={auth_link_style}
                                    >
                                        Contact your Administrator
                                    </Link>
                                </p>
                            </>
                        )}
                    </AuthPanel>
                </div>
            </div>
        </AuthBackdrop>
    );
}
