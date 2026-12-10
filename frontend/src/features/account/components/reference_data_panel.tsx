import { Ban, CheckCircle, Lock, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router";
import { usePersistedForm } from "../../../shared/hooks/use_persist_forms";
import { toast } from "sonner";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import FormDialog from "../../../shared/components/ui/form_dialog";
import Pagination from "../../../shared/components/ui/pagination";
import StatusBadge from "../../../shared/components/ui/status_badge";
import FormField from "../../../shared/components/forms/form_field";
import StyledSelect from "../../../shared/components/ui/styled_select";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import {
    add_reference_value,
    load_reference_data,
    reference_catalogs,
    reference_modules,
    manages_reference_status,
    set_reference_enabled,
} from "../services/reference_data_service";
import type {
    ReferenceCatalog,
    ReferenceRow,
} from "../services/reference_data_service";

const input_style =
    "min-h-11 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:bg-slate-100";
function message(cause: unknown, fallback: string) {
    return cause instanceof Error ? cause.message : fallback;
}

function AddReferenceDialog({
    catalog,
    on_close,
    on_saved,
}: {
    catalog: ReferenceCatalog;
    on_close: () => void;
    on_saved: () => void;
}) {
    const [draft, set_draft, { clear }] = usePersistedForm(
        `reference-data:create:${catalog.key}`,
        { name: "", detail: "" },
        { storage: "session" },
    );
    const { name, detail } = draft;
    const set_name = (value: string) =>
        set_draft((current) => ({ ...current, name: value }));
    const set_detail = (value: string) =>
        set_draft((current) => ({ ...current, detail: value }));
    function discard() {
        clear();
        on_close();
    }
    const [error, set_error] = useState("");
    const [busy, set_busy] = useState(false);
    const saving = useRef(false);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving.current) return;
        if (!name.trim() || (catalog.required_detail && !detail.trim())) {
            set_error("Complete the required fields.");
            return;
        }
        saving.current = true;
        set_busy(true);
        set_error("");
        try {
            await add_reference_value(catalog, name, detail);
            toast.success(
                `${catalog.singular.charAt(0).toUpperCase()}${catalog.singular.slice(1)} added.`,
            );
            clear();
            on_saved();
        } catch (cause) {
            set_error(message(cause, "Could not add this reference value."));
        } finally {
            saving.current = false;
            set_busy(false);
        }
    }

    return (
        <FormDialog
            title={`Add ${catalog.singular}`}
            on_close={discard}
            max_width="xl"
            is_busy={busy}
        >
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label
                        htmlFor="reference_name"
                        className="mb-1 block text-sm font-medium text-[#0b2238]"
                    >
                        {catalog.name_label}{" "}
                        <span aria-hidden="true" className="text-red-600">
                            *
                        </span>
                    </label>
                    <input
                        id="reference_name"
                        required
                        maxLength={catalog.max}
                        disabled={busy}
                        value={name}
                        onChange={(event) =>
                            set_name(event.currentTarget.value)
                        }
                        className={input_style}
                    />
                </div>
                {catalog.detail && (
                    <div>
                        <label
                            htmlFor="reference_detail"
                            className="mb-1 block text-sm font-medium text-[#0b2238]"
                        >
                            {catalog.detail_label}
                            {catalog.required_detail && (
                                <span
                                    aria-hidden="true"
                                    className="text-red-600"
                                >
                                    {" "}
                                    *
                                </span>
                            )}
                        </label>
                        {catalog.required_detail ? (
                            <input
                                id="reference_detail"
                                required
                                maxLength={catalog.detail_max}
                                disabled={busy}
                                value={detail}
                                onChange={(event) =>
                                    set_detail(event.currentTarget.value)
                                }
                                className={input_style}
                            />
                        ) : (
                            <textarea
                                id="reference_detail"
                                rows={3}
                                maxLength={catalog.detail_max}
                                disabled={busy}
                                value={detail}
                                onChange={(event) =>
                                    set_detail(event.currentTarget.value)
                                }
                                className={`${input_style} py-2`}
                            />
                        )}
                    </div>
                )}
                {error && (
                    <p
                        role="alert"
                        className="rounded-md bg-red-50 p-3 text-sm text-red-700"
                    >
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                    <Button
                        variant="secondary"
                        onClick={discard}
                        disabled={busy}
                    >
                        Cancel
                    </Button>
                    <Button type="submit" is_loading={busy}>
                        Add {catalog.singular}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}

export default function ReferenceDataPanel() {
    const [params, set_params] = useSearchParams();
    const kind = params.get("catalog") ?? "flight_types";
    const [search, set_search] = useState("");
    const adding =
        params.get("form") === "add-reference-data" &&
        reference_catalogs.some((item) => item.key === kind && item.endpoint);
    function set_adding(open: boolean) {
        set_params(
            (previous) => {
                const next = new URLSearchParams(previous);
                if (open) {
                    next.set("catalog", kind);
                    next.set("form", "add-reference-data");
                } else if (next.get("form") === "add-reference-data") {
                    next.delete("form");
                }
                return next;
            },
            { replace: true },
        );
    }
    const [status_row, set_status_row] = useState<ReferenceRow>();
    const [status_busy, set_status_busy] = useState(false);
    const [status_error, set_status_error] = useState("");
    const status_saving = useRef(false);
    const [attempt, set_attempt] = useState(0);
    const [result, set_result] = useState<{
        kind: string;
        attempt: number;
        data?: ReferenceRow[];
        error?: string;
    }>();
    const catalog =
        reference_catalogs.find((item) => item.key === kind) ??
        reference_catalogs[0];
    const module_catalogs = reference_catalogs.filter(
        (item) => item.module === catalog.module,
    );
    useEffect(() => {
        const controller = new AbortController();
        void load_reference_data(catalog, controller.signal)
            .then((data) => {
                if (!controller.signal.aborted)
                    set_result({ kind: catalog.key, attempt, data });
            })
            .catch((cause) => {
                if (!controller.signal.aborted)
                    set_result({
                        kind: catalog.key,
                        attempt,
                        error: message(cause, "Could not load reference data."),
                    });
            });
        return () => controller.abort();
    }, [catalog, attempt]);
    const current =
        result?.kind === catalog.key && result.attempt === attempt
            ? result
            : undefined;
    const query = search.trim().toLowerCase();
    const rows = (current?.data ?? []).filter((row) =>
        `${row.name} ${row.detail} ${row.enabled === undefined ? "" : row.enabled ? "enabled" : "disabled"}`
            .toLowerCase()
            .includes(query),
    );
    const { visible_rows, footer } = useTablePagination(
        rows,
        JSON.stringify([catalog.key, query, attempt]),
    );
    async function change_status() {
        if (
            !status_row ||
            status_row.enabled === undefined ||
            status_saving.current
        )
            return;
        status_saving.current = true;
        set_status_busy(true);
        set_status_error("");
        try {
            await set_reference_enabled(
                catalog,
                status_row.id,
                !status_row.enabled,
            );
            toast.success(
                `${status_row.name} ${status_row.enabled ? "disabled" : "enabled"}.`,
            );
            set_status_row(undefined);
            set_attempt((value) => value + 1);
        } catch (cause) {
            set_status_error(
                message(cause, "Could not update this reference value."),
            );
        } finally {
            status_saving.current = false;
            set_status_busy(false);
        }
    }
    function change_catalog(next: ReferenceCatalog) {
        set_params(
            (previous) => {
                const updated = new URLSearchParams(previous);
                updated.set("catalog", next.key);
                if (updated.get("form") === "add-reference-data")
                    updated.delete("form");
                return updated;
            },
            { replace: true },
        );
        set_search("");
        set_status_row(undefined);
        set_attempt((value) => value + 1);
    }
    return (
        <Card
            title={catalog.label}
            action={
                catalog.endpoint ? (
                    <Button
                        disabled={!current?.data}
                        onClick={() => set_adding(true)}
                        className="w-full @sm/settings:w-auto"
                    >
                        <Plus size={16} aria-hidden="true" /> Add{" "}
                        {catalog.singular}
                    </Button>
                ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                        <Lock size={14} aria-hidden="true" /> View only
                    </span>
                )
            }
        >
            <div className="cistrs-reference-data-filters mb-4 grid min-w-0 gap-3 rounded-md bg-[#f5f8fa] p-4 @lg/settings:grid-cols-2 @3xl/settings:grid-cols-[minmax(0,12rem)_minmax(0,16rem)_minmax(0,1fr)]">
                <div className="min-w-0">
                    <FormField
                        id="reference_module"
                        label="Module"
                        help="Choose the system module whose reference data you want to view or manage."
                    >
                        {(field_props) => (
                            <StyledSelect
                                {...field_props}
                                value={catalog.module}
                                options={reference_modules}
                                on_change={(value) => {
                                    const next = reference_catalogs.find(
                                        (item) => item.module === value,
                                    );
                                    if (next && next.module !== catalog.module)
                                        change_catalog(next);
                                }}
                                className="min-h-11"
                            />
                        )}
                    </FormField>
                </div>
                <div className="min-w-0">
                    <FormField
                        id="reference_catalog"
                        label="Reference type"
                        help="Choose the set of values used by the selected module, such as units or categories."
                    >
                        {(field_props) => (
                            <StyledSelect
                                {...field_props}
                                value={catalog.key}
                                options={module_catalogs.map((item) => ({
                                    value: item.key,
                                    label: item.label,
                                }))}
                                on_change={(value) => {
                                    const next = module_catalogs.find(
                                        (item) => item.key === value,
                                    );
                                    if (next && next.key !== catalog.key)
                                        change_catalog(next);
                                }}
                                className="min-h-11"
                            />
                        )}
                    </FormField>
                </div>
                <div className="min-w-0 @lg/settings:col-span-2 @3xl/settings:col-span-1">
                    <label
                        htmlFor="reference_search"
                        className="mb-2 flex min-h-6 items-center text-sm font-medium text-slate-700"
                    >
                        Search {catalog.label.toLowerCase()}
                    </label>
                    <div className="relative">
                        <Search
                            size={16}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-3.5 left-3 text-slate-500"
                        />
                        <input
                            id="reference_search"
                            value={search}
                            onChange={(event) =>
                                set_search(event.currentTarget.value)
                            }
                            className={`${input_style} pl-9`}
                            placeholder="Search by name or details"
                        />
                    </div>
                </div>
            </div>
            {catalog.endpoint && catalog.note && (
                <p className="mb-3 text-sm text-slate-600">{catalog.note}</p>
            )}
            {!current ? (
                <ScreenLoading compact label="Loading reference data…" />
            ) : current.error ? (
                <div className="space-y-3">
                    <p role="alert" className="text-sm text-red-700">
                        {current.error}
                    </p>
                    <Button
                        variant="secondary"
                        onClick={() => set_attempt((value) => value + 1)}
                    >
                        Retry
                    </Button>
                </div>
            ) : (
                <>
                    <DataTable<ReferenceRow>
                        inventory
                        caption={catalog.label}
                        rows={visible_rows}
                        get_row_key={(row) => row.id}
                        empty_title={
                            query ? "No matching values" : "No values yet"
                        }
                        columns={[
                            {
                                id: "name",
                                header: catalog.name_label,
                                render: (row) => (
                                    <span className="wrap-anywhere">
                                        {row.name}
                                    </span>
                                ),
                            },
                            ...(catalog.detail
                                ? [
                                      {
                                          id: "detail",
                                          header: catalog.detail_label,
                                          render: (row: ReferenceRow) => (
                                              <span className="wrap-anywhere">
                                                  {row.detail || "—"}
                                              </span>
                                          ),
                                      },
                                  ]
                                : []),
                            ...(manages_reference_status(catalog)
                                ? [
                                      {
                                          id: "status",
                                          header: "Status",
                                          render: (row: ReferenceRow) => (
                                              <StatusBadge
                                                  tone={
                                                      row.enabled
                                                          ? "success"
                                                          : "neutral"
                                                  }
                                              >
                                                  {row.enabled
                                                      ? "Enabled"
                                                      : "Disabled"}
                                              </StatusBadge>
                                          ),
                                      },
                                      {
                                          id: "actions",
                                          header: "Action",
                                          render: (row: ReferenceRow) => (
                                              <div className="inline-flex flex-col items-start gap-1">
                                                  <span
                                                      title={
                                                          row.enabled
                                                              ? row.disabled_reason
                                                              : undefined
                                                      }
                                                  >
                                                      <Button
                                                          variant="secondary"
                                                          className="min-w-[7rem] whitespace-nowrap"
                                                          disabled={
                                                              row.enabled &&
                                                              row.can_disable ===
                                                                  false
                                                          }
                                                          aria-label={`${row.enabled ? "Disable" : "Enable"} ${row.name}`}
                                                          onClick={() => {
                                                              set_status_error(
                                                                  "",
                                                              );
                                                              set_status_row(
                                                                  row,
                                                              );
                                                          }}
                                                      >
                                                          {row.enabled ? (
                                                              <Ban
                                                                  size={16}
                                                                  aria-hidden="true"
                                                                  className="text-slate-500"
                                                              />
                                                          ) : (
                                                              <CheckCircle
                                                                  size={16}
                                                                  aria-hidden="true"
                                                                  className="text-[#087443]"
                                                              />
                                                          )}
                                                          {row.enabled
                                                              ? "Disable"
                                                              : "Enable"}
                                                      </Button>
                                                  </span>
                                                  {row.enabled &&
                                                      row.can_disable ===
                                                          false && (
                                                          <span className="max-w-48 text-xs text-slate-500">
                                                              {row.disabled_reason ||
                                                                  "Required value"}
                                                          </span>
                                                      )}
                                              </div>
                                          ),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                    <Pagination
                        {...footer}
                        item_label="value"
                        note={!catalog.endpoint ? catalog.note : undefined}
                    />
                </>
            )}
            {manages_reference_status(catalog) && (
                <p className="mt-4 text-xs leading-5 text-slate-500">
                    Enable or disable values without removing historical
                    records. Required workflow values are protected.
                </p>
            )}
            {status_row && manages_reference_status(catalog) && (
                <FormDialog
                    title={`${status_row.enabled ? "Disable" : "Enable"} ${catalog.singular}`}
                    max_width="xl"
                    is_busy={status_busy}
                    on_close={() => set_status_row(undefined)}
                >
                    <p className="text-sm text-slate-700">
                        {status_row.enabled
                            ? `Disable ${status_row.name}? Existing records will retain this value, but it will no longer be available for new selections.`
                            : `Enable ${status_row.name}? It will be available for new selections again.`}
                    </p>
                    {status_error && (
                        <p role="alert" className="mt-3 text-sm text-red-700">
                            {status_error}
                        </p>
                    )}
                    <div className="mt-5 flex justify-end gap-2">
                        <Button
                            variant="secondary"
                            disabled={status_busy}
                            onClick={() => set_status_row(undefined)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant={status_row.enabled ? "danger" : "primary"}
                            is_loading={status_busy}
                            onClick={() => void change_status()}
                        >
                            {status_row.enabled ? "Disable" : "Enable"}
                        </Button>
                    </div>
                </FormDialog>
            )}
            {adding && catalog.endpoint && current?.data && (
                <AddReferenceDialog
                    key={catalog.key}
                    catalog={catalog}
                    on_close={() => set_adding(false)}
                    on_saved={() => {
                        set_adding(false);
                        set_search("");
                        set_attempt((value) => value + 1);
                    }}
                />
            )}
        </Card>
    );
}
