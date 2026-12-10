import {
    BookOpen,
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
    { to: "/administration", label: "System Management", icon: ShieldCheck },
    { to: "/settings", label: "Settings", icon: Settings },
    { to: "/help", label: "Help & guides", icon: CircleHelp },
];
