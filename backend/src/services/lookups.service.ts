import { prisma } from "../lib/prisma.js";
import { listAircraftStatuses } from "./aircraft.service.js";
import { listPositions } from "./user.service.js";
import {
    merge_department_names,
    position_assignment_defaults,
} from "./personnel/department.js";

// =============================================================================
// Lookups: every dropdown list the forms need, in one call
//   GET /api/lookups
//   Operational lookups exclude disabled values; Settings uses admin-only lists.
//   Every list is sorted by name.
//   suppliers and manufacturers are organizations (organization_UUID).
// =============================================================================

export async function listLookups() {
    const [
        flight_types,
        flight_statuses,
        delay_categories,
        bases,
        employment_statuses,
        personnel_categories,
        positions,
        aircraft_types,
        aircraft_statuses,
        suppliers,
        manufacturers,
        department_catalog,
    ] = await Promise.all([
        prisma.flightType.findMany({
            where: { is_active: true },
            orderBy: { type_name: "asc" },
            select: {
                flight_type_UUID: true,
                type_name: true,
                description: true,
            },
        }),
        prisma.flightStatus.findMany({
            where: { is_active: true },
            orderBy: { status_name: "asc" },
            select: {
                flight_status_UUID: true,
                status_name: true,
                description: true,
            },
        }),
        prisma.delayCategory.findMany({
            where: { is_active: true },
            orderBy: { category_name: "asc" },
            select: {
                delay_category_UUID: true,
                category_name: true,
                description: true,
            },
        }),
        prisma.base.findMany({
            where: { base_status: "Active" },
            orderBy: { base_name: "asc" },
            select: { base_UUID: true, base_name: true, base_location: true },
        }),
        prisma.employmentStatus.findMany({
            orderBy: { status_name: "asc" },
            select: {
                emp_status_UUID: true,
                status_name: true,
                description: true,
            },
        }),
        prisma.personnelCategory.findMany({
            where: { is_active: true },
            orderBy: { category_name: "asc" },
            select: {
                personnel_category_UUID: true,
                category_name: true,
                description: true,
            },
        }),
        listPositions(),
        prisma.aircraftType.findMany({
            where: { is_active: true },
            orderBy: { type_name: "asc" },
            select: {
                aircraft_type_UUID: true,
                type_name: true,
                description: true,
            },
        }),
        listAircraftStatuses(),
        listSuppliers(),
        listManufacturers(),
        prisma.referenceOption.findMany({
            where: { catalog: "departments", is_active: true },
            orderBy: { normalized: "asc" },
            select: { name: true },
        }),
    ]);
    const departments = merge_department_names(
        department_catalog.map((row) => row.name),
        [],
    );

    return {
        flight_types,
        flight_statuses,
        delay_categories,
        bases,
        employment_statuses,
        personnel_categories,
        departments,
        positions: positions.map((position) => {
            const defaults = position_assignment_defaults(
                position.position_name,
            );
            return {
                ...position,
                default_department:
                    defaults && departments.includes(defaults[0])
                        ? defaults[0]
                        : null,
                default_personnel_category_UUID:
                    personnel_categories.find(
                        (category) => category.category_name === defaults?.[1],
                    )?.personnel_category_UUID ?? null,
            };
        }),
        aircraft_types,
        aircraft_statuses,
        suppliers,
        manufacturers,
    };
}

// Suppliers and manufacturers are roles on an organization; the dropdown shows the
// organization, so the id is organization_UUID (the same id the admin POST returns).
const organizationName = {
    organization: {
        select: { organization_name: true, organization_location: true },
    },
} as const;

async function listSuppliers() {
    const rows = await prisma.supplier.findMany({
        where: { is_active: true },
        select: { organization_UUID: true, ...organizationName },
    });
    return flattenOrganizations(rows);
}

async function listManufacturers() {
    const rows = await prisma.manufacturer.findMany({
        where: { is_active: true },
        select: { organization_UUID: true, ...organizationName },
    });
    return flattenOrganizations(rows);
}

function flattenOrganizations(
    rows: {
        organization_UUID: string;
        organization: {
            organization_name: string;
            organization_location: string;
        };
    }[],
) {
    return rows
        .map((row) => ({
            organization_UUID: row.organization_UUID,
            organization_name: row.organization.organization_name,
            organization_location: row.organization.organization_location,
        }))
        .sort((a, b) => a.organization_name.localeCompare(b.organization_name));
}
