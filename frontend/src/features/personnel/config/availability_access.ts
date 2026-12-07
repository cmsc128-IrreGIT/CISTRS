// Availability is a baseline session grant; role and admin features determine
// who may actually read or record availability.
export function has_availability_access(
    features: readonly string[] = [],
    pilot = false,
) {
    return pilot || has_availability_management(features);
}

export function has_availability_read_access(
    features: readonly string[] = [],
    pilot = false,
) {
    return has_availability_access(features, pilot);
}

// Do not infer administrator authority from the workspace or baseline grants.
export function has_availability_management(features: readonly string[] = []) {
    return features.includes("Personnel") && features.includes("User Accounts");
}
