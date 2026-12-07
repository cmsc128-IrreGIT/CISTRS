import StyledSelect from "../../../shared/components/ui/styled_select";
import StyledDatePicker from "../../../shared/components/ui/styled_date_picker";
import {
    has_availability_access,
    has_availability_management,
} from "../config/availability_access";
import {
    CalendarDays,
    RefreshCw,
    Pencil,
    SlidersHorizontal,
} from "lucide-react";
import { useState, useMemo } from "react";
import { Navigate } from "react-router";
import { toast } from "sonner";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import ConfirmDialog from "../../../shared/components/feedback/confirm_dialog";
import DataTable from "../../../shared/components/ui/data_table";
import type { TableColumn } from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import { useAuth } from "../../auth/hooks/auth_context";
import PersonnelTabs from "../components/personnel_tabs";
import PersonnelStatus from "../components/personnel_status";
import RecordAvailabilityDialog from "../components/record_availability_dialog";
import PersonalAvailabilityCalendar from "../components/personal_availability_calendar";
import AvailabilityRegisterNote from "../components/availability_register_note";
import { availability_service } from "../services/personnel_service";
import { availability_statuses } from "../types/availability_types";
import type { AvailabilityValues } from "../types/availability_types";
import { usePersonnelDirectory } from "../hooks/use_personnel_directory";
import { is_pilot_or_captain } from "../../../shared/components/navigation/workspace";
import { personnel_date } from "../utils/personnel_records";
import { button_styles } from "../../../shared/styles/button_styles";

type RegisterRow = {
    id: string;
    name: string;
    position: string;
    recorded?: {
        id: string;
        status: string;
        date: string;
        updated_at: string;
        notes?: string | null;
    };
};

const updated_format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
});
function availability_columns(
    has_actions: boolean,
    name_ascending: boolean,
    on_sort: () => void,
): TableColumn<RegisterRow>[] {
    return [
        {
            id: "personnel",
            header: "Personnel",
            header_content: (
                <button
                    type="button"
                    className="staff-availability-name-sort"
                    aria-label={
                        name_ascending
                            ? "Personnel, sorted A to Z. Sort Z to A"
                            : "Personnel, sorted Z to A. Sort A to Z"
                    }
                    title={
                        name_ascending
                            ? "A-Z (click to reverse)"
                            : "Z-A (click to reverse)"
                    }
                    onClick={on_sort}
                >
                    Personnel{" "}
                    <span
                        aria-hidden="true"
                        className="staff-availability-sort-arrow"
                    >
                        {name_ascending ? "\u2191" : "\u2193"}
                    </span>
                </button>
            ),
            render: (row) => (
                <div className="min-w-0">
                    <div>{row.name}</div>
                </div>
            ),
            cell_class_name: `${has_actions ? "w-[30%]" : "w-[38%]"} !py-3`,
        },
        {
            id: "status",
            header: "Recorded availability",
            render: (row) => (
                <PersonnelStatus
                    availability
                    status={
                        row.recorded?.status as
                            "Available" | "Unavailable" | "Not recorded"
                    }
                />
            ),
            cell_class_name: `${has_actions ? "w-[25%]" : "w-[28%]"} !py-3`,
        },

        {
            id: "updated",
            header: "Last updated",
            render: (row) => {
                const value = Date.parse(row.recorded?.updated_at ?? "");
                return Number.isFinite(value)
                    ? updated_format.format(value)
                    : "—";
            },
            cell_class_name: `${has_actions ? "w-[29%]" : "w-[34%]"} !py-3 whitespace-nowrap`,
        },
    ];
}

function local_today() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 10);
}

export default function AvailabilityPage() {
    const { user } = useAuth();
    const can_manage = has_availability_management(user?.features);
    const can_record = has_availability_access(
        user?.features,
        is_pilot_or_captain(user),
    );
    // The Availability tab is for recording. All other staff can see the
    // current status in the read-only Personnel directory.
    if (!can_record) return <Navigate to="/personnel" replace />;

    return (
        <AvailabilityRegister
            key={user?.account_UUID}
            employee_id={user?.emp_UUID}
            can_manage={can_manage}
            can_record={can_record}
        />
    );
}

