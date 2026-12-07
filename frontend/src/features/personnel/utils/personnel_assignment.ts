export const new_department_option = "__new_department__";

export type AssignmentOverrides = {
    department?: boolean;
    personnel_category_UUID?: boolean;
};

type PositionDefaults = {
    default_department?: string | null;
    default_personnel_category_UUID?: string | null;
};

export function assignment_defaults(
    defaults: PositionDefaults | undefined,
    overrides: AssignmentOverrides,
    editing: boolean,
    current: { department: string; personnel_category_UUID: string },
) {
    return {
        ...(!overrides.department && (!editing || !current.department)
            ? { department: defaults?.default_department ?? "" }
            : {}),
        ...(!overrides.personnel_category_UUID &&
        (!editing || !current.personnel_category_UUID)
            ? {
                  personnel_category_UUID:
                      defaults?.default_personnel_category_UUID ?? "",
              }
            : {}),
    };
}

export function department_options(names: string[], current: string) {
    const values = new Map<string, string>();
    for (const name of names) {
        const key = name.trim().replace(/\s+/g, " ").toLowerCase();
        if (key && !values.has(key)) values.set(key, name);
    }
    // Preserve the exact saved value when editing a legacy record.
    if (current.trim())
        values.set(current.trim().replace(/\s+/g, " ").toLowerCase(), current);
    return [...values.values()].sort((a, b) => a.localeCompare(b));
}
