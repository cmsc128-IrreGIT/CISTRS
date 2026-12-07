import { Link, useLocation } from "react-router";
import { useAuth } from "../../features/auth/hooks/auth_context";
import AuthBackdrop from "../components/layouts/auth_backdrop";
import { button_styles } from "../styles/button_styles";

export default function AccessErrorPage({
    forbidden = false,
}: {
    forbidden?: boolean;
}) {
    const { user, loading, error, retry } = useAuth();
    const location = useLocation();
    const ready = !loading && !error;
    const destination = user ? "/dashboard" : "/login";
    const from_settings =
        forbidden && user && location.state?.source === "reference-data";

    return (
        <AuthBackdrop brand_to={ready ? destination : undefined}>
            <div className="grid place-items-center px-5 py-8 sm:py-12">
                <section
                    aria-labelledby="page_title"
                    className="w-full max-w-xl rounded-2xl border border-white/60 bg-white px-6 py-9 text-center text-[#0b2238] shadow-2xl shadow-[#071724]/40 sm:px-10 sm:py-11"
                >
                    <p className="text-6xl leading-none font-bold tabular-nums sm:text-7xl">
                        {forbidden ? "403" : "404"}
                    </p>
                    <h1 id="page_title" className="mt-4 text-2xl font-bold">
                        {forbidden ? "Access restricted" : "Page not found"}
                    </h1>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
                        {forbidden
                            ? "Your account does not have access to this page. Contact your administrator if you need access for your duties."
                            : "This address does not match a page. Check the address and try again."}
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                        {loading ? (
                            <p role="status" className="text-sm text-slate-600">
                                Checking your session…
                            </p>
                        ) : error ? (
                            <button
                                type="button"
                                onClick={retry}
                                className={button_styles("secondary")}
                            >
                                Retry connection
                            </button>
                        ) : (
                            <>
                                <Link
                                    to={destination}
                                    replace
                                    className={button_styles(
                                        "primary",
                                        "bg-[#0b2238]! hover:bg-[#193951]!",
                                    )}
                                >
                                    {user
                                        ? "Go to dashboard"
                                        : "Return to sign in"}
                                </Link>
                                {from_settings && (
                                    <Link
                                        to="/settings?tab=account"
                                        replace
                                        className={button_styles("secondary")}
                                    >
                                        Back to Settings
                                    </Link>
                                )}
                            </>
                        )}
                    </div>
                </section>
            </div>
        </AuthBackdrop>
    );
}
