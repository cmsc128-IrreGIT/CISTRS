import FormSelect from "../../../shared/components/ui/form_select";
import {
    useContext,
    useEffect,
    useId,
    useRef,
    useState,
    type SubmitEvent,
} from "react";
import { Plus, ChevronRight, Info } from "lucide-react";
import { toast } from "sonner";
import { AuthContext } from "../../auth/hooks/auth_context";
import ErrorState from "../../../shared/components/feedback/error_state";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import DataTable from "../../../shared/components/ui/data_table";
import type { TableColumn } from "../../../shared/components/ui/data_table";
import DetailsList from "../../../shared/components/ui/details_list";
import FormDialog from "../../../shared/components/ui/form_dialog";
import StatusBadge from "../../../shared/components/ui/status_badge";
import { INVENTORY_FORM_INPUT } from "../../inventory/constants/inventory_form_constants";
import { aircraft_compliance_service } from "../services/aircraft_compliance_service";
import type {
    ComplianceRecord,
    ComplianceRequirement,
} from "../services/aircraft_compliance_service";

const requirements: { id: ComplianceRequirement; name: string }[] = [
    { id: "Registration", name: "Certificate of Registration" },
    { id: "Airworthiness", name: "Certificate of Airworthiness" },
];

function requirement_name(id: ComplianceRequirement) {
    return requirements.find((item) => item.id === id)?.name ?? id;
}

function format_date(value: string | null) {
    return value
        ? new Intl.DateTimeFormat("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
              timeZone: "UTC",
          }).format(new Date(`${value}T00:00:00Z`))
        : "\u2014";
}

type ComplianceRow = (typeof requirements)[number] & {
    record?: ComplianceRecord;
};

type DialogSelection =
    | { mode: "create" }
    | { mode: "view"; record: ComplianceRecord }
    | { mode: "edit"; record: ComplianceRecord };

function ComplianceStatusBadge({ record }: { record?: ComplianceRecord }) {
    return (
        <StatusBadge
            tone={
                record?.status === "Current"
                    ? "success"
                    : record?.status === "Expired"
                      ? "danger"
                      : "neutral"
            }
        >
            {record?.status ?? "Not recorded"}
        </StatusBadge>
    );
}

function ExpiryStatusHeader() {
    const id = useId();
    return (
        <span className="relative inline-flex items-center gap-1 group/expiry">
            Expiry status
            <button
                type="button"
                aria-label="About expiry status"
                aria-describedby={id}
                className="inline-flex size-6 items-center justify-center rounded hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                onClick={(event) => event.currentTarget.focus()}
                onKeyDown={(event) => {
                    if (event.key === "Escape") event.currentTarget.blur();
                }}
            >
                <Info size={14} aria-hidden="true" />
            </button>
            <span
                id={id}
                role="tooltip"
                className="invisible absolute top-full left-0 z-20 w-56 rounded-md bg-[#0b2238] p-3 text-xs font-normal whitespace-normal text-white shadow-md group-hover/expiry:visible group-focus-within/expiry:visible"
            >
                Expiry status reflects the recorded certificate dates, not the
                aircraft's airworthiness.
            </span>
        </span>
    );
}

