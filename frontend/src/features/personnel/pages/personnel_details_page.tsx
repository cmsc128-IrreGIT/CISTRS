import {
    find_personnel_route_record,
    personnel_profile_path,
} from "../utils/personnel_routes";
import PersonnelCorrectionRequest from "../components/personnel_correction_request";

import { OwnPersonnelDocuments } from "./personnel_documents_page";
import WorkspaceTabs from "../../../shared/components/navigation/workspace_tabs";
import {
    ArrowLeft,
    Activity,
    Clock3,
    FileText,
    GraduationCap,
    HeartPulse,
    ImagePlus,
    IdCard,
    Pencil,
    Trash2,
    UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import ConfirmDialog from "../../../shared/components/feedback/confirm_dialog";
import EmptyState from "../../../shared/components/feedback/empty_state";
import WorkspaceBreadcrumbs from "../../../shared/components/navigation/workspace_breadcrumbs";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import DetailsList from "../../../shared/components/ui/details_list";
import { api_asset_url } from "../../../shared/api/uploads";
import {
    IMAGE_ACCEPT,
    image_type_error,
} from "../../../shared/config/image_types";
import { button_styles } from "../../../shared/styles/button_styles";
import {
    get_personnel_record_view,
    remove_personnel_photo,
    upload_personnel_photo,
} from "../services/personnel_service";
import { workspace_tab_style } from "../../../shared/styles/tab_styles";
import PersonnelStatus from "../components/personnel_status";
import { usePersonnelDirectory } from "../hooks/use_personnel_directory";
import { is_pilot, personnel_date } from "../utils/personnel_records";
import { employee_name } from "../../../shared/utils/employee_name";

const tabs = [
    { id: "overview", label: "Overview", icon: Activity },
    { id: "documents", label: "All documents", icon: FileText },
    { id: "licenses", label: "Licenses", icon: IdCard },
    { id: "training", label: "Training", icon: GraduationCap },
    { id: "medical", label: "Medical", icon: HeartPulse },
    { id: "flight-hours", label: "Flight Hours", icon: Clock3 },
];

function PersonnelPhoto({
    compact_personal = false,
    emp_UUID,
    photo,
    can_manage,
    on_saved,
    stretch_to_card = false,
}: {
    compact_personal?: boolean;
    emp_UUID: string;
    photo?: string | null;
    can_manage: boolean;
    on_saved: () => void;
    stretch_to_card?: boolean;
}) {
    const input_ref = useRef<HTMLInputElement>(null);
    const [busy, set_busy] = useState(false);
    const [error, set_error] = useState("");
    const [confirming, set_confirming] = useState(false);
    const [failed_src, set_failed_src] = useState<string | null>(null);
    const src = api_asset_url(photo);
    const failed = Boolean(src && failed_src === src);

    async function upload(file: File) {
        const invalid = image_type_error(file);
        if (invalid) {
            set_error(invalid);
            return;
        }
        set_error("");
        set_busy(true);
        try {
            await upload_personnel_photo(emp_UUID, file);
            toast.success("Profile photo updated", {
                position: "bottom-right",
            });
            on_saved();
        } catch (cause) {
            const message =
                cause instanceof Error
                    ? cause.message
                    : "Could not upload the profile photo.";
            set_error(message);
            toast.error(message, { position: "bottom-right" });
        } finally {
            set_busy(false);
            if (input_ref.current) input_ref.current.value = "";
        }
    }

    async function remove() {
        set_confirming(false);
        set_busy(true);
        set_error("");
        try {
            await remove_personnel_photo(emp_UUID);
            toast.success("Profile photo removed", {
                position: "bottom-right",
            });
            on_saved();
        } catch (cause) {
            const message =
                cause instanceof Error
                    ? cause.message
                    : "Could not remove the profile photo.";
            set_error(message);
            toast.error(message, { position: "bottom-right" });
        } finally {
            set_busy(false);
        }
    }

    return (
        <div
            className={
                `space-y-3 max-md:mx-auto max-md:w-full ${can_manage ? "max-md:max-w-48" : "max-md:max-w-56"} ${stretch_to_card ? "md:h-full md:min-h-0" : ""}` +
                (compact_personal ? " space-y-2!" : "")
            }
        >
            <div
                className={
                    `relative flex aspect-square w-full max-w-48 max-md:max-w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg bg-slate-100 text-sm text-slate-600 ${stretch_to_card ? "md:aspect-auto md:h-full md:min-h-0 md:max-w-none" : ""}` +
                    (compact_personal
                        ? " mx-auto max-w-44! max-sm:max-w-40! lg:mx-0!"
                        : "")
                }
            >
                {src && !failed ? (
                    <img
                        src={src}
                        alt="Personnel photo"
                        className={`h-full w-full object-cover ${stretch_to_card ? "md:absolute md:inset-0" : ""}`}
                        onError={() => set_failed_src(src)}
                    />
                ) : (
                    <>
                        <UserRound size={28} aria-hidden="true" />
                        {failed
                            ? "Photo could not be loaded"
                            : "No photo available"}
                    </>
                )}
            </div>
            {can_manage && (
                <div
                    className={
                        "max-w-48 space-y-2" +
                        (compact_personal
                            ? " mx-auto w-full max-w-44! max-sm:max-w-40! lg:mx-0! space-y-1.5!"
                            : "")
                    }
                >
                    <input
                        ref={input_ref}
                        type="file"
                        accept={IMAGE_ACCEPT}
                        className="sr-only"
                        aria-label="Choose personnel photo"
                        disabled={busy}
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) void upload(file);
                        }}
                    />
                    {src ? (
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                variant="secondary"
                                is_loading={busy}
                                aria-label="Replace personnel photo"
                                onClick={() => input_ref.current?.click()}
                                className={
                                    "w-full justify-center px-2 text-sm" +
                                    (compact_personal
                                        ? " min-h-9! h-auto! px-2! py-1.5! text-xs! gap-1! [&>svg:not(.animate-spin)]:hidden"
                                        : "")
                                }
                            >
                                <ImagePlus size={16} aria-hidden="true" />
                                Replace
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={busy}
                                aria-label="Remove personnel photo"
                                onClick={() => set_confirming(true)}
                                className={
                                    "w-full justify-center border-red-200! px-2 text-sm text-red-700! hover:bg-red-50!" +
                                    (compact_personal
                                        ? " min-h-9! h-auto! px-2! py-1.5! text-xs! gap-1! [&>svg:not(.animate-spin)]:hidden"
                                        : "")
                                }
                            >
                                <Trash2 size={16} aria-hidden="true" />
                                Remove
                            </Button>
                        </div>
                    ) : (
                        <Button
                            variant="secondary"
                            is_loading={busy}
                            aria-label="Upload personnel photo"
                            onClick={() => input_ref.current?.click()}
                            className={
                                "w-full justify-center" +
                                (compact_personal
                                    ? " min-h-9! h-auto! px-2! py-1.5! text-xs! gap-1! [&>svg:not(.animate-spin)]:hidden"
                                    : "")
                            }
                        >
                            <ImagePlus size={16} aria-hidden="true" />
                            Upload photo
                        </Button>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-red-700">
                            {error}
                        </p>
                    )}
                    <p
                        className={
                            "text-center text-xs leading-relaxed text-slate-500" +
                            (compact_personal
                                ? " text-[11px]! leading-snug!"
                                : "")
                        }
                    >
                        {compact_personal ? (
                            "JPG · PNG · WEBP · GIF · 5 MB max"
                        ) : (
                            <>
                                JPG · PNG · WEBP · GIF
                                <span className="block">Up to 5 MB</span>
                            </>
                        )}
                    </p>
                </div>
            )}
            {confirming && (
                <ConfirmDialog
                    is_open
                    title="Remove profile photo?"
                    message="The photo for this employee will be deleted."
                    confirm_text="Remove photo"
                    is_pending={busy}
                    on_cancel={() => set_confirming(false)}
                    on_confirm={remove}
                />
            )}
        </div>
    );
}

