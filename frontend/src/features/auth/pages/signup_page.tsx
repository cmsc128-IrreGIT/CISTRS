import { UserRoundPlus, X } from "lucide-react";
import { Link } from "react-router";
import AuthBackdrop from "../../../shared/components/layouts/auth_backdrop";
import AuthPanel from "../components/auth_panel";
import AdministratorContact from "../components/administrator_contact";

export default function SignupPage() {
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
                                <UserRoundPlus size={23} />
                            </span>
                            <h1
                                id="page_title"
                                className="min-w-0 text-xl font-bold leading-tight tracking-tight sm:text-2xl"
                            >
                                Request an account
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
                            Contact your administrator to request access to
                            CISTRS.
                        </p>
                        <p className="leading-5 text-slate-500 text-[13px] sm:text-sm">
                            Include your name and work role.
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
