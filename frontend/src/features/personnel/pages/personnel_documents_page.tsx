import {
    find_personnel_route_record,
    personnel_profile_path,
} from "../utils/personnel_routes";
import WorkspaceTabs from "../../../shared/components/navigation/workspace_tabs";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";
import {
    Link,
    Navigate,
    useNavigate,
    useParams,
    useSearchParams,
} from "react-router";
import { toast } from "sonner";
import {
    API_BASE_URL,
    api_fetch,
    api,
    type PersonalDocument,
} from "../../../shared/api/client";
import EmptyState from "../../../shared/components/feedback/empty_state";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import ConfirmDialog from "../../../shared/components/feedback/confirm_dialog";
import DataTable from "../../../shared/components/ui/data_table";
import StatusBadge from "../../../shared/components/ui/status_badge";
import { workspace_tab_style } from "../../../shared/styles/tab_styles";
import PersonnelDocumentDialog from "../components/personnel_document_dialog";
import PersonnelRecordEditDialog, {
    type PersonnelRecordEdit,
} from "../components/edit_record_dialog";
import { document_tabs } from "../config/personnel_document_config";
import { usePersonnelDirectory } from "../hooks/use_personnel_directory";
import type {
    PersonnelDocumentDraft,
    PersonnelDocument,
} from "../types/personnel_types";
import {
    document_validity,
    license_document,
} from "../utils/personnel_documents";
import { personnel_date } from "../utils/personnel_records";
import {
    documents_service,
    licenses_service,
} from "../services/personnel_service";

interface DocumentRow extends PersonnelDocument {
    personnel_id: string;
    id: string; // document_UUID
    renewal_status?: string;
    license_id?: string;
    remarks?: string | null;
}

const uploaded_file_prefix = "/api/personnel/documents/file/";
const preview_types = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/gif",
    "text/plain",
]);

async function viewUploadedFile(file_path: string, owned_endpoint?: string) {
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
        toast.error("Allow pop-ups to view the document.");
        return;
    }
    tab.opener = null;

    try {
        const filename = decodeURIComponent(
            file_path.slice(uploaded_file_prefix.length),
        );
        if (
            !filename ||
            /[\\/]/.test(filename) ||
            filename === "." ||
            filename === ".."
        ) {
            throw new Error("The uploaded file address is invalid.");
        }
        const response = await api_fetch(
            `${API_BASE_URL}${owned_endpoint ?? `/personnel/documents/file/${encodeURIComponent(filename)}`}`,
        );
        if (!response.ok) {
            throw new Error(
                response.status === 404
                    ? "The uploaded file could not be found."
                    : "Could not open the uploaded file.",
            );
        }

        const file = await response.blob();
        if (tab.closed) return;
        const can_preview = preview_types.has(file.type.split(";")[0]);
        const url = URL.createObjectURL(
            can_preview
                ? file
                : file.slice(0, file.size, "application/octet-stream"),
        );
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        if (can_preview) {
            tab.location.replace(url);
        } else {
            const link = document.createElement("a");
            link.href = url;
            link.download = filename;
            link.click();
            tab.close();
        }
    } catch (error) {
        tab.close();
        toast.error(
            error instanceof Error
                ? error.message
                : "Could not open the uploaded file.",
        );
    }
}

export default function PersonnelDocumentsPage() {
    const directory = usePersonnelDirectory();
    const { personnel_id } = useParams();
    const person = find_personnel_route_record(
        directory.rows,
        personnel_id,
        directory.employee_id,
    );

    if (
        person &&
        !directory.can_manage &&
        directory.full_access &&
        person.id === directory.employee_id
    ) {
        return (
            <Navigate
                replace
                to={`${personnel_profile_path(person, directory)}?tab=documents`}
            />
        );
    }
    if (!directory.can_manage) return <Navigate to="/403" replace />;

    if (!directory.full_access) return <Navigate to="/403" replace />;

    if (!person) {
        return (
            <section className="space-y-4">
                <WorkspaceBreadcrumbs
                    parents={[{ label: "Personnel", to: "/personnel" }]}
                    current="Personnel documents"
                />
                <Card>
                    <EmptyState
                        title="Personnel record not found"
                        action={
                            <Link className="text-link" to="/personnel">
                                Return to personnel
                            </Link>
                        }
                    />
                </Card>
            </section>
        );
    }

    return (
        <PersonnelDocuments
            key={person.id}
            person={person}
            directory={directory}
        />
    );
}

