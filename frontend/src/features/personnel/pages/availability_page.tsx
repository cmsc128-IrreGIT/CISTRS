import {
    has_availability_access,
    has_availability_management,
} from "../config/availability_access";
import { CalendarDays, RefreshCw } from "lucide-react";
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
import { availability_service } from "../services/personnel_service";
import { availability_statuses } from "../types/availability_types";
import type { AvailabilityValues } from "../types/availability_types";
import { usePersonnelDirectory } from "../hooks/use_personnel_directory";
import { personnel_date } from "../utils/personnel_records";
import { button_styles } from "../../../shared/styles/button_styles";

type RegisterRow = {
    id: string;
    name: string;
    position: string;
    recorded?: { id: string; status: string; date: string; updated_at: string };
};

const filter_style =
    "min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-[#1d4ed8]";
const updated_format = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
});
function availability_columns(
    has_actions: boolean,
): TableColumn<RegisterRow>[] {
    return [
        {
            id: "personnel",
            header: "Personnel",
            render: (row) => row.name,
            cell_class_name: `${has_actions ? "w-[24%]" : "w-[30%]"} !py-3`,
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
            cell_class_name: `${has_actions ? "w-[23%]" : "w-[25%]"} !py-3`,
        },
        {
            id: "period",
            header: "Period",
            render: (row) =>
                row.recorded ? personnel_date(row.recorded.date) : "—",
            cell_class_name: `${has_actions ? "w-[14%]" : "w-[15%]"} !py-3 whitespace-nowrap`,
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
            cell_class_name: `${has_actions ? "w-[23%]" : "w-[30%]"} !py-3 whitespace-nowrap`,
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
    const can_record = has_availability_access(user?.features);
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
    const [status, set_status] = useState("");
    const [is_open, set_is_open] = useState(false);
    const [saving, set_saving] = useState(false);
    const [removing, set_removing] = useState<{
        id: string;
        name: string;
        date: string;
    } | null>(null);
    // Reuse the workspace's authorized staff and availability data.
    const directory = usePersonnelDirectory();
    // The register is personal unless the account can manage availability.
    // The Directory remains shared; non-admin recording uses the personal roster.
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
        rows,
        JSON.stringify([selected_date, position, status]),
    );

    async function save(values: AvailabilityValues) {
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
        <section className="space-y-4" aria-labelledby="page_title">
            <WorkspaceBreadcrumbs
                parents={[{ label: "Personnel", to: "/personnel" }]}
                current="Availability"
            />
            <h1 id="page_title" className="sr-only">
                Personnel availability
            </h1>
            <Card>
                <PersonnelTabs active="availability" />
                <div className="filter-toolbar mb-4 justify-between rounded-lg bg-slate-50 p-3">
                    <div className="flex min-w-[min(100%,28rem)] max-w-3xl flex-[1_1_36rem] flex-wrap items-end gap-2">
                        <label className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700">
                            Date
                            <input
                                type="date"
                                className={filter_style}
                                value={date}
                                onChange={(event) =>
                                    set_date(event.currentTarget.value)
                                }
                            />
                        </label>
                        <label className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700">
                            Position
                            <select
                                className={filter_style}
                                value={position}
                                onChange={(event) =>
                                    set_position(event.currentTarget.value)
                                }
                            >
                                <option value="">All positions</option>
                                {positions.map((option) => (
                                    <option key={option}>{option}</option>
                                ))}
                            </select>
                        </label>
                        <label className="filter-toolbar-field grid gap-1.5 text-sm text-slate-700">
                            Availability
                            <select
                                className={filter_style}
                                value={status}
                                onChange={(event) =>
                                    set_status(event.currentTarget.value)
                                }
                            >
                                <option value="">All statuses</option>
                                {availability_statuses.map((option) => (
                                    <option key={option}>{option}</option>
                                ))}
                            </select>
                        </label>
                    </div>
                    <div className="filter-toolbar-actions shrink-0">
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
                                onClick={() => set_is_open(true)}
                            >
                                <CalendarDays size={16} aria-hidden="true" />{" "}
                                Record availability
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            onClick={refresh}
                            disabled={availLoading || saving}
                            aria-label="Refresh availability"
                        >
                            <RefreshCw
                                size={16}
                                aria-hidden="true"
                                className={availLoading ? "animate-spin" : ""}
                            />
                        </Button>
                    </div>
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
                ) : (
                    <>
                        <h2 className="mb-3 font-semibold text-[#0b2238]">
                            {can_manage
                                ? "Staff availability"
                                : "My availability"}{" "}
                            · {personnel_date(selected_date)}
                        </h2>
                        <DataTable
                            inventory
                            caption="Personnel availability"
                            columns={
                                can_record && can_manage
                                    ? [
                                          ...availability_columns(true),
                                          {
                                              id: "actions",
                                              header: "Actions",
                                              render: ({ recorded, name }) =>
                                                  recorded && (
                                                      <button
                                                          type="button"
                                                          disabled={saving}
                                                          aria-label={`Clear availability for ${name}`}
                                                          className="inline-flex min-h-11 cursor-pointer items-center font-medium text-red-700 underline underline-offset-4 hover:text-red-900 hover:decoration-2 disabled:cursor-not-allowed disabled:opacity-50"
                                                          onClick={() =>
                                                              set_removing({
                                                                  id: recorded.id,
                                                                  name,
                                                                  date: recorded.date,
                                                              })
                                                          }
                                                      >
                                                          Clear availability
                                                      </button>
                                                  ),
                                              cell_class_name:
                                                  "w-[16%] !py-3 whitespace-nowrap",
                                          },
                                      ]
                                    : availability_columns(false)
                            }
                            rows={visible_rows}
                            get_row_key={(row) => row.id}
                            empty_title="No matching personnel"
                        />
                        {rows.length > footer.default_page_size && (
                            <Pagination
                                {...footer}
                                item_label="person"
                                plural_label="people"
                            />
                        )}
                    </>
                )}
            </Card>
            {can_record && is_open && (
                <RecordAvailabilityDialog
                    date={selected_date}
                    people={recordable_people}
                    saving={saving}
                    records={records}
                    on_close={() => set_is_open(false)}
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
