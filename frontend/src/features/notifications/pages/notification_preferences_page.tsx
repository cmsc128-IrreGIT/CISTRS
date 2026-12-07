import { Navigate } from "react-router";

// Preserve existing bookmarks and entry points while centralizing Settings.
export default function NotificationPreferencesPage() {
    return <Navigate to="/settings?tab=notifications" replace />;
}