export function AircraftCompliance({ aircraft_id }: { aircraft_id: string }) {
    const features = useContext(AuthContext)?.user?.features ?? [];
    const can_manage =
        features.includes("Aircraft") &&
        features.includes("Aircraft Compliance Management");
    const [records, set_records] = useState<ComplianceRecord[]>([]);
    const [loading, set_loading] = useState(true);
    const [error, set_error] = useState("");
    const [attempt, set_attempt] = useState(0);
    const [dialog, set_dialog] = useState<DialogSelection | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        void aircraft_compliance_service
            .list(aircraft_id, controller.signal)
            .then((rows) => {
                if (!controller.signal.aborted) set_records(rows);
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) {
                    set_error(
                        cause instanceof Error
                            ? cause.message
                            : "Could not load compliance records.",
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) set_loading(false);
            });
        return () => controller.abort();
    }, [aircraft_id, attempt]);

    const rows: ComplianceRow[] = requirements.map((item) => ({
        ...item,
        record: records.find((record) => record.requirement === item.id),
    }));
    const available = requirements.filter(
        (item) => !records.some((record) => record.requirement === item.id),
    );

    const columns: TableColumn<ComplianceRow>[] = [
        {
            id: "requirement",
            header: "Requirement",
            render: (row) => row.name,
        },
        {
            id: "issued",
            header: "Date issued",
            render: (row) =>
                row.record ? format_date(row.record.date_issued) : "\u2014",
        },
        {
            id: "expiry",
            header: "Expiry date",
            render: (row) =>
                row.record ? format_date(row.record.expiry_date) : "\u2014",
        },
        {
            id: "status",
            header: "Expiry status",
            header_content: <ExpiryStatusHeader />,
            render: (row) => <ComplianceStatusBadge record={row.record} />,
        },
        {
            id: "action",
            header: "Action",
            render: (row) => {
                const record = row.record;
                return record ? (
                    <Button
                        variant="ghost"
                        className="whitespace-nowrap text-[#0b2238]! underline underline-offset-4"
                        onClick={() => set_dialog({ mode: "view", record })}
                        aria-label={`View record: ${row.name}`}
                    >
                        View record
                        <ChevronRight size={14} aria-hidden="true" />
                    </Button>
                ) : (
                    "\u2014"
                );
            },
        },
    ];

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-[#0b2238]">
                    Aircraft compliance
                </h2>
                {can_manage && (
                    <Button
                        disabled={
                            loading || Boolean(error) || available.length === 0
                        }
                        onClick={() => set_dialog({ mode: "create" })}
                    >
                        <Plus size={16} aria-hidden="true" /> Add record
                    </Button>
                )}
            </div>
            {loading ? (
                <ScreenLoading label="Loading compliance records..." compact />
            ) : error ? (
                <ErrorState
                    description={error}
                    on_retry={() => {
                        set_loading(true);
                        set_error("");
                        set_attempt((value) => value + 1);
                    }}
                />
            ) : (
                <DataTable
                    bounded
                    inventory
                    caption="Aircraft compliance"
                    rows={rows}
                    get_row_key={(row) => row.id}
                    columns={columns}
                />
            )}
            {dialog?.mode === "view" && (
                <ComplianceDetailsDialog
                    record={dialog.record}
                    can_manage={can_manage}
                    on_close={() => set_dialog(null)}
                    on_edit={() => {
                        if (can_manage) {
                            set_dialog({ mode: "edit", record: dialog.record });
                        }
                    }}
                />
            )}
            {can_manage && dialog && dialog.mode !== "view" && (
                <ComplianceDialog
                    aircraft_id={aircraft_id}
                    record={dialog.mode === "edit" ? dialog.record : undefined}
                    available={available}
                    on_close={() =>
                        set_dialog(
                            dialog.mode === "edit"
                                ? { mode: "view", record: dialog.record }
                                : null,
                        )
                    }
                    on_saved={(saved) => {
                        set_records((current) => [
                            ...current.filter(
                                (row) =>
                                    row.compliance_UUID !==
                                    saved.compliance_UUID,
                            ),
                            saved,
                        ]);
                        set_dialog(
                            dialog.mode === "edit"
                                ? { mode: "view", record: saved }
                                : null,
                        );
                    }}
                />
            )}
        </div>
    );
}

function ComplianceDetailsDialog({
    record,
    can_manage,
    on_close,
    on_edit,
}: {
    record: ComplianceRecord;
    can_manage: boolean;
    on_close: () => void;
    on_edit: () => void;
}) {
    return (
        <FormDialog
            title="Compliance record details"
            compact
            close_label="Close record"
            on_close={on_close}
        >
            <div className="space-y-5 p-5">
                <DetailsList
                    entries={[
                        {
                            id: "requirement",
                            label: "Requirement",
                            value: requirement_name(record.requirement),
                        },
                        {
                            id: "status",
                            label: "Expiry status",
                            value: <ComplianceStatusBadge record={record} />,
                        },
                        {
                            id: "issued",
                            label: "Date issued",
                            value: format_date(record.date_issued),
                        },
                        {
                            id: "expiry",
                            label: "Expiry date",
                            value: format_date(record.expiry_date),
                        },
                    ]}
                />
                <dl>
                    <dt className="text-sm text-slate-500">Remarks</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words font-medium text-slate-900">
                        {record.remarks || "No remarks recorded"}
                    </dd>
                </dl>
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                    <Button variant="secondary" onClick={on_close}>
                        Close
                    </Button>
                    {can_manage && (
                        <Button onClick={on_edit}>Edit details</Button>
                    )}
                </div>
            </div>
        </FormDialog>
    );
}

