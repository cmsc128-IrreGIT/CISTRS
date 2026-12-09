import { ChevronDown, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import type { DetailEntry } from "../../../shared/components/ui/details_list";
import StatusBadge from "../../../shared/components/ui/status_badge";
import type { LogbookEmployee } from "../types/logbook_types";
import LogbookStatusBadge from "./logbook_status_badge";
import { button_styles } from "../../../shared/styles/button_styles";
import type { LogbookEntry } from "../types/logbook_types";
import {
    employee_name,
    entry_date,
    entry_time,
} from "../utils/logbook_entries";
import LogbookFuelDialog from "./logbook_fuel_dialog";

// CISTRS: logbook detail groups.
// CISTRS: compact responsive logbook detail layout.
const detail_grid_classes = {
    1: "grid-cols-1",
    2: "grid-cols-1 @min-[26rem]/workspace:grid-cols-2",
    3: "grid-cols-1 @min-[26rem]/workspace:grid-cols-2 @min-[48rem]/workspace:grid-cols-3",
    4: "grid-cols-1 @min-[26rem]/workspace:grid-cols-2 @min-[50rem]/workspace:grid-cols-4",
    6: "grid-cols-1 @min-[26rem]/workspace:grid-cols-2 @min-[48rem]/workspace:grid-cols-3 @min-[72rem]/workspace:grid-cols-6",
} as const;
function LogbookDetailGroup({
    title,
    entries,
    fuel = false,
    columns = 2,
}: {
    title: string;
    entries: DetailEntry[];
    fuel?: boolean;
    columns?: keyof typeof detail_grid_classes;
}) {
    return (
        <section aria-label={title} className="min-w-0">
            <h3 className="mb-2.5 text-sm font-semibold text-[#0b2238]">
                {title}
            </h3>
            <dl
                className={`grid min-w-0 gap-x-5 gap-y-3 ${detail_grid_classes[columns]}`}
            >
                {entries.map(({ id, label, value }) => (
                    <div
                        key={id}
                        className={
                            fuel
                                ? "min-w-0 rounded-md bg-slate-50 p-3"
                                : "min-w-0"
                        }
                    >
                        <dt className="text-sm text-slate-600">{label}</dt>
                        <dd
                            className={`mt-1 wrap-anywhere ${value === "Not recorded" ? "text-sm font-normal text-slate-600" : "font-medium text-[#0b2238]"}`}
                        >
                            {value}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
function LogbookEmployeeValue({
    employee,
}: {
    employee?: LogbookEmployee | null;
}) {
    if (!employee)
        return (
            <span className="text-sm font-normal text-slate-600">
                Not recorded
            </span>
        );
    return (
        <>
            <span>{employee_name(employee)}</span>
            <span className="block text-xs font-normal text-slate-600">
                {employee.emp_number}
            </span>
        </>
    );
}
function LogbookQAValue({ status }: { status?: string | null }) {
    if (!status?.trim())
        return (
            <span className="text-sm font-normal text-slate-600">
                Not recorded
            </span>
        );
    return (
        <StatusBadge
            tone={
                status.trim().toLowerCase() === "approved"
                    ? "success"
                    : "neutral"
            }
        >
            {status}
        </StatusBadge>
    );
}

export default function LogbookDetails({ entry }: { entry: LogbookEntry }) {
    const [fuel_editor, set_fuel_editor] = useState<{
        transaction?: LogbookEntry["fuel_transactions"][number];
    } | null>(null);
    const { visible_rows: fuel_rows, footer: fuel_footer } = useTablePagination(
        entry.fuel_transactions,
        entry.sector_UUID,
    );
    return (
        <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                        <h2 className="wrap-anywhere text-lg font-semibold text-[#0b2238]">
                            {entry.route}
                        </h2>
                        <LogbookStatusBadge
                            status={entry.flight_status.status_name}
                        />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                        {entry.aircraft.registration} ·{" "}
                        {entry_date(entry.flight_date)}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        to={`/logbook/${entry.sector_UUID}/edit`}
                        className={button_styles("secondary")}
                    >
                        <Pencil size={16} aria-hidden="true" /> Edit entry
                    </Link>
                </div>
            </div>
            <section
                aria-label="Flight summary"
                className="rounded-lg border border-slate-200 bg-slate-100 p-4"
            >
                <div className="grid min-w-0 gap-y-4 @min-[68rem]/workspace:grid-cols-4">
                    <div className="min-w-0 @min-[68rem]/workspace:col-span-4">
                        <LogbookDetailGroup
                            title="Flight information"
                            columns={4}
                            entries={[
                                {
                                    id: "type",
                                    label: "Flight type",
                                    value: entry.flight_type.type_name,
                                },
                                {
                                    id: "day_night",
                                    label: "Day / night",
                                    value: entry.day_night ?? "Not recorded",
                                },
                                {
                                    id: "flight_time",
                                    label: "Flight time",
                                    value:
                                        entry.flight_time === null
                                            ? "Not recorded"
                                            : `${entry.flight_time} h`,
                                },
                                {
                                    id: "pax",
                                    label: "Passengers",
                                    value: entry.pax_count,
                                },
                            ]}
                        />
                    </div>
                    <div className="min-w-0 border-t border-slate-200 pt-4 @min-[68rem]/workspace:col-span-3 @min-[68rem]/workspace:pr-5">
                        <LogbookDetailGroup
                            title="Flight crew"
                            columns={3}
                            entries={[
                                {
                                    id: "pic",
                                    label: "Pilot in command",
                                    value: (
                                        <LogbookEmployeeValue
                                            employee={entry.pic}
                                        />
                                    ),
                                },
                                {
                                    id: "sic",
                                    label: "Second in command",
                                    value: (
                                        <LogbookEmployeeValue
                                            employee={entry.sic}
                                        />
                                    ),
                                },
                                {
                                    id: "observer",
                                    label: "Observer",
                                    value: (
                                        <LogbookEmployeeValue
                                            employee={entry.observer}
                                        />
                                    ),
                                },
                            ]}
                        />
                    </div>
                    <div className="min-w-0 border-t border-slate-200 pt-4 @min-[68rem]/workspace:border-l @min-[68rem]/workspace:pl-5">
                        <LogbookDetailGroup
                            title="Record information"
                            columns={1}
                            entries={[
                                {
                                    id: "entered_by",
                                    label: "Entered by",
                                    value: (
                                        <LogbookEmployeeValue
                                            employee={entry.entered_by}
                                        />
                                    ),
                                },
                            ]}
                        />
                    </div>
                </div>
            </section>
            <details className="group mt-3 rounded-lg border border-slate-200 bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg p-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#1d4ed8] [&::-webkit-details-marker]:hidden">
                    Additional Flight Information{" "}
                    <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className="transition-transform group-open:rotate-180"
                    />
                </summary>
                <div className="border-t border-slate-200 p-4">
                    <div className="grid min-w-0 gap-4">
                        <LogbookDetailGroup
                            title="Flight timings"
                            columns={6}
                            entries={[
                                ...(
                                    [
                                        "std",
                                        "sta",
                                        "off_block",
                                        "airborne",
                                        "touchdown",
                                        "on_block",
                                    ] as const
                                ).map((key) => ({
                                    id: key,
                                    label: key
                                        .replaceAll("_", " ")
                                        .toUpperCase(),
                                    value:
                                        entry_time(entry[key]) ===
                                        "Not recorded"
                                            ? "Not recorded"
                                            : `${entry_time(entry[key])} UTC`,
                                })),
                            ]}
                        />
                        <div className="min-w-0 border-t border-slate-200 pt-4">
                            <LogbookDetailGroup
                                title="Fuel consumption"
                                columns={3}
                                fuel
                                entries={[
                                    {
                                        id: "fuel_dep",
                                        label: "Fuel at departure",
                                        value:
                                            entry.fuel_departure === null
                                                ? "Not recorded"
                                                : `${entry.fuel_departure} ${entry.fuel_unit ?? ""}`.trim(),
                                    },
                                    {
                                        id: "fuel_arr",
                                        label: "Fuel at arrival",
                                        value:
                                            entry.fuel_arrival === null
                                                ? "Not recorded"
                                                : `${entry.fuel_arrival} ${entry.fuel_unit ?? ""}`.trim(),
                                    },
                                    {
                                        id: "fuel_used",
                                        label: "Fuel used",
                                        value:
                                            entry.fuel_used === null
                                                ? "Not recorded"
                                                : `${entry.fuel_used} ${entry.fuel_unit ?? ""}`.trim(),
                                    },
                                ]}
                            />
                        </div>
                        <div className="min-w-0 border-t border-slate-200 pt-4">
                            <LogbookDetailGroup
                                title="Delay and quality assurance"
                                columns={3}
                                entries={[
                                    {
                                        id: "delay",
                                        label: "Delay category",
                                        value:
                                            entry.delay_category
                                                ?.category_name ??
                                            "Not recorded",
                                    },
                                    {
                                        id: "cause",
                                        label: "Delay cause",
                                        value:
                                            entry.delay_cause ?? "Not recorded",
                                    },
                                    {
                                        id: "qa",
                                        label: "QA check status",
                                        value: (
                                            <LogbookQAValue
                                                status={entry.qa_check_status}
                                            />
                                        ),
                                    },
                                ]}
                            />
                        </div>
                    </div>
                </div>
            </details>
            <div className="mt-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#0b2238]">
                        Fuel Transactions
                    </h3>
                    <Button
                        variant="secondary"
                        onClick={() => set_fuel_editor({})}
                    >
                        <Plus size={15} aria-hidden="true" /> Add transaction
                    </Button>
                </div>
                <DataTable
                    inventory
                    caption="Fuel transactions"
                    rows={fuel_rows}
                    get_row_key={(row) => row.fuel_transaction_UUID}
                    empty_title="No fuel transactions recorded"
                    columns={[
                        {
                            cell_class_name: "min-w-[8rem] whitespace-nowrap",
                            id: "date",
                            header: "Date",
                            render: (row) => entry_date(row.transaction_date),
                        },
                        {
                            cell_class_name: "min-w-[7rem]",
                            id: "type",
                            header: "Type",
                            render: (row) => row.transaction_type,
                        },
                        {
                            cell_class_name: "min-w-[6.5rem] whitespace-nowrap",
                            id: "quantity",
                            header: "Quantity",
                            render: (row) => `${row.quantity_gal} gal`,
                        },
                        {
                            cell_class_name: "min-w-[9rem]",
                            id: "recipient",
                            header: "Issued to",
                            render: (row) => employee_name(row.issued_to),
                        },
                        {
                            cell_class_name: "min-w-[9rem]",
                            id: "recorder",
                            header: "Recorded by",
                            render: (row) => employee_name(row.recorded_by),
                        },
                        {
                            cell_class_name: "min-w-[14rem] wrap-anywhere",
                            id: "remarks",
                            header: "Remarks",
                            render: (row) => row.remarks || "Not recorded",
                        },
                        {
                            cell_class_name: "whitespace-nowrap",
                            id: "action",
                            header: "Action",
                            render: (row) => (
                                <Button
                                    variant="ghost"
                                    className="text-link"
                                    onClick={() =>
                                        set_fuel_editor({ transaction: row })
                                    }
                                >
                                    Edit
                                </Button>
                            ),
                        },
                    ]}
                />
                <Pagination {...fuel_footer} item_label="transaction" />
            </div>
            {fuel_editor && (
                <LogbookFuelDialog
                    transaction_types={entry.fuel_transactions.map(
                        (row) => row.transaction_type,
                    )}
                    sector_UUID={entry.sector_UUID}
                    flight_date={entry.flight_date}
                    transaction={fuel_editor.transaction}
                    on_close={() => set_fuel_editor(null)}
                    on_saved={() => {
                        set_fuel_editor(null);
                        toast.success("Fuel transaction saved", {
                            position: "top-right",
                        });
                    }}
                />
            )}
        </Card>
    );
}