// Overview-only presentation; the supplied entries already enforce record visibility.
type OverviewDetailEntries = Parameters<typeof DetailsList>[0]["entries"];

function OverviewDetails({ entries }: { entries: OverviewDetailEntries }) {
    return (
        <DetailsList
            entries={entries.map((entry) => ({
                ...entry,
                value:
                    entry.value === "Not recorded" ? (
                        <span className="font-normal text-slate-500">
                            {entry.value}
                        </span>
                    ) : (
                        entry.value
                    ),
            }))}
        />
    );
}

function OverviewWorkDetails({ entries }: { entries: OverviewDetailEntries }) {
    // Order only the entries already supplied by the page. Do not add private fields.
    const compact_work_order = [
        "Full name",
        "Employee ID",
        "Position",
        "Department",
        "Personnel category",
        "Assigned base",
        "Supervisor",
        "Date hired",
        "Employment status",
        "Record status",
    ];
    const is_contact = (entry: OverviewDetailEntries[number]) =>
        entry.label === "Work email" || entry.label === "Contact number";
    const rank = (label: string) => {
        const index = compact_work_order.indexOf(label);
        return index < 0 ? compact_work_order.length : index;
    };
    const work = entries
        .filter((entry) => !is_contact(entry))
        .sort((a, b) => rank(a.label) - rank(b.label));
    const contacts = entries.filter(is_contact);
    // Basic colleague cards can sit beside a photo; retain their two-column layout.
    const grid_class =
        "min-w-0 [&>dl]:gap-x-5 [&>dl]:gap-y-4 max-sm:[&>dl]:gap-3 min-[320px]:max-sm:[&>dl]:grid-cols-2 [&>dl>div]:min-w-0 [&>dl>div>dd]:wrap-anywhere" +
        (contacts.length ? " lg:[&>dl]:grid-cols-3" : "");
    return (
        <div className="min-w-0 space-y-4">
            <div className={grid_class}>
                <OverviewDetails entries={work} />
            </div>
            {contacts.length > 0 && (
                <div
                    className={
                        grid_class + " border-t border-slate-300/70 pt-4"
                    }
                >
                    <OverviewDetails entries={contacts} />
                </div>
            )}
        </div>
    );
}

