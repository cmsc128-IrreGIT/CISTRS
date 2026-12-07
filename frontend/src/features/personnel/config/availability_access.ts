// PER-01: authenticated active employees receive Availability in their effective
// session features. Keep explicit checks to reject missing/invalid sessions.
export function has_availability_access(features: readonly string[] = []) {
    return features.includes("Availability");
}

export function has_availability_read_access(features: readonly string[] = []) {
    return has_availability_access(features) || features.includes("Personnel");
}

// Do not infer administrator authority from the workspace or the baseline grant.
export function has_availability_management(features: readonly string[] = []) {
    return (
        has_availability_access(features) &&
        features.includes("Personnel") &&
        features.includes("User Accounts")
    );
}