export function OwnPersonnelDocuments({
    person,
    directory,
}: {
    person: ReturnType<typeof usePersonnelDirectory>["rows"][number];
    directory: ReturnType<typeof usePersonnelDirectory>;
}) {
    if (
        directory.can_manage ||
        !directory.full_access ||
        person.id !== directory.employee_id
    )
        return null;
    return (
        <PersonnelDocuments
            key={person.id}
            person={person}
            directory={directory}
            embedded
        />
    );
}

function PersonnelDocuments({
    person,
    directory,
    embedded = false,
}: {
    person: ReturnType<typeof usePersonnelDirectory>["rows"][number];
    directory: ReturnType<typeof usePersonnelDirectory>;
    embedded?: boolean;
}) {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [is_open, set_is_open] = useState(false);
    const [edit, set_edit] = useState<PersonnelRecordEdit | null>(null);
    const [deleting, set_deleting] = useState<DocumentRow | null>(null);
    const [removing, set_removing] = useState(false);
    const [documents, set_documents] = useState<DocumentRow[]>([]);
    const [loading, set_loading] = useState(true);
    const [error, set_error] = useState<string | null>(null);
    const latest_request = useRef(0);
    const active_tab = embedded
        ? "all"
        : (document_tabs.find(({ id }) => id === params.get("type"))?.id ??
          "all");

    const loadDocuments = useCallback(
        (signal?: AbortSignal) => {
            const request = ++latest_request.current;
            const isCurrent = () =>
                !signal?.aborted && request === latest_request.current;

            // Non-admins read documents through the ownership-checked endpoint.
            const list = directory.can_manage
                ? documents_service.list({ emp_UUID: person.id })
                : api<PersonalDocument[]>(
                      `/personnel/record-view/${encodeURIComponent(person.id)}/documents`,
                      { signal },
                  ).then((items) => ({ items }));
            return list
                .then((response) => {
                    if (!isCurrent()) return;
                    set_documents(
                        response.items.map((doc) => ({
                            ...doc,
                            id: doc.document_UUID,
                            personnel_id: doc.emp_UUID,
                            issued: doc.date_issued,
                            expires: doc.expiry_date ?? "",
                            renewal_date: doc.renewal_date ?? "",
                            kind: doc.kind,
                            file_path: doc.file_path ?? undefined,
                            reference: doc.reference ?? "",
                        })),
                    );
                })
                .catch((err: unknown) => {
                    if (isCurrent()) {
                        set_error(
                            err instanceof Error
                                ? err.message
                                : "Failed to load documents",
                        );
                    }
                })
                .finally(() => {
                    if (isCurrent()) set_loading(false);
                });
        },
        [person.id, directory.can_manage],
    );

    useEffect(() => {
        const controller = new AbortController();
        void loadDocuments(controller.signal);
        return () => controller.abort();
    }, [loadDocuments]);

    function refreshDocuments() {
        set_loading(true);
        set_error(null);
        return loadDocuments();
    }

    const profile_path = personnel_profile_path(person, directory);
    const documents_path = embedded
        ? `${profile_path}?tab=documents`
        : `${profile_path}/documents`;

    // Combine backend documents with licenses from personnel record
    const license_docs = person.licenses.map(license_document).map((doc) => ({
        ...doc,
        personnel_id: person.id,
        license_id: doc.id,
        id: `license-${doc.id}`, // Prefix to avoid conflicts
    }));

    const backend_docs = documents.filter(
        (doc) => doc.personnel_id === person.id,
    );
    const rows: DocumentRow[] = [...backend_docs, ...license_docs].filter(
        ({ kind }) => active_tab === "all" || kind === active_tab,
    );

    async function delete_record() {
        if (!deleting || removing) return;
        const { id, license_id } = deleting;
        set_deleting(null);
        set_removing(true);
        try {
            if (license_id) {
                await licenses_service.delete(license_id);
                directory.reload();
            } else {
                await documents_service.delete(id);
                await refreshDocuments();
            }
            toast.success(license_id ? "License deleted" : "Document deleted", {
                position: "bottom-right",
            });
        } catch (cause) {
            toast.error(
                cause instanceof Error
                    ? cause.message
                    : "Could not delete the record.",
            );
        } finally {
            set_removing(false);
        }
    }

    async function save(draft: PersonnelDocumentDraft) {
        if (!directory.can_manage) return;
        // Use FormData for file upload
        const formData = new FormData();
        formData.append("emp_UUID", draft.personnel_id);
        formData.append("kind", draft.kind);
        formData.append("name", draft.name);
        if (draft.reference) formData.append("reference", draft.reference);
        formData.append("date_issued", draft.issued);
        if (draft.expires) formData.append("expiry_date", draft.expires);
        if (draft.renewal_date)
            formData.append("renewal_date", draft.renewal_date);
        if (draft.file) formData.append("file", draft.file);

        // License-specific fields
        if (draft.license_type_UUID)
            formData.append("license_type_UUID", draft.license_type_UUID);
        if (draft.renewal_status_UUID)
            formData.append("renewal_status_UUID", draft.renewal_status_UUID);
        if (draft.license_number)
            formData.append("license_number", draft.license_number);
        if (draft.issuing_authority)
            formData.append("issuing_authority", draft.issuing_authority);

        // Medical-specific fields
        if (draft.medical_class)
            formData.append("medical_class", draft.medical_class);
        if (draft.clinical_hospital)
            formData.append("clinical_hospital", draft.clinical_hospital);

        // Training-specific fields
        if (draft.training_type_UUID)
            formData.append("training_type_UUID", draft.training_type_UUID);
        if (draft.training_provider_UUID)
            formData.append(
                "training_provider_UUID",
                draft.training_provider_UUID,
            );
        if (draft.certificate_number)
            formData.append("certificate_number", draft.certificate_number);
        if (draft.date_completed)
            formData.append("date_completed", draft.date_completed);

        const token = sessionStorage.getItem("cistrs.session");
        const response = await fetch(
            `${import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"}/personnel/documents/upload`,
            {
                method: "POST",
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: formData,
            },
        );

        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            // Include validation details in error message (backend returns 'details' field)
            const details = body.details
                ? `\n${body.details.map((i: { field: string; message: string }) => `${i.field}: ${i.message}`).join("\n")}`
                : "";
            throw new Error(
                body.message || "Failed to save document" + details,
            );
        }

        await refreshDocuments();
        if (draft.kind === "License") directory.reload();
        set_is_open(false);
        if (
            draft.personnel_id !== person.id ||
            (active_tab !== "all" && active_tab !== draft.kind)
        ) {
            void navigate(
                `${personnel_profile_path(directory.rows.find((row) => row.id === draft.personnel_id) ?? { id: draft.personnel_id, employee_number: "" }, directory)}/documents`,
            );
        }
        toast.success("Document saved", { position: "bottom-right" });
    }

    const ContentCard = embedded ? "div" : Card;
    return (
        <section
            aria-labelledby={embedded ? undefined : "page_title"}
            aria-label={embedded ? "Own personnel documents" : undefined}
            className="w-full min-w-0 space-y-4"
        >
            {!embedded && (
                <>
                    <WorkspaceBreadcrumbs
                        parents={[
                            { label: "Personnel", to: "/personnel" },
                            { label: person.name, to: profile_path },
                        ]}
                        current="Documents"
                    />
                    <Card>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <h1
                                    id="page_title"
                                    className="break-words text-2xl font-semibold text-[#0b2238]"
                                >
                                    {person.name}
                                </h1>
                                <p className="mt-1 text-sm text-slate-500">
                                    Personnel documents
                                    {person.employee_number && (
                                        <>
                                            <span
                                                aria-hidden="true"
                                                className="mx-2 text-slate-300"
                                            >
                                                &#183;
                                            </span>
                                            <span className="sr-only">
                                                Employee ID:{" "}
                                            </span>
                                            {person.employee_number}
                                        </>
                                    )}
                                </p>
                            </div>
                            {directory.can_manage && (
                                <Button
                                    variant="secondary"
                                    disabled={removing}
                                    onClick={() => set_is_open(true)}
                                >
                                    <Plus size={16} aria-hidden="true" /> Add
                                    document
                                </Button>
                            )}
                        </div>
                    </Card>
                </>
            )}
            <ContentCard>
                {!embedded && (
                    <WorkspaceTabs label="Document types">
                        {document_tabs.map(({ id, label, icon: Icon }) => (
                            <Link
                                key={id}
                                to={
                                    id === "all"
                                        ? documents_path
                                        : `${documents_path}?type=${encodeURIComponent(id)}`
                                }
                                aria-current={
                                    id === active_tab ? "page" : undefined
                                }
                                className={workspace_tab_style(
                                    id === active_tab,
                                )}
                            >
                                <Icon size={16} aria-hidden="true" /> {label}
                            </Link>
                        ))}
                    </WorkspaceTabs>
                )}
                {error && (
                    <p role="alert" className="text-sm text-red-700 mb-3">
                        {error}{" "}
                        <Button
                            variant="ghost"
                            onClick={refreshDocuments}
                            className="ml-2"
                        >
                            Retry
                        </Button>
                    </p>
                )}
                {loading ? (
                    <div className="py-8 text-center text-slate-600">
                        Loading documents…
                    </div>
                ) : (
                    <div className="mt-4 min-w-0">
                        <DataTable
                            responsive_personnel="documents"
                            inventory
                            bounded
                            caption="Personnel documents"
                            columns={[
                                {
                                    id: "type",
                                    header: "Type",
                                    cell_class_name: "whitespace-nowrap",
                                    render: (row) => row.kind,
                                },
                                {
                                    id: "document",
                                    header: "Document",
                                    cell_class_name: "break-words",
                                    render: (row) => (
                                        <>
                                            <span className="block font-semibold leading-snug">
                                                {row.name}
                                            </span>
                                            {row.reference &&
                                                row.reference !== row.name && (
                                                    <span className="mt-1 block break-all text-xs font-normal text-slate-500">
                                                        {row.reference}
                                                    </span>
                                                )}
                                        </>
                                    ),
                                },
                                {
                                    id: "issued",
                                    header: "Issued",
                                    cell_class_name: "whitespace-nowrap",
                                    render: (row) =>
                                        row.issued ? (
                                            personnel_date(row.issued)
                                        ) : (
                                            <span className="font-normal text-slate-500">
                                                Not recorded
                                            </span>
                                        ),
                                },
                                {
                                    id: "expires",
                                    header: "Expires",
                                    cell_class_name: "whitespace-nowrap",
                                    render: (row) =>
                                        row.expires ? (
                                            personnel_date(row.expires)
                                        ) : (
                                            <span className="font-normal text-slate-500">
                                                Not recorded
                                            </span>
                                        ),
                                },
                                {
                                    id: "status",
                                    header: "Status",
                                    cell_class_name: "whitespace-nowrap",
                                    render: (row) => {
                                        const status = document_validity(
                                            row.expires,
                                        );
                                        if (status.tone === "neutral")
                                            return (
                                                <span className="text-xs font-normal text-slate-500">
                                                    {status.label}
                                                </span>
                                            );
                                        return (
                                            <StatusBadge tone={status.tone}>
                                                {status.label}
                                            </StatusBadge>
                                        );
                                    },
                                },
                                {
                                    id: "renewal",
                                    header: "Renewal",
                                    cell_class_name: "min-w-[8rem]",
                                    render: (row) =>
                                        row.renewal_status ||
                                        (row.renewal_date ? (
                                            personnel_date(row.renewal_date)
                                        ) : (
                                            <span className="font-normal text-slate-500">
                                                Not recorded
                                            </span>
                                        )),
                                },
                                {
                                    id: "file",
                                    header: "File",
                                    cell_class_name: "whitespace-nowrap",
                                    render: ({ file_path, id }) => {
                                        if (!file_path)
                                            return (
                                                <span className="font-normal text-slate-500">
                                                    No file
                                                </span>
                                            );
                                        if (
                                            file_path.startsWith(
                                                uploaded_file_prefix,
                                            )
                                        ) {
                                            return (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void viewUploadedFile(
                                                            file_path,
                                                            directory.can_manage
                                                                ? undefined
                                                                : `/personnel/record-view/${encodeURIComponent(person.id)}/documents/${encodeURIComponent(id)}/file`,
                                                        )
                                                    }
                                                    className="whitespace-nowrap text-link"
                                                >
                                                    View file
                                                </button>
                                            );
                                        }
                                        return (
                                            <a
                                                href={file_path}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="whitespace-nowrap text-link"
                                            >
                                                View file
                                            </a>
                                        );
                                    },
                                },
                                ...(directory.can_manage
                                    ? [
                                          {
                                              id: "actions",
                                              header: "Actions",
                                              cell_class_name:
                                                  "whitespace-nowrap",
                                              render: (row: DocumentRow) => (
                                                  <div className="flex items-center gap-1 whitespace-nowrap">
                                                      <Button
                                                          variant="ghost"
                                                          className="px-2"
                                                          disabled={removing}
                                                          aria-label={`Edit ${row.name}`}
                                                          onClick={() =>
                                                              set_edit(
                                                                  row.license_id
                                                                      ? {
                                                                            kind: "license",
                                                                            id: row.license_id,
                                                                        }
                                                                      : {
                                                                            kind: "document",
                                                                            document:
                                                                                row,
                                                                        },
                                                              )
                                                          }
                                                      >
                                                          <Pencil
                                                              size={16}
                                                              aria-hidden="true"
                                                          />
                                                      </Button>
                                                      <Button
                                                          variant="ghost"
                                                          className="px-2 text-red-700"
                                                          disabled={removing}
                                                          aria-label={`Delete ${row.name}`}
                                                          onClick={() =>
                                                              set_deleting(row)
                                                          }
                                                      >
                                                          <Trash2
                                                              size={16}
                                                              aria-hidden="true"
                                                          />
                                                      </Button>
                                                  </div>
                                              ),
                                          },
                                      ]
                                    : []),
                            ]}
                            rows={rows}
                            empty_title="No documents recorded"
                            get_row_key={(row) => row.id}
                        />
                    </div>
                )}
            </ContentCard>
            {is_open && directory.can_manage && (
                <PersonnelDocumentDialog
                    person={person}
                    people={directory.rows}
                    kind={active_tab === "all" ? undefined : active_tab}
                    on_close={() => set_is_open(false)}
                    on_save={save}
                />
            )}
            {edit && directory.can_manage && (
                <PersonnelRecordEditDialog
                    edit={edit}
                    employee_id={person.id}
                    on_close={() => set_edit(null)}
                    on_saved={() => {
                        set_edit(null);
                        if (edit.kind === "license") directory.reload();
                        else void refreshDocuments();
                        toast.success(
                            edit.kind === "license"
                                ? "License saved"
                                : "Document updated",
                            { position: "bottom-right" },
                        );
                    }}
                />
            )}
            {deleting && directory.can_manage && (
                <ConfirmDialog
                    is_open
                    title={
                        deleting.license_id
                            ? "Delete license"
                            : "Delete document"
                    }
                    message={`Delete ${deleting.name}?`}
                    confirm_text="Delete"
                    on_confirm={() => void delete_record()}
                    on_cancel={() => set_deleting(null)}
                />
            )}
        </section>
    );
}
