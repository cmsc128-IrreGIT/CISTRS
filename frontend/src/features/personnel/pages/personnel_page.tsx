import ViewDetailsLabel from "../../../shared/components/ui/view_details_label";
import { personnel_profile_path } from "../utils/personnel_routes";
import StyledSelect from "../../../shared/components/ui/styled_select";
import { Plus, SlidersHorizontal } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { Link, Navigate, Outlet, useSearchParams } from "react-router";
import SearchInput from "../../../shared/components/forms/search_input";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import type { TableColumn } from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import useRecordHighlight from "../../../shared/hooks/use_record_highlight";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import { button_styles } from "../../../shared/styles/button_styles";
import PersonnelTabs from "../components/personnel_tabs";
import PersonnelStatus from "../components/personnel_status";
import { usePersonnelDirectory } from "../hooks/use_personnel_directory";
import type { PersonnelRecord } from "../types/personnel_types";
import { personnel_options } from "../utils/personnel_records";

export default function PersonnelPage() {
    const directory = usePersonnelDirectory();
    const highlight = useRecordHighlight();
    const { rows, availability, can_manage } = directory;
    const [params] = useSearchParams();
    const [search, set_search] = useState("");
    const [department, set_department] = useState("");
    const [position, set_position] = useState("");
    const [directory_filters_open, set_directory_filters_open] =
        useState(false);
    const directory_cta_anchor = useRef<HTMLDivElement>(null);
    const [directory_tablet_cta, set_directory_tablet_cta] = useState(false);
    useEffect(() => {
        const workspace = directory_cta_anchor.current?.closest(
            ".personnel-mobile-page",
        );
        if (!workspace || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(([entry]) => {
            if (!entry) return;
            const width = entry.contentRect.width;
            set_directory_tablet_cta(width >= 544 && width < 832);
        });
        observer.observe(workspace);
        return () => observer.disconnect();
    }, []);

    const [name_sort, set_name_sort] = useState<"asc" | "desc">("asc");
    const term = search.trim().toLowerCase();
    const filtered = rows.filter(
        (row) =>
            (!department ||
                row.department.trim().toLowerCase() ===
                    department.trim().toLowerCase()) &&
            (!position ||
                row.position.trim().toLowerCase() ===
                    position.trim().toLowerCase()) &&
            [
                row.name,
                row.employee_number,
                row.position,
                row.department,
                row.category,
            ].some((value) => value.toLowerCase().includes(term)),
    );
    const collator = new Intl.Collator("en", {
        sensitivity: "base",
        numeric: true,
    });
    filtered.sort((first, second) => {
        const by_name =
            collator.compare(
                first.employee?.l_name?.trim() || first.name,
                second.employee?.l_name?.trim() || second.name,
            ) ||
            collator.compare(first.name, second.name) ||
            collator.compare(first.employee_number, second.employee_number) ||
            first.id.localeCompare(second.id);
        return name_sort === "asc" ? by_name : -by_name;
    });
    const employee_matches = (row: PersonnelRecord) =>
        row.id === highlight?.id ||
        row.employee_number.trim().toUpperCase() === highlight?.id;
    const target_row_index = highlight
        ? filtered.findIndex(employee_matches)
        : -1;
    const highlight_row =
        highlight && target_row_index >= 0
            ? { id: filtered[target_row_index].id, ref: highlight.ref }
            : undefined;
    const { visible_rows, footer } = useTablePagination(
        filtered,
        JSON.stringify([term, department, position, name_sort]),
        undefined,
        target_row_index,
    );

    const columns: TableColumn<PersonnelRecord>[] = [
        {
            id: "name",
            header: "Name / employee ID",
            header_content: (
                <button
                    type="button"
                    aria-label={`Sort by last name (${name_sort === "asc" ? "A to Z" : "Z to A"})`}
                    title={`Sort by last name: ${name_sort === "asc" ? "Z to A" : "A to Z"}`}
                    className="inline-flex items-center gap-1.5 rounded text-left font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                    onClick={() =>
                        set_name_sort((current) =>
                            current === "asc" ? "desc" : "asc",
                        )
                    }
                >
                    Name / employee ID
                    <span
                        className="directory-name-sort-arrow"
                        aria-hidden="true"
                    >
                        {name_sort === "asc" ? "\u2191" : "\u2193"}
                    </span>
                </button>
            ),
            render: (row) => (
                <>
                    <p className="font-semibold">
                        {row.name}
                        {row.id === directory.employee_id && (
                            <span className="ml-1 text-xs font-medium text-slate-600">
                                (You)
                            </span>
                        )}
                    </p>
                    <p className="text-xs font-medium text-slate-600">
                        {row.employee_number}
                    </p>
                </>
            ),
        },
        {
            id: "position",
            header: "Position",
            render: (row) => row.position || "Not recorded",
        },
        {
            id: "department",
            header: "Department",
            render: (row) => row.department || "Not recorded",
        },
        {
            id: "availability",
            header: "Availability",
            render: (row) => (
                <PersonnelStatus
                    availability
                    status={
                        directory.availability_error
                            ? "Unavailable to load"
                            : directory.availability_loading
                              ? "Loading…"
                              : availability.get(row.id)?.status
                    }
                />
            ),
        },
        {
            id: "action",
            header: "Action",
            render: (row: PersonnelRecord) => (
                <Link
                    to={personnel_profile_path(row, directory)}
                    aria-label={`View ${row.name}`}
                    className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-link"
                >
                    <ViewDetailsLabel />
                </Link>
            ),
        },
    ];

    if (params.get("tab") === "availability")
        return (
            <Navigate
                to={
                    directory.can_view_availability
                        ? "/personnel/availability"
                        : "/personnel"
                }
                replace
            />
        );

    const directory_add_action = (
        <Link to="/personnel/new" className={button_styles("primary")}>
            <Plus size={16} aria-hidden="true" /> Add personnel
        </Link>
    );
    return (
        <section
            aria-labelledby="page_title"
            className="space-y-4 personnel-mobile-page"
        >
            <WorkspaceBreadcrumbs current="Personnel" />
            <h1 id="page_title" className="sr-only">
                Personnel
            </h1>
            <Card>
                <div
                    ref={directory_cta_anchor}
                    className="directory-tablet-cta-header"
                    data-tablet-cta={can_manage && directory_tablet_cta}
                >
                    <PersonnelTabs
                        active="directory"
                        availability_visible={directory.can_view_availability}
                    />
                    {can_manage && directory_tablet_cta && (
                        <div className="directory-tablet-cta-action">
                            {directory_add_action}
                        </div>
                    )}
                </div>
                {directory.availability_error && (
                    <p role="alert" className="mb-3 text-sm text-red-700">
                        Failed to load availability:{" "}
                        {directory.availability_error}{" "}
                        <Button
                            variant="ghost"
                            onClick={directory.refresh_availability}
                        >
                            Retry availability
                        </Button>
                    </p>
                )}
                <div
                    className="filter-toolbar mb-4 rounded-lg bg-slate-50 p-3 directory-compact-filters"
                    data-expanded={directory_filters_open}
                    data-tablet-admin-cta={can_manage && directory_tablet_cta}
                >
                    <div className="filter-toolbar-search grid gap-1.5">
                        <p
                            aria-hidden="true"
                            className="text-sm text-slate-700"
                        >
                            Search personnel
                        </p>
                        <SearchInput
                            label="Search personnel"
                            value={search}
                            on_change={set_search}
                            placeholder="Name or employee ID"
                        />
                    </div>
                    <button
                        type="button"
                        className="directory-filter-toggle"
                        aria-label={
                            department || position
                                ? `Filters (${Number(Boolean(department)) + Number(Boolean(position))} active)`
                                : "Filters"
                        }
                        aria-expanded={directory_filters_open}
                        aria-controls="directory-department-field directory-position-field"
                        data-active={Boolean(department || position)}
                        title="Filters"
                        onClick={() =>
                            set_directory_filters_open((open) => !open)
                        }
                    >
                        <SlidersHorizontal size={16} aria-hidden="true" />
                        {(department || position) && (
                            <span
                                className="directory-filter-count"
                                aria-hidden="true"
                            >
                                {Number(Boolean(department)) +
                                    Number(Boolean(position))}
                            </span>
                        )}
                    </button>
                    <div
                        className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700"
                        id="directory-department-field"
                    >
                        <label htmlFor="personnel-department-filter">
                            Department
                        </label>
                        <StyledSelect
                            id="personnel-department-filter"
                            value={department}
                            on_change={set_department}
                            options={[
                                { value: "", label: "All departments" },
                                ...personnel_options(rows, "department"),
                            ]}
                            className="min-h-11 rounded-lg"
                        />
                    </div>
                    <div
                        className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700"
                        id="directory-position-field"
                    >
                        <label htmlFor="personnel-position-filter">
                            Position
                        </label>
                        <StyledSelect
                            id="personnel-position-filter"
                            value={position}
                            on_change={set_position}
                            options={[
                                { value: "", label: "All positions" },
                                ...personnel_options(rows, "position"),
                            ]}
                            className="min-h-11 rounded-lg"
                        />
                    </div>
                    <div className="filter-toolbar-actions">
                        {(term || department || position) && (
                            <Button
                                variant="ghost"
                                onClick={() => {
                                    set_search("");
                                    set_department("");
                                    set_position("");
                                }}
                            >
                                Clear filters
                            </Button>
                        )}
                        {can_manage &&
                            !directory_tablet_cta &&
                            directory_add_action}
                    </div>
                </div>
                {highlight && !rows.some(employee_matches) && (
                    <p role="status" className="mb-3 text-sm text-slate-600">
                        The employee linked from this notification is
                        unavailable.
                    </p>
                )}
                <DataTable
                    inventory
                    caption="Personnel directory"
                    mobile_cards
                    columns={columns.filter(
                        (column) =>
                            directory.can_read_availability ||
                            column.id !== "availability",
                    )}
                    rows={visible_rows}
                    get_row_key={(row) => row.id}
                    highlight_row={highlight_row}
                    empty_title={
                        rows.length
                            ? "No matching personnel"
                            : "No personnel records"
                    }
                />
                {filtered.length > footer.default_page_size && (
                    <Pagination
                        personnel_layout
                        {...footer}
                        item_label="person"
                        plural_label="people"
                    />
                )}
            </Card>
            <Outlet context={directory} />
        </section>
    );
}