export default function PersonnelDetailsPage() {
    const directory = usePersonnelDirectory();
    const { personnel_id } = useParams();
    const [params] = useSearchParams();
    const record = find_personnel_route_record(
        directory.rows,
        personnel_id,
        directory.employee_id,
    );
    const parents = [{ label: "Personnel", to: "/personnel" }];

    if (!record) {
        return (
            <section className="space-y-4">
                <WorkspaceBreadcrumbs
                    parents={parents}
                    current="Record not found"
                />
                <Card>
                    <EmptyState
                        title="Personnel record not found"
                        action={
                            <Link
                                to="/personnel"
                                className={button_styles("secondary")}
                            >
                                Return to personnel
                            </Link>
                        }
                    />
                </Card>
            </section>
        );
    }

    const profile_path = personnel_profile_path(record, directory);
    const can_view_own_documents =
        !directory.can_manage &&
        directory.full_access &&
        record.id === directory.employee_id;
    const visible_tabs = tabs.filter(({ id }) =>
        id === "documents"
            ? can_view_own_documents
            : id === "overview" ||
              (directory.full_access &&
                  (id !== "flight-hours" || is_pilot(record))) ||
              (directory.qualification_only &&
                  ["licenses", "training"].includes(id)),
    );
    const active_tab =
        visible_tabs.find(({ id }) => id === params.get("tab")) ?? tabs[0];
    const overview = active_tab.id === "overview";
    const can_read_record_availability =
        directory.can_read_availability &&
        (directory.can_manage || record.id === directory.employee_id);
    const available = can_read_record_availability
        ? directory.availability.get(record.id)
        : undefined;
    const can_manage_photo = directory.can_manage && !record.preview;
    const has_photo = Boolean(record.employee?.photo?.trim());
    const show_photo = can_manage_photo || has_photo;

    return (
        <section
            aria-labelledby="page_title"
            className="w-full min-w-0 space-y-4"
        >
            <>
                {/* CISTRS compact profile navigation */}
                <div className="hidden lg:block">
                    <WorkspaceBreadcrumbs
                        parents={
                            overview
                                ? parents
                                : [
                                      ...parents,
                                      {
                                          label:
                                              record.name ||
                                              record.employee_number,
                                          to: profile_path,
                                      },
                                  ]
                        }
                        current={
                            overview
                                ? record.name || record.employee_number
                                : active_tab.label
                        }
                    />
                </div>
                <nav
                    aria-label="Back navigation"
                    className="flex justify-end lg:hidden"
                >
                    <Link
                        to={overview ? "/personnel" : profile_path}
                        className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-[#526273] transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[#0b2238] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8]"
                    >
                        <ArrowLeft size={16} aria-hidden="true" />
                        {overview
                            ? "Back to Personnel Directory"
                            : "Back to Overview"}
                    </Link>
                </nav>
            </>
            <Card>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1
                        id="page_title"
                        className="min-w-0 wrap-anywhere text-2xl font-semibold text-[#0b2238]"
                    >
                        {record.name}
                    </h1>
                    <div className="flex flex-wrap gap-2">
                        {directory.full_access &&
                            (directory.can_manage ? (
                                <Link
                                    to={`${profile_path}/documents`}
                                    className={button_styles("secondary")}
                                >
                                    <FileText size={16} aria-hidden="true" />{" "}
                                    Documents
                                </Link>
                            ) : can_view_own_documents ? (
                                <PersonnelCorrectionRequest
                                    key={record.id}
                                    person={record}
                                    pilot={is_pilot(record)}
                                />
                            ) : null)}
                        {directory.can_manage && (
                            <Link
                                to={`${profile_path}/edit${overview ? "" : `?tab=${active_tab.id}`}`}
                                className={button_styles("secondary")}
                            >
                                <Pencil size={16} aria-hidden="true" /> Edit
                                personnel
                            </Link>
                        )}
                    </div>
                </div>
            </Card>
            <Card>
                <WorkspaceTabs label="Personnel profile sections">
                    {visible_tabs.map(({ id, label, icon: Icon }) => (
                        <Link
                            key={id}
                            to={
                                id === "overview"
                                    ? profile_path
                                    : `${profile_path}?tab=${id}`
                            }
                            aria-current={
                                id === active_tab.id ? "page" : undefined
                            }
                            className={workspace_tab_style(
                                id === active_tab.id,
                            )}
                        >
                            <Icon size={16} aria-hidden="true" /> {label}
                        </Link>
                    ))}
                </WorkspaceTabs>
                {record.preview && (
                    <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-slate-700">
                        Preview record · Changes reset on reload.
                    </p>
                )}
                {can_view_own_documents && active_tab.id === "documents" ? (
                    <OwnPersonnelDocuments
                        key={record.id}
                        person={record}
                        directory={directory}
                    />
                ) : overview ? (
                    <div className="space-y-4">
                        {directory.full_access && (
                            <section className="space-y-3">
                                <h2 className="font-semibold text-[#0b2238]">
                                    Personal information
                                </h2>
                                <div
                                    className={
                                        `grid min-w-0 items-start gap-4 lg:gap-5 lg:px-4 ${show_photo ? "md:max-lg:grid-cols-[11rem_minmax(0,1fr)] lg:grid-cols-3!" : "grid-cols-1"}` +
                                        " max-md:gap-3"
                                    }
                                >
                                    {show_photo && (
                                        <PersonnelPhoto
                                            compact_personal
                                            key={
                                                record.employee?.photo ||
                                                "placeholder"
                                            }
                                            emp_UUID={record.id}
                                            photo={record.employee?.photo}
                                            can_manage={can_manage_photo}
                                            on_saved={directory.reload}
                                        />
                                    )}
                                    <div
                                        className={
                                            `min-w-0 [&>dl]:gap-x-5 [&>dl>div]:min-w-0 [&>dl>div>dd]:wrap-anywhere ${show_photo ? "lg:col-start-2 lg:col-span-2 lg:row-start-1" : "lg:[&>dl]:grid-cols-3"}` +
                                            " max-sm:[&>dl]:gap-x-3 max-sm:[&>dl]:gap-y-3 min-[320px]:max-sm:[&>dl]:grid-cols-2 max-sm:[&>dl>div]:min-w-0 max-sm:[&>dl>div>dt]:wrap-anywhere max-sm:[&>dl>div>dd]:wrap-anywhere"
                                        }
                                    >
                                        <OverviewDetails
                                            entries={[
                                                {
                                                    id: "name",
                                                    label: "Full name",
                                                    value: record.name,
                                                },
                                                {
                                                    id: "number",
                                                    label: "Employee ID",
                                                    value: record.employee_number,
                                                },
                                                {
                                                    id: "birth",
                                                    label: "Date of birth",
                                                    value: personnel_date(
                                                        record.employee
                                                            ?.date_of_birth,
                                                    ),
                                                },
                                                {
                                                    id: "sex",
                                                    label: "Sex",
                                                    value:
                                                        record.employee?.sex ||
                                                        "Not recorded",
                                                },
                                                {
                                                    id: "blood",
                                                    label: "Blood type",
                                                    value:
                                                        record.employee
                                                            ?.blood_type ||
                                                        "Not recorded",
                                                },
                                            ]}
                                        />
                                    </div>
                                </div>
                            </section>
                        )}
                        <section className="space-y-3">
                            <h2 className="text-base font-semibold text-[#0b2238]">
                                Work information
                            </h2>
                            <div
                                className={`grid gap-3 md:gap-5 items-stretch ${!directory.full_access && has_photo ? "md:grid-cols-[12rem_minmax(0,1fr)]" : ""}`}
                            >
                                {!directory.full_access && has_photo && (
                                    <PersonnelPhoto
                                        key={record.employee?.photo}
                                        emp_UUID={record.id}
                                        photo={record.employee?.photo}
                                        can_manage={false}
                                        stretch_to_card
                                        on_saved={directory.reload}
                                    />
                                )}
                                <div className="rounded-lg bg-slate-100 p-3 sm:p-4 max-sm:[&>dl]:gap-3 min-[360px]:max-sm:[&>dl]:grid-cols-2 max-sm:[&>dl>div]:min-w-0">
                                    <OverviewWorkDetails
                                        entries={[
                                            ...(!directory.full_access
                                                ? [
                                                      {
                                                          id: "name",
                                                          label: "Full name",
                                                          value: record.name,
                                                      },
                                                      {
                                                          id: "number",
                                                          label: "Employee ID",
                                                          value: record.employee_number,
                                                      },
                                                      {
                                                          id: "category",
                                                          label: "Personnel category",
                                                          value:
                                                              record.category ||
                                                              "Not recorded",
                                                      },
                                                  ]
                                                : []),
                                            {
                                                id: "position",
                                                label: "Position",
                                                value:
                                                    record.position ||
                                                    "Not recorded",
                                            },
                                            {
                                                id: "department",
                                                label: "Department",
                                                value:
                                                    record.department ||
                                                    "Not recorded",
                                            },
                                            {
                                                id: "base",
                                                label: "Assigned base",
                                                value:
                                                    record.base ||
                                                    "Not recorded",
                                            },
                                            ...(directory.full_access
                                                ? [
                                                      {
                                                          id: "employment",
                                                          label: "Employment status",
                                                          value:
                                                              record.employment_status ||
                                                              "Not recorded",
                                                      },
                                                      {
                                                          id: "category",
                                                          label: "Personnel category",
                                                          value:
                                                              record.category ||
                                                              "Not recorded",
                                                      },
                                                      {
                                                          id: "hired",
                                                          label: "Date hired",
                                                          value: personnel_date(
                                                              record.employee
                                                                  ?.date_hired,
                                                          ),
                                                      },
                                                      {
                                                          id: "supervisor",
                                                          label: "Supervisor",
                                                          value:
                                                              directory.rows.find(
                                                                  (row) =>
                                                                      row.id ===
                                                                      record
                                                                          .employee
                                                                          ?.supervisor_emp_UUID,
                                                              )?.name ||
                                                              (record.employee
                                                                  ?.supervisor
                                                                  ? employee_name(
                                                                        record
                                                                            .employee
                                                                            .supervisor,
                                                                    )
                                                                  : "") ||
                                                              "Not recorded",
                                                      },
                                                      ...(record.record_status &&
                                                      record.record_status !==
                                                          record.employment_status
                                                          ? [
                                                                {
                                                                    id: "status",
                                                                    label: "Record status",
                                                                    value: (
                                                                        <PersonnelStatus
                                                                            status={
                                                                                record.record_status
                                                                            }
                                                                        />
                                                                    ),
                                                                },
                                                            ]
                                                          : []),
                                                      {
                                                          id: "email",
                                                          label: "Work email",
                                                          value:
                                                              record.email ||
                                                              "Not recorded",
                                                      },
                                                      {
                                                          id: "phone",
                                                          label: "Contact number",
                                                          value:
                                                              record.phone ||
                                                              "Not recorded",
                                                      },
                                                  ]
                                                : []),
                                        ]}
                                    />
                                </div>
                            </div>
                        </section>
                        {can_read_record_availability && (
                            <section className="space-y-3">
                                <h2 className="text-base font-semibold text-[#0b2238]">
                                    Availability
                                </h2>
                                <div className="rounded-lg bg-slate-100 p-3 sm:p-4 max-sm:[&>dl]:gap-3 min-[320px]:max-sm:[&>dl]:grid-cols-2 max-sm:[&>dl>div]:min-w-0">
                                    <OverviewDetails
                                        entries={[
                                            {
                                                id: "availability",
                                                label: "Last recorded availability",
                                                value: (
                                                    <PersonnelStatus
                                                        availability
                                                        status={
                                                            directory.availability_error
                                                                ? "Unavailable to load"
                                                                : directory.availability_loading
                                                                  ? "Loading…"
                                                                  : available?.status
                                                        }
                                                    />
                                                ),
                                            },
                                            {
                                                id: "date",
                                                label: "Date",
                                                value: personnel_date(
                                                    available?.date,
                                                ),
                                            },
                                        ]}
                                    />
                                </div>
                            </section>
                        )}
                    </div>
                ) : active_tab.id === "licenses" ? (
                    <DataTable
                        responsive_personnel="qualification"
                        inventory
                        bounded
                        caption="Personnel licenses"
                        rows={record.licenses}
                        get_row_key={(license) => license.emp_license_UUID}
                        empty_title="No licenses recorded"
                        columns={[
                            {
                                id: "type",
                                header: "License type",
                                render: (row) =>
                                    row.license_type?.license_type_name ||
                                    "Not recorded",
                            },
                            {
                                id: "number",
                                header: "License number",
                                render: (row) =>
                                    row.license_number || "Not recorded",
                            },
                            {
                                id: "expiry",
                                header: "Expiry date",
                                render: (row) =>
                                    personnel_date(row.expiry_date),
                            },
                        ]}
                    />
                ) : active_tab.id === "training" ? (
                    <PersonnelQualificationRecords
                        key={record.id + ":training"}
                        record={record}
                        field="training_records"
                    >
                        {(qualification_rows) => (
                            <DataTable
                                responsive_personnel="qualification"
                                inventory
                                bounded
                                caption="Personnel training"
                                rows={qualification_rows}
                                get_row_key={(row) => row.training_UUID}
                                empty_title="No training records available"
                                columns={[
                                    {
                                        id: "type",
                                        header: "Training",
                                        render: (row) =>
                                            row.training_type.training_name,
                                    },
                                    {
                                        id: "provider",
                                        header: "Provider",
                                        render: (row) =>
                                            row.training_provider.provider_name,
                                    },
                                    {
                                        id: "certificate",
                                        header: "Certificate number",
                                        render: (row) => row.certificate_number,
                                    },
                                    {
                                        id: "completed",
                                        header: "Date completed",
                                        render: (row) =>
                                            personnel_date(row.date_completed),
                                    },
                                    {
                                        id: "expiry",
                                        header: "Expiry date",
                                        render: (row) =>
                                            personnel_date(row.expiry_date),
                                    },
                                ]}
                            />
                        )}
                    </PersonnelQualificationRecords>
                ) : active_tab.id === "medical" && directory.full_access ? (
                    <PersonnelQualificationRecords
                        key={record.id + ":medical"}
                        record={record}
                        field="medical_records"
                    >
                        {(qualification_rows) => (
                            <DataTable
                                responsive_personnel="qualification"
                                inventory
                                bounded
                                caption="Personnel medical certificates"
                                rows={qualification_rows}
                                get_row_key={(row) => row.medical_UUID}
                                empty_title="No medical records available"
                                columns={[
                                    {
                                        id: "class",
                                        header: "Medical class",
                                        render: (row) => row.medical_class,
                                    },
                                    {
                                        id: "hospital",
                                        header: "Clinic / hospital",
                                        render: (row) => row.clinical_hospital,
                                    },
                                    {
                                        id: "issued",
                                        header: "Issue date",
                                        render: (row) =>
                                            personnel_date(row.date_issued),
                                    },
                                    {
                                        id: "expiry",
                                        header: "Expiry date",
                                        render: (row) =>
                                            personnel_date(row.expiry_date),
                                    },
                                ]}
                            />
                        )}
                    </PersonnelQualificationRecords>
                ) : active_tab.id === "flight-hours" ? (
                    <EmptyState
                        compact
                        title="No monthly flight hours available"
                        description="Flight-hour records are unavailable for this pilot."
                    />
                ) : (
                    <EmptyState
                        compact
                        title={`No ${active_tab.label.toLowerCase()} records available`}
                    />
                )}
            </Card>
            <Outlet context={directory} />
        </section>
    );
}

// Admin directory list rows omit training/medical relations. Read only the selected
// authorized employee through the same scoped endpoint used by staff profiles.
type PersonnelQualificationField = "training_records" | "medical_records";
type PersonnelQualificationResponse =
    import("../types/personnel_types").PersonnelEmployeeResponse;
type PersonnelQualificationRow =
    import("../types/personnel_types").PersonnelRecord;
function PersonnelQualificationRecords<K extends PersonnelQualificationField>({
    record,
    field,
    children,
}: {
    record: PersonnelQualificationRow;
    field: K;
    children: (
        rows: NonNullable<PersonnelQualificationResponse[K]>,
    ) => import("react").ReactNode;
}) {
    const existing = record.employee?.[field];
    const needs_fetch = existing == null;
    const [loaded, set_loaded] = useState<PersonnelQualificationResponse>();
    const [error, set_error] = useState<string>();
    const [attempt, set_attempt] = useState(0);
    useEffect(() => {
        if (!needs_fetch) return;
        const controller = new AbortController();
        void get_personnel_record_view(record.id, controller.signal)
            .then((response) => {
                if (controller.signal.aborted) return;
                if (
                    !response.employee ||
                    !Array.isArray(response.employee[field])
                ) {
                    set_error(
                        "The server did not return these qualification records.",
                    );
                    return;
                }
                set_loaded(response.employee);
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted)
                    set_error(
                        cause instanceof Error
                            ? cause.message
                            : "Unable to load qualification records.",
                    );
            });
        return () => controller.abort();
    }, [record.id, field, needs_fetch, attempt]);
    const rows = existing ?? loaded?.[field];
    if (rows != null)
        return (
            <>
                {children(
                    rows as NonNullable<PersonnelQualificationResponse[K]>,
                )}
            </>
        );
    if (error)
        return (
            <div className="space-y-3 py-4">
                <p role="alert" className="text-sm text-red-700">
                    {error}
                </p>
                <button
                    type="button"
                    className={button_styles("secondary")}
                    onClick={() => {
                        set_error(undefined);
                        set_attempt((value) => value + 1);
                    }}
                >
                    Retry
                </button>
            </div>
        );
    return (
        <p role="status" className="py-6 text-center text-sm text-slate-500">
            Loading qualification records...
        </p>
    );
}
