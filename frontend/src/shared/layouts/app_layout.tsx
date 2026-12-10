import useDisplayContrast from "../hooks/use_display_contrast";
import { useResolvedDisplayTheme } from "../hooks/use_display_theme";
import "../styles/workspace_theme.css";
import { Suspense } from "react";
import { Outlet, useLocation, useMatch } from "react-router";
import { administration_path_active } from "../components/navigation/administration";
import ScreenLoading from "../components/feedback/screen_loading";
import AppHeader from "../components/header/app_header";
import MobileNavbar from "../components/navigation/mobile_navbar";
import ScrollToTop from "../components/navigation/scroll_to_top";
import Sidebar from "../components/navigation/sidebar";
import { useSidebarPosition } from "../hooks/use_sidebar_preference";
import { WORKSPACE_CONTENT_WIDTH } from "../styles/layout_styles";

export default function AppLayout() {
    const display_contrast = useDisplayContrast();
    const display_theme = useResolvedDisplayTheme();
    const sidebar_position = useSidebarPosition();
    const is_dashboard = Boolean(useMatch("/dashboard"));
    const is_inventory = Boolean(useMatch("/inventory/*"));
    const is_aircraft = Boolean(useMatch("/aircraft/*"));
    const is_maintenance = Boolean(useMatch("/maintenance/*"));
    const is_logbook = Boolean(useMatch("/logbook/*"));
    const print_report = Boolean(useMatch("/logbook/report"));
    const is_personnel = Boolean(useMatch("/personnel/*"));
    const is_administration = administration_path_active(
        useLocation().pathname,
    );
    const is_notifications = Boolean(useMatch("/notifications/*"));
    const is_profile = Boolean(useMatch("/profile"));
    const is_settings = Boolean(useMatch("/settings"));
    const is_help = Boolean(useMatch("/help"));
    const aligned_workspace =
        is_dashboard ||
        is_inventory ||
        is_aircraft ||
        is_maintenance ||
        is_logbook ||
        is_personnel ||
        is_administration ||
        is_profile ||
        is_settings ||
        is_notifications ||
        is_help;
    const workspace_background = aligned_workspace;
    const content_width = aligned_workspace
        ? WORKSPACE_CONTENT_WIDTH
        : "mx-auto w-full max-w-[1440px] px-4 md:px-6 xl:px-8";
    const report_print_style = print_report
        ? "print:block print:min-h-0 print:bg-white print:bg-none print:[&>aside]:hidden print:[&>nav]:hidden print:[&>div>header]:hidden"
        : "";
    return (
        <div
            data-display-contrast={display_contrast}
            data-display-theme={display_theme}
            className={`grid min-h-dvh grid-cols-[minmax(0,1fr)] ${sidebar_position === "right" ? "md:grid-cols-[minmax(0,1fr)_auto]" : "md:grid-cols-[auto_minmax(0,1fr)]"} ${workspace_background ? "bg-linear-to-br from-[#e8edf3] via-[#edf1f5] to-[#e2e8f0]" : "bg-[#e8edf3]"} ${report_print_style}`}
        >
            <a
                href="#main_content"
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-white focus:p-3"
            >
                Skip to content
            </a>

            <Sidebar />

            <div
                className={`@container/workspace min-w-0 md:row-start-1 ${sidebar_position === "right" ? "md:col-start-1" : "md:col-start-2"} ${print_report ? "print:col-start-1" : ""}`}
            >
                <AppHeader />

                <main
                    id="main_content"
                    tabIndex={-1}
                    className={`${content_width} pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-5 ${workspace_background ? "md:pt-8" : "md:pt-5"} ${print_report ? "print:max-w-none print:p-0" : ""}`}
                >
                    <Suspense fallback={<ScreenLoading />}>
                        <Outlet />
                    </Suspense>
                </main>
            </div>

            <MobileNavbar />
            <ScrollToTop sidebar_position={sidebar_position} />
        </div>
    );
}
