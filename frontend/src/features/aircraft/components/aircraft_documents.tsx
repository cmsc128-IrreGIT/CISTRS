import { uniqueReferenceNames } from "../../../shared/utils/reference_option_names";
import useReferenceOptions from "../../../shared/hooks/use_reference_options";
import {
    useContext,
    useEffect,
    useId,
    useState,
    type SubmitEvent,
} from "react";
import { ChevronRight, Download, Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { AuthContext } from "../../auth/hooks/auth_context";
import ErrorState from "../../../shared/components/feedback/error_state";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import DataTable from "../../../shared/components/ui/data_table";
import DetailsList from "../../../shared/components/ui/details_list";
import FormDialog from "../../../shared/components/ui/form_dialog";
import { INVENTORY_FORM_INPUT } from "../../inventory/constants/inventory_form_constants";
import {
    aircraft_document_service,
    document_file_error,
    DOCUMENT_ACCEPT,
    type AircraftDocument,
    type AircraftDocumentInput,
} from "../services/aircraft_document_service";

const document_types = [
    "Certificate of Registration",
    "Certificate of Airworthiness",
    "Maintenance record",
    "Insurance certificate",
    "Other",
];
const date_format = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
});
function format_date(value: string | null) {
    return value ? date_format.format(new Date(value)) : "Not recorded";
}
function format_size(bytes: number) {
    return bytes >= 1024 * 1024
        ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
}
function message_of(error: unknown, fallback: string) {
    return error instanceof Error ? error.message : fallback;
}

type LoadState =
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; rows: AircraftDocument[] };
type Selection =
    | { mode: "create" }
    | { mode: "view" | "edit" | "remove"; record: AircraftDocument };
type Props = { aircraft_id: string; registration: string };

export function AircraftDocuments(props: Props) {
    const can_access =
        useContext(AuthContext)?.user?.features.includes("Aircraft") ?? false;
    if (!can_access)
        return (
            <ErrorState
                title="Access unavailable"
                description="You do not have permission to access aircraft documents."
            />
        );
    return <DocumentWorkspace key={props.aircraft_id} {...props} />;
}

function DocumentWorkspace({ aircraft_id, registration }: Props) {
    const [state, set_state] = useState<LoadState>({ status: "loading" });
    const [attempt, set_attempt] = useState(0);
    const [selection, set_selection] = useState<Selection>();
    useEffect(() => {
        const controller = new AbortController();
        void aircraft_document_service
            .list(aircraft_id, controller.signal)
            .then((rows) => {
                if (!Array.isArray(rows))
                    throw new Error("Invalid document response.");
                if (!controller.signal.aborted)
                    set_state({ status: "ready", rows });
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted)
                    set_state({
                        status: "error",
                        message: message_of(error, "Unable to load documents."),
                    });
            });
        return () => controller.abort();
    }, [aircraft_id, attempt]);

    function refresh() {
        set_selection(undefined);
        set_state({ status: "loading" });
        set_attempt((value) => value + 1);
    }
    const close = () => set_selection(undefined);
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-[#0b2238]">
                    Aircraft documents
                </h2>
                <Button
                    disabled={state.status !== "ready"}
                    onClick={() => set_selection({ mode: "create" })}
                >
                    <Plus size={16} aria-hidden="true" /> Add documents
                </Button>
            </div>
            {state.status === "loading" && (
                <ScreenLoading compact label="Loading aircraft documents..." />
            )}
            {state.status === "error" && (
                <ErrorState
                    title="Unable to load documents"
                    description={state.message}
                    on_retry={refresh}
                />
            )}
            {state.status === "ready" && (
                <DataTable
                    bounded
                    inventory
                    caption="Aircraft documents"
                    rows={state.rows}
                    get_row_key={(row) => row.document_UUID}
                    empty_title="No documents uploaded"
                    empty_description="Add documents associated with this aircraft."
                    columns={[
                        {
                            id: "name",
                            header: "Document name",
                            render: (row) => row.name,
                            cell_class_name: "min-w-44 break-words",
                        },
                        {
                            id: "type",
                            header: "Document type",
                            render: (row) => row.document_type,
                        },
                        {
                            id: "reference",
                            header: "Reference number",
                            render: (row) => row.reference || "Not recorded",
                        },
                        {
                            id: "issued",
                            header: "Date issued",
                            render: (row) => format_date(row.date_issued),
                            cell_class_name: "whitespace-nowrap",
                        },
                        {
                            id: "action",
                            header: "Action",
                            render: (row) => (
                                <Button
                                    variant="ghost"
                                    className="whitespace-nowrap text-link"
                                    aria-label={`View ${row.name}`}
                                    onClick={() =>
                                        set_selection({
                                            mode: "view",
                                            record: row,
                                        })
                                    }
                                >
                                    View details{" "}
                                    <ChevronRight
                                        size={14}
                                        aria-hidden="true"
                                    />
                                </Button>
                            ),
                        },
                    ]}
                />
            )}
            {selection?.mode === "create" && (
                <DocumentForm
                    aircraft_id={aircraft_id}
                    registration={registration}
                    on_close={close}
                    on_saved={refresh}
                />
            )}
            {selection?.mode === "edit" && (
                <DocumentForm
                    key={selection.record.document_UUID}
                    aircraft_id={aircraft_id}
                    registration={registration}
                    record={selection.record}
                    on_close={close}
                    on_saved={refresh}
                />
            )}
            {selection?.mode === "view" && (
                <DocumentDetails
                    aircraft_id={aircraft_id}
                    registration={registration}
                    record={selection.record}
                    on_close={close}
                    on_edit={() =>
                        set_selection({
                            mode: "edit",
                            record: selection.record,
                        })
                    }
                    on_remove={() =>
                        set_selection({
                            mode: "remove",
                            record: selection.record,
                        })
                    }
                />
            )}
            {selection?.mode === "remove" && (
                <RemoveDocument
                    aircraft_id={aircraft_id}
                    record={selection.record}
                    on_close={close}
                    on_removed={refresh}
                />
            )}
        </div>
    );
}

