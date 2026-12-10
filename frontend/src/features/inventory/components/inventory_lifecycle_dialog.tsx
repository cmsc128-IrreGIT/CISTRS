import DetailsList from "../../../shared/components/ui/details_list";
import FormDialog from "../../../shared/components/ui/form_dialog";
import { useState } from "react";
import type { InventoryItem } from "../types/inventory_types";
import {
    WorkflowActions,
    WorkflowError,
    WorkflowNotice,
} from "./inventory_workflow_fields";
import { INVENTORY_FORM_INPUT } from "../constants/inventory_form_constants";
import FormField from "../../../shared/components/forms/form_field";

export default function InventoryLifecycleDialog({
    item,
    restore = false,
    on_close,
    on_saved,
}: {
    item: InventoryItem;
    restore?: boolean;
    on_close: () => void;
    on_saved: (reason: string) => Promise<void>;
}) {
    const [reason, set_reason] = useState("");
    const [error, set_error] = useState<string | null>(null);
    const [is_saving, set_is_saving] = useState(false);

    async function confirm_lifecycle_change() {
        const normalized_reason = reason.trim();
        if (!restore && !normalized_reason) {
            set_error("Enter a reason to decommission this part.");
            return;
        }

        set_error(null);
        set_is_saving(true);
        try {
            await on_saved(normalized_reason);
            on_close();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not update this part’s status.",
            );
        } finally {
            set_is_saving(false);
        }
    }

    return (
        <FormDialog
            title={restore ? "Restore part?" : "Decommission part?"}
            compact
            on_close={on_close}
            is_busy={is_saving}
        >
            <div className="space-y-3 p-4 sm:px-5">
                {restore ? (
                    <WorkflowNotice>
                        Return this part to active inventory. Its previous
                        decommissioning event will remain in the audit trail.
                    </WorkflowNotice>
                ) : (
                    <p className="text-sm leading-relaxed text-slate-700">
                        This removes the part from active inventory. Existing
                        stock will be preserved. New stock receipts and aircraft
                        assignments will be blocked, but existing aircraft
                        assignments can still be returned and on-hand stock can
                        be reduced through a correction.
                    </p>
                )}
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <DetailsList
                        entries={[
                            {
                                id: "item",
                                label: "Item",
                                value: (
                                    <div>
                                        <p className="font-semibold">
                                            {item.part_name}
                                        </p>
                                        <p className="mt-0.5 text-xs font-normal text-slate-600">
                                            {item.part_number}
                                        </p>
                                    </div>
                                ),
                            },
                            {
                                id: "quantity",
                                label: "Available quantity",
                                value: `${item.total_quantity} ${item.unit_of_measure}`,
                            },
                        ]}
                    />
                </div>
                {!restore && (
                    <FormField
                        label="Reason for decommissioning"
                        required
                        hint="The reason is retained with the part and its audit record."
                    >
                        {(props) => (
                            <textarea
                                {...props}
                                placeholder={"e.g. Part damaged beyond repair"}
                                value={reason}
                                onChange={(event) => {
                                    set_reason(event.currentTarget.value);
                                    if (error) set_error(null);
                                }}
                                maxLength={500}
                                rows={3}
                                className={`${INVENTORY_FORM_INPUT} resize-y`}
                            />
                        )}
                    </FormField>
                )}
                <WorkflowError message={error} />
            </div>
            <WorkflowActions
                label={restore ? "Restore" : "Decommission"}
                tone={restore ? "success" : "danger"}
                type="button"
                on_cancel={on_close}
                on_confirm={() => void confirm_lifecycle_change()}
                is_saving={is_saving}
                disabled={!restore && !reason.trim()}
            />
        </FormDialog>
    );
}
