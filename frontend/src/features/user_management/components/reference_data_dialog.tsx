import FormSelect from "../../../shared/components/ui/form_select";
import { useRef, useState, type SubmitEvent } from "react";
import { toast } from "sonner";
import { api } from "../../../shared/api/client";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import {
    changedFormField,
    usePersistedForm,
} from "../../../shared/hooks/use_persist_forms";
import { account_field_style } from "../config/user_management_config";

const kinds = {
    "flight-types": { label: "Flight type", name: "type_name" },
    "flight-statuses": { label: "Flight status", name: "status_name" },
    "delay-categories": { label: "Delay category", name: "category_name" },
    "personnel-categories": {
        label: "Personnel category",
        name: "category_name",
    },
    locations: { label: "Inventory location", name: "location_name" },
    suppliers: { label: "Supplier", name: "organization_name" },
    manufacturers: { label: "Manufacturer", name: "organization_name" },
} as const;

export default function ReferenceDataDialog({
    on_close,
}: {
    on_close: () => void;
}) {
    const [draft, set_draft, { clear }] = usePersistedForm(
        "reference-data:create",
        { kind: "flight-types" as keyof typeof kinds, name: "", secondary: "" },
        { storage: "session" },
    );
    const { kind } = draft;
    const [error, set_error] = useState("");
    const [busy, set_busy] = useState(false);
    const pending = useRef(false);
    const organization = kind === "suppliers" || kind === "manufacturers";
    const secondary = organization
        ? {
              key: "organization_location",
              label: "Organization location",
              max: 150,
              required: true,
          }
        : kind === "locations"
          ? {
                key: "storage_area",
                label: "Storage area",
                max: 100,
                required: true,
            }
          : {
                key: "description",
                label: "Description",
                max: 500,
                required: false,
            };

    async function save(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending.current) return;
        const data = new FormData(event.currentTarget);
        const name = String(data.get("name") ?? "").trim();
        const extra = String(data.get("secondary") ?? "").trim();
        if (!name || (secondary.required && !extra)) {
            set_error("Fill in the required fields.");
            return;
        }
        pending.current = true;
        set_busy(true);
        set_error("");
        try {
            await api(`/admin/${kind}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    [kinds[kind].name]: name,
                    ...(extra ? { [secondary.key]: extra } : {}),
                }),
            });
            clear();
            toast.success(`${kinds[kind].label} added`, {
                position: "top-right",
            });
            on_close();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not add the entry.",
            );
        } finally {
            pending.current = false;
            set_busy(false);
        }
    }

    function discard() {
        clear();
        on_close();
    }

    return (
        <FormDialog
            title="Add reference data"
            compact
            is_busy={busy}
            on_close={discard}
        >
            <form
                onSubmit={save}
                onChange={(event) => {
                    const field = changedFormField(event);
                    if (field?.name !== "name" && field?.name !== "secondary")
                        return;
                    const { name, value } = field;
                    set_draft((current) => ({ ...current, [name]: value }));
                }}
            >
                <fieldset disabled={busy} className="space-y-4 p-4 sm:px-5">
                    <legend className="sr-only">Reference data</legend>
                    <FormField label="Entry type">
                        {(props) => (
                            <FormSelect
                                {...props}
                                value={kind}
                                className={account_field_style}
                                onChange={(event) => {
                                    set_draft({
                                        kind: event.currentTarget
                                            .value as keyof typeof kinds,
                                        name: "",
                                        secondary: "",
                                    });
                                    set_error("");
                                }}
                            >
                                {Object.entries(kinds).map(([key, item]) => (
                                    <option key={key} value={key}>
                                        {item.label}
                                    </option>
                                ))}
                            </FormSelect>
                        )}
                    </FormField>
                    {error && (
                        <p role="alert" className="text-sm text-red-700">
                            {error}
                        </p>
                    )}
                    <div key={kind} className="space-y-4">
                        <FormField
                            label={
                                organization
                                    ? "Organization name"
                                    : `${kinds[kind].label} name`
                            }
                            required
                        >
                            {(props) => (
                                <input
                                    {...props}
                                    placeholder={
                                        (
                                            {
                                                "Organization name":
                                                    "e.g. Example Aviation Supply",
                                                "Flight type name":
                                                    "e.g. Training flight",
                                                "Flight status name":
                                                    "e.g. Completed",
                                                "Delay category name":
                                                    "e.g. Weather",
                                                "Personnel category name":
                                                    "e.g. Flight crew",
                                                "Inventory location name":
                                                    "e.g. Main storeroom",
                                            } as Record<string, string>
                                        )[
                                            organization
                                                ? "Organization name"
                                                : `${kinds[kind].label} name`
                                        ]
                                    }
                                    name="name"
                                    defaultValue={draft.name}
                                    maxLength={organization ? 150 : 100}
                                    className={account_field_style}
                                />
                            )}
                        </FormField>
                        <FormField
                            label={secondary.label}
                            required={secondary.required}
                        >
                            {(props) =>
                                secondary.required ? (
                                    <input
                                        {...props}
                                        placeholder={
                                            (
                                                {
                                                    "Organization location":
                                                        "e.g. Bacolod City",
                                                    "Storage area":
                                                        "e.g. Shelf A-01",
                                                    Description:
                                                        "e.g. Replacement part for scheduled maintenance",
                                                } as Record<string, string>
                                            )[secondary.label]
                                        }
                                        name="secondary"
                                        defaultValue={draft.secondary}
                                        maxLength={secondary.max}
                                        className={account_field_style}
                                    />
                                ) : (
                                    <textarea
                                        {...props}
                                        placeholder={
                                            (
                                                {
                                                    "Organization location":
                                                        "e.g. Bacolod City",
                                                    "Storage area":
                                                        "e.g. Shelf A-01",
                                                    Description:
                                                        "e.g. Replacement part for scheduled maintenance",
                                                } as Record<string, string>
                                            )[secondary.label]
                                        }
                                        name="secondary"
                                        defaultValue={draft.secondary}
                                        maxLength={secondary.max}
                                        className={account_field_style}
                                    />
                                )
                            }
                        </FormField>
                    </div>
                </fieldset>
                <div className="flex justify-end gap-2 border-t border-slate-200 p-4 sm:px-5">
                    <Button
                        variant="secondary"
                        className="mr-auto"
                        disabled={busy}
                        onClick={discard}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        is_loading={busy}
                        className="bg-[#152e45]! hover:bg-[#203f59]!"
                    >
                        Save entry
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}
