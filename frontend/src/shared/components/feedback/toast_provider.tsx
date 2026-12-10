import { Toaster } from "sonner";
import { useResolvedDisplayTheme } from "../../hooks/use_display_theme";

export default function ToastProvider() {
    const theme = useResolvedDisplayTheme();
    return (
        <Toaster
            theme={theme}
            position="top-right"
            richColors
            closeButton
            duration={4000}
        />
    );
}
