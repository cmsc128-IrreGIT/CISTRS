import {
    BookOpen,
    ClipboardCheck,
    CircleHelp,
    LayoutDashboard,
    Package,
    Plane,
    Settings,
    ShieldCheck,
    Users,
    Wrench,
} from "lucide-react";

export const navigation_items = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/inventory", label: "Inventory", icon: Package },
    { to: "/aircraft", label: "Aircraft", icon: Plane },
    { to: "/maintenance", label: "Maintenance", icon: Wrench },
    { to: "/logbook", label: "Logbook", icon: BookOpen },
    { to: "/personnel", label: "Personnel", icon: Users },
    { to: "/users", label: "User Accounts", icon: ShieldCheck },
    { to: "/audit", label: "Audit Trail", icon: ClipboardCheck },
    { to: "/settings", label: "Settings", icon: Settings },
    { to: "/help", label: "Help & guides", icon: CircleHelp },
];