function DocumentDetails({
    aircraft_id,
    registration,
    record,
    on_close,
    on_edit,
    on_remove,
}: Props & {
    record: AircraftDocument;
    on_close: () => void;
    on_edit: () => void;
    on_remove: () => void;
}) {
    const [busy, set_busy] = useState(false);
    const [error, set_error] = useState("");
    async function download() {
        set_busy(true);
        set_error("");
        try {
            await aircraft_document_service.download(aircraft_id, record);
        } catch (cause) {
            set_error(message_of(cause, "Unable to download the document."));
        } finally {
            set_busy(false);
        }
    }
    return (
        <FormDialog
            title="Aircraft document details"
            compact
            is_busy={busy}
            on_close={on_close}
        >
            <div className="space-y-5 p-5">
                <DetailsList
                    entries={[
                        {
                            id: "name",
                            label: "Document name",
                            value: record.name,
                        },
                        {
                            id: "aircraft",
                            label: "Aircraft",
                            value: registration,
                        },
                        {
                            id: "type",
                            label: "Document type",
                            value: record.document_type,
                        },
                        {
                            id: "reference",
                            label: "Reference number",
                            value: record.reference || "Not recorded",
                        },
                        {
                            id: "issued",
                            label: "Date issued",
                            value: format_date(record.date_issued),
                        },
                        {
                            id: "updated",
                            label: "Last updated",
                            value: format_date(record.updated_at),
                        },
                    ]}
                />
                <div className="rounded-lg border border-slate-200 p-3">
                    <p className="text-sm text-slate-500">Uploaded file</p>
                    <p className="break-all text-sm font-medium text-slate-900">
                        {record.original_name}
                    </p>
                    <p className="text-xs text-slate-500">
                        {format_size(record.size_bytes)}
                    </p>
                    <Button
                        variant="secondary"
                        className="mt-3"
                        is_loading={busy}
                        onClick={() => void download()}
                    >
                        <Download size={16} aria-hidden="true" /> Download file
                    </Button>
                </div>
                {error && (
                    <p role="alert" className="text-sm text-red-700">
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-4">
                    <Button
                        variant="secondary"
                        disabled={busy}
                        className="text-red-700!"
                        onClick={on_remove}
                    >
                        <Trash2 size={16} aria-hidden="true" /> Remove
                    </Button>
                    <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={on_edit}
                    >
                        <Pencil size={16} aria-hidden="true" /> Edit details
                    </Button>
                </div>
            </div>
        </FormDialog>
    );
}

function DocumentForm({
    aircraft_id,
    registration,
    record,
    on_close,
    on_saved,
}: Props & {
    record?: AircraftDocument;
    on_close: () => void;
    on_saved: () => void;
}) {
    const type_list_id = useId();
    const managed_document_types = useReferenceOptions("aircraft_document_types");
    const available_document_types = uniqueReferenceNames([...managed_document_types, ...document_types]);
    const [name, set_name] = useState(record?.name ?? "");
    const [document_type, set_document_type] = useState(
        record?.document_type ?? "",
    );
    const [reference, set_reference] = useState(record?.reference ?? "");
    const [date_issued, set_date_issued] = useState(
        record?.date_issued?.slice(0, 10) ?? "",
    );
    const [file, set_file] = useState<File>();
    const [file_error, set_file_error] = useState("");
    const [error, set_error] = useState("");
    const [saving, set_saving] = useState(false);

    async function save(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving || file_error) return;
        if (!name.trim() || !document_type.trim()) {
            set_error("Enter the document name and type.");
            return;
        }
        if (!record && !file) {
            set_file_error("Choose a file to upload.");
            return;
        }
        if (file) {
            const invalid = document_file_error(file);
            if (invalid) {
                set_file_error(invalid);
                return;
            }
        }
        const input: AircraftDocumentInput = {
            name,
            document_type,
            reference,
            date_issued,
        };
        set_saving(true);
        set_error("");
        try {
            if (record)
                await aircraft_document_service.update(
                    aircraft_id,
                    record.document_UUID,
                    input,
                    file,
                );
            else if (file)
                await aircraft_document_service.create(
                    aircraft_id,
                    input,
                    file,
                );
            toast.success(
                record
                    ? "Aircraft document updated"
                    : "Aircraft document added",
                { position: "bottom-right" },
            );
            on_saved();
        } catch (cause) {
            set_error(message_of(cause, "Unable to save the document."));
        } finally {
            set_saving(false);
        }
    }
    return (
        <FormDialog
            title={record ? "Edit document" : "Add documents"}
            compact
            is_busy={saving}
            on_close={on_close}
        >
            <form onSubmit={save} className="space-y-4 p-5">
                <p className="text-sm text-slate-600">
                    Aircraft:{" "}
                    <span className="font-semibold text-[#0b2238]">
                        {registration}
                    </span>
                </p>
                <FormField label="Document name" required>
                    {(props) => (
                        <input
                            {...props}
                            className={INVENTORY_FORM_INPUT}
                            value={name}
                            maxLength={200}
                            placeholder="Enter document name"
                            disabled={saving}
                            onChange={(event) => set_name(event.target.value)}
                        />
                    )}
                </FormField>
                <FormField label="Document type" required>
                    {(props) => (
                        <>
                            <input
                                {...props}
                                list={type_list_id}
                                className={INVENTORY_FORM_INPUT}
                                value={document_type}
                                maxLength={120}
                                placeholder="Select or enter document type"
                                disabled={saving}
                                onChange={(event) =>
                                    set_document_type(event.target.value)
                                }
                            />
                            <datalist id={type_list_id}>
                                {available_document_types.map((type) => (
                                    <option key={type} value={type} />
                                ))}
                            </datalist>
                        </>
                    )}
                </FormField>
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Reference number">
                        {(props) => (
                            <input
                                {...props}
                                className={INVENTORY_FORM_INPUT}
                                value={reference}
                                maxLength={120}
                                placeholder="Enter reference number"
                                disabled={saving}
                                onChange={(event) =>
                                    set_reference(event.target.value)
                                }
                            />
                        )}
                    </FormField>
                    <FormField label="Date issued">
                        {(props) => (
                            <input
                                {...props}
                                type="date"
                                className={INVENTORY_FORM_INPUT}
                                value={date_issued}
                                disabled={saving}
                                onChange={(event) =>
                                    set_date_issued(event.target.value)
                                }
                            />
                        )}
                    </FormField>
                </div>
                {record && (
                    <p className="break-all text-sm text-slate-600">
                        Current file: {record.original_name}
                    </p>
                )}
                <FormField
                    label={record ? "Replace file (optional)" : "File upload"}
                    required={!record}
                    error={file_error || undefined}
                    hint="PDF, JPG or PNG. Maximum file size: 10 MB."
                >
                    {(props) => (
                        <input
                            {...props}
                            type="file"
                            accept={DOCUMENT_ACCEPT}
                            className={`${INVENTORY_FORM_INPUT} file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:font-medium`}
                            disabled={saving}
                            onChange={(event) => {
                                const selected = event.target.files?.[0];
                                set_file(selected);
                                set_file_error(
                                    selected
                                        ? document_file_error(selected)
                                        : "",
                                );
                            }}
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
                        disabled={saving}
                        onClick={on_close}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        is_loading={saving}
                        disabled={Boolean(file_error)}
                    >
                        {record ? "Save changes" : "Add document"}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}

function RemoveDocument({
    aircraft_id,
    record,
    on_close,
    on_removed,
}: {
    aircraft_id: string;
    record: AircraftDocument;
    on_close: () => void;
    on_removed: () => void;
}) {
    const [busy, set_busy] = useState(false);
    const [error, set_error] = useState("");
    async function remove() {
        set_busy(true);
        set_error("");
        try {
            await aircraft_document_service.remove(
                aircraft_id,
                record.document_UUID,
            );
            toast.success("Aircraft document removed", {
                position: "bottom-right",
            });
            on_removed();
        } catch (cause) {
            set_error(message_of(cause, "Unable to remove the document."));
        } finally {
            set_busy(false);
        }
    }
    return (
        <FormDialog
            title="Remove aircraft document?"
            compact
            is_busy={busy}
            on_close={on_close}
        >
            <div className="space-y-4 p-5">
                <p className="text-sm text-slate-700">
                    The document <strong>{record.name}</strong> and its uploaded
                    file will be permanently removed. This action cannot be
                    undone.
                </p>
                {error && (
                    <p role="alert" className="text-sm text-red-700">
                        {error}
                    </p>
                )}
                <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                    <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={on_close}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="danger"
                        is_loading={busy}
                        onClick={() => void remove()}
                    >
                        Remove document
                    </Button>
                </div>
            </div>
        </FormDialog>
    );
}