function AvailabilityRegister({
    employee_id,
    can_manage,
    can_record,
}: {
    employee_id?: string;
    can_manage: boolean;
    can_record: boolean;
}) {
    const [today] = useState(local_today);
    const [date, set_date] = useState(today);
    const [position, set_position] = useState("");
    const [staff_filters_open, set_staff_filters_open] = useState(false);
    const [staff_name_ascending, set_staff_name_ascending] = useState(true);
    const toggle_staff_name_sort = () =>
        set_staff_name_ascending((ascending) => !ascending);
    const [personal_action_host, set_personal_action_host] =
        useState<HTMLDivElement | null>(null);
    const [status, set_status] = useState("");
    const [is_open, set_is_open] = useState(false);
    const [editing, set_editing] = useState<{
        id: string;
        personnel: string;
        date: string;
    } | null>(null);
    const [saving, set_saving] = useState(false);
    const [removing, set_removing] = useState<{
        id: string;
        name: string;
        date: string;
    } | null>(null);
    // Reuse the workspace's authorized staff and availability data.
    const directory = usePersonnelDirectory();
    // Non-administrators see and record only their own availability.
    const personnel = directory.rows
        .filter(({ id }) => can_manage || id === employee_id)
        .map(({ id, name, position }) => ({
            id,
            name,
            position,
        }));
    const recordable_people = personnel.filter(
        ({ id }) => can_manage || id === employee_id,
    );
    const records = directory.availability_records;
    const availLoading = directory.availability_loading;
    const availError = directory.availability_error;
    const refresh = directory.refresh_availability;
    const selected_date = date || today;
    async function remove_record() {
        if (!can_manage || !removing || saving) return;
        const { id } = removing;
        set_removing(null);
        set_saving(true);
        try {
            await availability_service.delete(id);
            refresh();
            toast.success("Availability record deleted", {
                position: "bottom-right",
            });
        } catch (cause) {
            toast.error(
                cause instanceof Error
                    ? cause.message
                    : "Could not delete availability.",
            );
        } finally {
            set_saving(false);
        }
    }
    const daily_records = useMemo(
        () =>
            new Map(
                records
                    .filter((row) => row.date === selected_date)
                    .map((row) => [row.personnel, row]),
            ),
        [records, selected_date],
    );
    const positions = [
        ...new Set(personnel.map((row) => row.position).filter(Boolean)),
    ].sort();
    const rows = personnel
        .map(({ id, name, position }) => ({
            id,
            name,
            position,
            recorded: daily_records.get(id),
        }))
        .filter(
            (row) =>
                (!position || row.position === position) &&
                (!status ||
                    (row.recorded?.status || "Not recorded") === status),
        );
    const { visible_rows, footer } = useTablePagination(
        [...rows].sort((a, b) => {
            const comparison =
                a.name.localeCompare(b.name, undefined, {
                    sensitivity: "base",
                }) || a.id.localeCompare(b.id);
            return staff_name_ascending ? comparison : -comparison;
        }),
        JSON.stringify([selected_date, position, status, staff_name_ascending]),
    );
    async function save(values: AvailabilityValues) {
        if (values.end_date !== undefined) {
            if (saving) return;
            if (
                can_manage ||
                editing ||
                !employee_id ||
                values.personnel !== employee_id ||
                !recordable_people.some(({ id }) => id === employee_id)
            ) {
                toast.error(
                    "Date ranges can only be recorded for your own availability.",
                );
                return;
            }
            if (
                values.status !== "Available" &&
                values.status !== "Unavailable"
            ) {
                toast.error("Select Available or Unavailable.");
                return;
            }
            set_saving(true);
            try {
                const result = await availability_service.save_range({
                    emp_UUID: employee_id,
                    date: values.date,
                    end_date: values.end_date,
                    status: values.status,
                    notes: values.notes,
                });
                await refresh();
                set_date(values.date);
                set_is_open(false);
                set_editing(null);
                toast.success(
                    `${result.count} ${result.count === 1 ? "date" : "dates"} recorded`,
                    { position: "bottom-right" },
                );
            } catch (error) {
                refresh();
                toast.error(
                    error instanceof Error
                        ? error.message
                        : "Failed to record availability range",
                );
            } finally {
                set_saving(false);
            }
            return;
        }
        if (
            !can_manage &&
            (values.personnel !== employee_id || values.date !== selected_date)
        ) {
            toast.error("Select the date in My availability before recording.");
            return;
        }
        if (
            editing &&
            (values.personnel !== editing.personnel ||
                values.date !== editing.date)
        ) {
            toast.error("The employee and date cannot be changed.");
            return;
        }
        if (
            saving ||
            !can_record ||
            !recordable_people.some(({ id }) => id === values.personnel)
        )
            return;
        if (values.status === "Not recorded") {
            toast.error("Choose Available or Unavailable.");
            return;
        }
        set_saving(true);
        try {
            // Read the exact employee and date immediately before saving.
            const matching = await availability_service.list({
                emp_UUID: values.personnel,
                from: values.date,
                to: values.date,
                limit: 1,
            });
            const existing = matching.items.find(
                (row) =>
                    row.emp_UUID === values.personnel &&
                    row.date === values.date,
            );
            if (editing && existing?.availability_UUID !== editing.id) {
                throw new Error(
                    "This availability record has changed or been removed. Close the dialog and refresh the register.",
                );
            }
            if (!editing && existing) {
                refresh();
                throw new Error(
                    "Availability is already recorded for this employee and date. Close the dialog and use Change availability.",
                );
            }
            const saveStatus = values.status;
            if (existing) {
                await availability_service.update(existing.availability_UUID, {
                    status: saveStatus,
                    notes: values.notes,
                });
            } else {
                await availability_service.save({
                    emp_UUID: values.personnel,
                    date: values.date,
                    status: saveStatus,
                    notes: values.notes,
                });
            }
            refresh();
            set_date(values.date);
            if (status && status !== values.status) set_status("");
            if (
                position &&
                personnel.find(({ id }) => id === values.personnel)
                    ?.position !== position
            )
                set_position("");
            set_is_open(false);
            set_editing(null);
            toast.success("Availability updated", { position: "bottom-right" });
        } catch (err) {
            toast.error(
                err instanceof Error
                    ? err.message
                    : "Failed to save availability",
            );
        } finally {
            set_saving(false);
        }
    }

    return (
        <section
            className="space-y-4 personnel-mobile-page"
            aria-labelledby="page_title"
        >
            <WorkspaceBreadcrumbs
                parents={[{ label: "Personnel", to: "/personnel" }]}
                current="Availability"
            />
            <h1 id="page_title" className="sr-only">
                Personnel availability
            </h1>
            <Card>
                <div
                    className={
                        can_manage
                            ? "staff-availability-header"
                            : "personal-availability-header"
                    }
                >
                    <PersonnelTabs active="availability" />
                    {!can_manage && (
                        <div
                            className="personal-availability-action-host"
                            ref={set_personal_action_host}
                        />
                    )}

                    {can_manage && (
                        <div
                            className="staff-availability-filters staff-availability-simple-filters"
                            data-expanded={staff_filters_open}
                        >
                            <div className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700">
                                <label htmlFor="staff-date-filter">Date</label>
                                <StyledDatePicker
                                    id="staff-date-filter"
                                    value={date}
                                    on_change={set_date}
                                    className="min-h-11 rounded-lg"
                                />
                            </div>
                            <button
                                type="button"
                                className="staff-availability-filter-toggle"
                                aria-label={
                                    position || status
                                        ? `Filters (${Number(Boolean(position)) + Number(Boolean(status))} active)`
                                        : "Filters"
                                }
                                aria-expanded={staff_filters_open}
                                aria-controls="staff-secondary-filters"
                                onClick={() =>
                                    set_staff_filters_open((open) => !open)
                                }
                                data-active={Boolean(position || status)}
                            >
                                <SlidersHorizontal
                                    size={16}
                                    aria-hidden="true"
                                />
                                <span className="staff-filter-toggle-label">
                                    Filters
                                </span>
                                {(position || status) && (
                                    <span
                                        className="staff-filter-count"
                                        aria-hidden="true"
                                    >
                                        {Number(Boolean(position)) +
                                            Number(Boolean(status))}
                                    </span>
                                )}
                            </button>
                            <div
                                className="staff-availability-secondary-filters"
                                id="staff-secondary-filters"
                            >
                                <div className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700">
                                    <label htmlFor="staff-position-filter">
                                        Position
                                    </label>
                                    <StyledSelect
                                        id="staff-position-filter"
                                        value={position}
                                        on_change={set_position}
                                        options={[
                                            {
                                                value: "",
                                                label: "All positions",
                                            },
                                            ...positions,
                                        ]}
                                        className="min-h-11 rounded-lg"
                                    />
                                </div>
                                <div className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700">
                                    <label htmlFor="staff-status-filter">
                                        Availability
                                    </label>
                                    <StyledSelect
                                        id="staff-status-filter"
                                        value={status}
                                        on_change={set_status}
                                        options={[
                                            {
                                                value: "",
                                                label: "All statuses",
                                            },
                                            ...availability_statuses,
                                        ]}
                                        className="min-h-11 rounded-lg"
                                    />
                                </div>
                                {(position || status) && (
                                    <button
                                        type="button"
                                        className="staff-availability-clear-filters"
                                        onClick={() => {
                                            set_position("");
                                            set_status("");
                                            document
                                                .getElementById(
                                                    "staff-position-filter",
                                                )
                                                ?.focus();
                                        }}
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                            <div className="staff-availability-refresh">
                                <Button
                                    variant="ghost"
                                    onClick={refresh}
                                    disabled={availLoading || saving}
                                    aria-label="Refresh availability"
                                >
                                    <RefreshCw
                                        size={16}
                                        aria-hidden="true"
                                        className={
                                            availLoading ? "animate-spin" : ""
                                        }
                                    />
                                </Button>
                            </div>
                        </div>
                    )}
                    {can_manage && (
                        <div className="staff-availability-header-actions">
                            {can_record && (
                                <Button
                                    className={button_styles("primary")}
                                    disabled={
                                        !recordable_people.length ||
                                        availLoading ||
                                        Boolean(availError) ||
                                        directory.loading ||
                                        Boolean(directory.error) ||
                                        saving
                                    }
                                    onClick={() => {
                                        set_editing(null);
                                        set_is_open(true);
                                    }}
                                >
                                    <CalendarDays
                                        size={16}
                                        aria-hidden="true"
                                    />{" "}
                                    Record availability
                                </Button>
                            )}
                        </div>
                    )}
                </div>
                {directory.error ? (
                    <p role="alert" className="text-sm text-red-700">
                        Personnel options are unavailable.{" "}
                        <Button variant="ghost" onClick={directory.reload}>
                            Retry
                        </Button>
                    </p>
                ) : directory.loading || availLoading ? (
                    <ScreenLoading label="Loading personnel…" />
                ) : availError ? (
                    <p role="alert" className="text-sm text-red-700">
                        Failed to load availability: {availError}
                        <Button
                            variant="ghost"
                            onClick={refresh}
                            className="ml-2"
                        >
                            Retry
                        </Button>
                    </p>
                ) : can_manage ? (
                    <>
                        <h2 className="sr-only">
                            {can_manage
                                ? "Staff availability"
                                : "My availability"}
                        </h2>
                        <DataTable
                            inventory
                            caption="Personnel availability"
                            render_row_footer={(row) =>
                                row.recorded?.notes?.trim() ? (
                                    <AvailabilityRegisterNote
                                        key={JSON.stringify([
                                            row.recorded.id,
                                            row.recorded.notes,
                                        ])}
                                        notes={row.recorded.notes}
                                        name={row.name}
                                    />
                                ) : null
                            }
                            mobile_cards
                            columns={
                                can_record
                                    ? [
                                          ...availability_columns(
                                              true,
                                              staff_name_ascending,
                                              toggle_staff_name_sort,
                                          ),
                                          {
                                              id: "actions",
                                              header: "Actions",
                                              render: ({
                                                  id,
                                                  recorded,
                                                  name,
                                              }) =>
                                                  recorded &&
                                                  (can_manage ||
                                                      id === employee_id) && (
                                                      <div className="availability-simple-actions flex flex-wrap items-center justify-end gap-x-3 gap-y-0">
                                                          <button
                                                              type="button"
                                                              disabled={saving}
                                                              aria-label={`Change availability for ${name}`}
                                                              className="availability-simple-change inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded text-sm font-medium text-[#1d4ed8] underline underline-offset-4 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-50"
                                                              onClick={() => {
                                                                  set_editing({
                                                                      id: recorded.id,
                                                                      personnel:
                                                                          id,
                                                                      date: recorded.date,
                                                                  });
                                                                  set_is_open(
                                                                      true,
                                                                  );
                                                              }}
                                                          >
                                                              <Pencil
                                                                  size={14}
                                                                  className="shrink-0"
                                                                  aria-hidden="true"
                                                              />{" "}
                                                              Change
                                                          </button>
                                                          {can_manage && (
                                                              <button
                                                                  type="button"
                                                                  disabled={
                                                                      saving
                                                                  }
                                                                  aria-label={`Clear availability for ${name}`}
                                                                  className="availability-simple-clear inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded text-sm font-medium text-red-700 underline underline-offset-4 hover:text-red-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                                                                  onClick={() =>
                                                                      set_removing(
                                                                          {
                                                                              id: recorded.id,
                                                                              name,
                                                                              date: recorded.date,
                                                                          },
                                                                      )
                                                                  }
                                                              >
                                                                  Clear
                                                              </button>
                                                          )}
                                                      </div>
                                                  ),
                                              cell_class_name: "w-[16%] !py-3",
                                          },
                                      ]
                                    : availability_columns(
                                          false,
                                          staff_name_ascending,
                                          toggle_staff_name_sort,
                                      )
                            }
                            rows={visible_rows}
                            get_row_key={(row) => row.id}
                            empty_title="No matching personnel"
                        />
                        {rows.length > footer.default_page_size && (
                            <Pagination
                                personnel_layout
                                {...footer}
                                item_label="person"
                                plural_label="people"
                            />
                        )}
                    </>
                ) : (
                    <PersonalAvailabilityCalendar
                        action_host={personal_action_host}
                        person={recordable_people[0]}
                        records={records}
                        selected_date={selected_date}
                        today={local_today()}
                        saving={saving}
                        on_select={set_date}

                        on_record={() => {
                            if (
                                saving ||
                                !recordable_people.length ||
                                daily_records.has(employee_id ?? "")
                            )
                                return;
                            set_editing(null);
                            set_is_open(true);
                        }}
                        on_change={(record) => {
                            if (
                                saving ||
                                !employee_id ||
                                record.personnel !== employee_id
                            )
                                return;
                            set_editing({
                                id: record.id,
                                personnel: record.personnel,
                                date: record.date,
                            });
                            set_is_open(true);
                        }}
                    />
                )}
            </Card>
            {can_record && is_open && (
                <RecordAvailabilityDialog
                    date={editing?.date ?? selected_date}
                    people={
                        editing
                            ? recordable_people.filter(
                                  ({ id }) => id === editing.personnel,
                              )
                            : recordable_people
                    }
                    editing={Boolean(editing)}
                    fixed_date={!can_manage}
                    create_only
                    saving={saving}
                    records={records}
                    on_close={() => {
                        set_is_open(false);
                        set_editing(null);
                    }}
                    on_save={save}
                />
            )}
            {can_manage && removing && (
                <ConfirmDialog
                    is_open
                    title="Clear availability"
                    message={`Clear availability record for ${removing.name} on ${personnel_date(removing.date)}?`}
                    confirm_text="Clear"
                    on_confirm={() => void remove_record()}
                    on_cancel={() => set_removing(null)}
                />
            )}
        </section>
    );
}