function ComplianceDialog({
    aircraft_id,
    record,
    available,
    on_close,
    on_saved,
}: {
    aircraft_id: string;
    record?: ComplianceRecord;
    available: typeof requirements;
    on_close: () => void;
    on_saved: (record: ComplianceRecord) => void;
}) {
    const [requirement, set_requirement] = useState<ComplianceRequirement | "">(
        record?.requirement ?? available[0]?.id ?? "",
    );
    const [date_issued, set_date_issued] = useState(record?.date_issued ?? "");
    const [expiry_date, set_expiry_date] = useState(record?.expiry_date ?? "");
    const [remarks, set_remarks] = useState(record?.remarks ?? "");
    const [error, set_error] = useState("");
    const [saving, set_saving] = useState(false);
    const pending = useRef(false);
    const today = new Date().toISOString().slice(0, 10);

    async function save(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending.current) return;
        set_error("");
        if (!requirement || !date_issued || date_issued > today) {
            set_error("Select a requirement and enter a valid date issued.");
            return;
        }
        if (expiry_date && expiry_date < date_issued) {
            set_error("Expiry date cannot be before the date issued.");
            return;
        }
        pending.current = true;
        set_saving(true);
        try {
            const values = {
                date_issued,
                expiry_date: expiry_date || null,
                remarks: remarks.trim() || null,
            };
            const saved = record
                ? await aircraft_compliance_service.update(
                      aircraft_id,
                      record.compliance_UUID,
                      values,
                  )
                : await aircraft_compliance_service.create(aircraft_id, {
                      ...values,
                      requirement,
                  });
            toast.success(
                record
                    ? "Compliance record updated"
                    : "Compliance record added",
                { position: "top-right" },
            );
            on_saved(saved);
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not save compliance record. Please try again.",
            );
        } finally {
            pending.current = false;
            set_saving(false);
        }
    }

    return (
        <FormDialog
            title={record ? "Edit compliance record" : "Add compliance record"}
            compact
            is_busy={saving}
            on_close={on_close}
        >
            <form onSubmit={save} className="space-y-4 p-5">
                <FormField label="Requirement" required>
                    {(props) =>
                        record ? (
                            <input
                                {...props}
                                className={INVENTORY_FORM_INPUT}
                                value={requirement_name(record.requirement)}
                                readOnly
                            />
                        ) : (
                            <FormSelect
                                {...props}
                                className={INVENTORY_FORM_INPUT}
                                value={requirement}
                                onChange={(event) =>
                                    set_requirement(
                                        event.target.value as
                                            ComplianceRequirement | "",
                                    )
                                }
                                disabled={saving}
                            >
                                <option value="" disabled>
                                    Select requirement
                                </option>
                                {available.map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.name}
                                    </option>
                                ))}
                            </FormSelect>
                        )
                    }
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Date issued" required>
                        {(props) => (
                            <input
                                {...props}
                                type="date"
                                className={INVENTORY_FORM_INPUT}
                                value={date_issued}
                                max={today}
                                onChange={(event) =>
                                    set_date_issued(event.target.value)
                                }
                                disabled={saving}
                            />
                        )}
                    </FormField>
                    <FormField
                        label="Expiry date"
                        hint="Leave blank if not recorded."
                    >
                        {(props) => (
                            <input
                                {...props}
                                type="date"
                                className={INVENTORY_FORM_INPUT}
                                value={expiry_date}
                                min={date_issued || undefined}
                                onChange={(event) =>
                                    set_expiry_date(event.target.value)
                                }
                                disabled={saving}
                            />
                        )}
                    </FormField>
                </div>
                <FormField label="Remarks">
                    {(props) => (
                        <textarea
                            {...props}
                            className={INVENTORY_FORM_INPUT}
                            rows={3}
                            maxLength={1000}
                            value={remarks}
                            onChange={(event) =>
                                set_remarks(event.target.value)
                            }
                            placeholder="Enter supporting information (optional)"
                            disabled={saving}
                        />
                    )}
                </FormField>
                {error && (
                    <p role="alert" className="text-sm text-red-700">
                        {error}
                    </p>
                )}
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                    <Button
                        variant="secondary"
                        onClick={on_close}
                        disabled={saving}
                    >
                        Cancel
                    </Button>
                    <Button type="submit" is_loading={saving}>
                        {record ? "Save changes" : "Add record"}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}
