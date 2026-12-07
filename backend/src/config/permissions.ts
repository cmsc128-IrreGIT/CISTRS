// The single list of feature names used for access control.
// They must match `system_feature.feature_name` in the database exactly.
// Always import from here. Never type a feature name as a loose string in a route.
export const FEATURE = {
    Dashboard: "Dashboard",
    Inventory: "Inventory",
    Aircraft: "Aircraft",
    Maintenance: "Maintenance",
    Logbook: "Logbook",
    Personnel: "Personnel",
    Availability: "Availability",
    Notifications: "Notifications",
    UserAccounts: "User Accounts",
    AuditTrail: "Audit Trail",
    AircraftComplianceManagement: "Aircraft Compliance Management",
} as const;

export type FeatureName = (typeof FEATURE)[keyof typeof FEATURE];

export function canAccessStaffAvailability(
    features: readonly string[],
    position_name: string,
) {
    return (
        canManageStaffAvailability(features) ||
        /\b(pilot|captain|first officer)\b/i.test(position_name)
    );
}

// Staff-wide management is restricted to designated Personnel administrators.
export function canManageStaffAvailability(features: readonly string[]) {
    return [FEATURE.Personnel, FEATURE.UserAccounts].every((feature) =>
        features.includes(feature),
    );
}
