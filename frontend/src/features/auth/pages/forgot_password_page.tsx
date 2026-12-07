import { KeyRound, ShieldAlert, X } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import AuthBackdrop from "../../../shared/components/layouts/auth_backdrop";
import AuthPanel from "../components/auth_panel";
import AdministratorContact from "../components/administrator_contact";

export default function ForgotPasswordPage() {
    const [params] = useSearchParams();
    const restore_access = params.get("reason") === "inactive";
    return (
        <AuthBackdrop brand_to="/login">
            <div className="grid place-items-center px-5 py-8 sm:py-12">
                <AuthPanel labelled_by="page_title">
                    <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                            <span
                                aria-hidden="true"
                                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#eaf0ff] sm:size-11 text-[#1d4ed8]"
                            >
                                {restore_access ? (
                                    <ShieldAlert size={23} />
                                ) : (
                                    <KeyRound size={23} />
                                )}
                            </span>
                            <h1
                                id="page_title"
                                className="min-w-0 text-xl font-bold leading-tight tracking-tight sm:text-2xl"
                            >
                                {restore_access
                                    ? "Restore account access"
                                    : "Forgot your password?"}
                            </h1>
                        </div>
                        <Link
                            to="/login"
                            aria-label="Back to login"
                            title="Back to login"
                            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0b2238] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] motion-reduce:transition-none"
                        >
                            <X aria-hidden="true" size={22} />
                        </Link>
                    </div>
                    <div className="mt-4 space-y-1">
                        <p className="leading-5 text-slate-700 text-[13px] sm:text-sm">
                            {restore_access
                                ? "Contact your administrator to request account reactivation."
                                : "Contact your administrator to request a password reset."}
                        </p>
                        <p className="leading-5 text-slate-500 text-[13px] sm:text-sm">
                            Include your username when reaching out.
                        </p>
                    </div>
                    <AdministratorContact />
                    <p className="mt-4 text-xs leading-5 text-slate-500">
                        Never share your password or verification codes.
                    </p>
                </AuthPanel>
            </div>
        </AuthBackdrop>
    );
}
