import FormSelect from "../../../shared/components/ui/form_select";
import { useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import Button from "../../../shared/components/ui/button";
import DetailsList from "../../../shared/components/ui/details_list";
import FormDialog from "../../../shared/components/ui/form_dialog";
import FormField from "../../../shared/components/forms/form_field";
import StatusBadge from "../../../shared/components/ui/status_badge";
import { INVENTORY_FORM_INPUT } from "../constants/inventory_form_constants";
import {
    REQUEST_STATUS_LABELS,
    STOCK_PREVIEW_NOTICE,
    STOCK_WORKFLOW_DIALOG_CONTENT,
} from "../constants/inventory_workflow_constants";
import useInventoryLocations from "../hooks/use_inventory_locations";
import {
    create_restock_request,
    decide_restock_request,
} from "../services/inventory_services";
import type {
    InventoryItem,
    InventoryRequestPreview,
    InventoryRequestDecision,
} from "../types/inventory_types";
import { format_signed_quantity } from "../utils/stock_history";
import {
    inventory_location_label,
    inventory_request_date,
    inventory_request_today,
    inventory_request_date_is_valid,
} from "../utils/inventory_workflows";
import {
    WorkflowActions,
    WorkflowError,
    WorkflowInput,
    WorkflowDateField,
    WorkflowNotice,
    WorkflowSelect,
} from "./inventory_workflow_fields";

export function RequestStockDialog({
    items,
    on_close,
    on_saved,
}: {
    items: InventoryItem[];
    on_close: () => void;
    on_saved: () => void;
}) {
    const [error, set_error] = useState<string | null>(null);
    const [is_saving, set_is_saving] = useState(false);
    const saving = useRef(false);

    const locations = useInventoryLocations();

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving.current) return;
        const values = new FormData(event.currentTarget);
        const reason = String(values.get("reason") ?? "").trim();
        const needed_by = String(values.get("needed_by") ?? "").trim();
        if (!inventory_request_date_is_valid(needed_by)) {
            set_error("Required-by date must be today or later.");
            return;
        }
        if (!reason) {
            set_error("Enter a reason for the request.");
            return;
        }
        const part = items.find(
            (item) => item.part_UUID === values.get("part_UUID"),
        );
        if (!part) {
            set_error("Select an item for this request.");
            return;
        }
        const location = locations.locations.find(
            (row) => row.location_UUID === values.get("location_UUID"),
        );
        if (!location) {
            set_error("Select a delivery location.");
            return;
        }
        saving.current = true;
        set_is_saving(true);
        set_error(null);
        try {
            await create_restock_request({
                part_UUID: part.part_UUID,
                location_UUID: location.location_UUID,
                quantity: Number(values.get("quantity")),
                needed_by,
                reason,
            });
            on_saved();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not submit the request.",
            );
        } finally {
            saving.current = false;
            set_is_saving(false);
        }
    }

    return (
        <FormDialog
            title="Request stock"
            title_help="Requests are saved and sent for review."
            title_help_label="Help with stock requests"
            compact
            on_close={on_close}
            is_busy={is_saving}
        >
            <form onSubmit={submit}>
                <fieldset
                    className={STOCK_WORKFLOW_DIALOG_CONTENT}
                    disabled={is_saving}
                >
                    <WorkflowError message={error} />
                    <WorkflowError message={locations.error} />
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-1">
                        <h3 className="text-base font-bold text-[#0b2238]">
                            Request details
                        </h3>
                        <p
                            data-request-required-indicator
                            className="text-xs text-slate-500"
                        >
                            <span className="text-red-700">*</span> Required
                            fields
                        </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <FormField label="Item" required>
                            {(props) => (
                                <FormSelect
                                    {...props}
                                    name="part_UUID"
                                    defaultValue=""
                                    className={INVENTORY_FORM_INPUT}
                                >
                                    <option value="">Select an item</option>
                                    {items.map((item) => (
                                        <option
                                            key={item.part_UUID}
                                            value={item.part_UUID}
                                        >
                                            {item.part_name} ·{" "}
                                            {item.part_number}
                                        </option>
                                    ))}
                                </FormSelect>
                            )}
                        </FormField>
                        <WorkflowInput
                            name="quantity"
                            label="Quantity requested"
                            type="number"
                            required
                        />
                        <WorkflowDateField
                            name="needed_by"
                            label="Required by"
                            default_value={inventory_request_today()}
                            min_date={inventory_request_today()}
                            required
                        />
                        <WorkflowSelect
                            label="Location / Storage area"
                            name="location_UUID"
                            required
                        >
                            <option value="">Select a delivery location</option>
                            {locations.locations.map((location) => (
                                <option
                                    key={location.location_UUID}
                                    value={location.location_UUID}
                                >
                                    {inventory_location_label(location)}
                                </option>
                            ))}
                        </WorkflowSelect>
                        <div className="sm:col-span-2">
                            <WorkflowInput
                                name="reason"
                                label="Reason"
                                required
                                multiline
                            />
                        </div>
                    </div>
                </fieldset>
                <WorkflowActions
                    label="Submit request"
                    is_saving={is_saving}
                    disabled={
                        locations.is_loading || !locations.locations.length
                    }
                    on_cancel={on_close}
                />
            </form>
        </FormDialog>
    );
}

export function RequestDetailsDialog({
    request,
    can_review,
    on_close,
    on_reviewed,
}: {
    request: InventoryRequestPreview;
    can_review: boolean;
    on_close: () => void;
    on_reviewed: (status: InventoryRequestDecision["status"]) => void;
}) {
    const [returning, set_returning] = useState(false);
    const [error, set_error] = useState<string | null>(null);
    const [is_saving, set_is_saving] = useState(false);
    const saving = useRef(false);
    const correction = request.kind === "CORRECTION";
    const reviewable = can_review && request.status === "PENDING";
    const unit = request.part.unit_of_measure;
    const title = returning
        ? "Reject request"
        : correction
          ? reviewable
              ? "Review stock correction"
              : "Stock correction details"
          : reviewable
            ? "Review restock request"
            : "Restock request details";

    async function decide(decision: InventoryRequestDecision) {
        if (saving.current || !reviewable) return;
        saving.current = true;
        set_is_saving(true);
        set_error(null);
        try {
            await decide_restock_request(request.request_UUID, decision);
            on_reviewed(decision.status);
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not review the request.",
            );
        } finally {
            saving.current = false;
            set_is_saving(false);
        }
    }

    function return_request(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const review_note = String(data.get("review_note") ?? "").trim();
        if (!review_note) {
            set_error("Enter a reason for rejecting this request.");
            return;
        }
        void decide({ status: "RETURNED", review_note });
    }

    return (
        <FormDialog
            title={title}
            compact
            on_close={on_close}
            is_busy={is_saving}
        >
            <form onSubmit={return_request}>
                <div className={STOCK_WORKFLOW_DIALOG_CONTENT}>
                    <WorkflowError message={error} />
                    <StatusBadge
                        tone={
                            request.status === "APPROVED"
                                ? "success"
                                : request.status === "RETURNED" && !correction
                                  ? "danger"
                                  : "warning"
                        }
                    >
                        {request.status === "RETURNED" && !correction
                            ? "Rejected"
                            : REQUEST_STATUS_LABELS[request.status]}
                    </StatusBadge>
                    <WorkflowNotice>
                        {correction
                            ? STOCK_PREVIEW_NOTICE
                            : `This request is ${request.status.toLowerCase()}.`}
                    </WorkflowNotice>
                    <div className="rounded-md bg-slate-100 p-4">
                        <DetailsList
                            entries={[
                                {
                                    id: "item",
                                    label: "Item",
                                    value: request.part.part_name,
                                },
                                {
                                    id: "quantity",
                                    label: correction
                                        ? "Counted quantity"
                                        : "Quantity requested",
                                    value: `${request.quantity} ${unit}`,
                                },
                                ...(correction
                                    ? [
                                          {
                                              id: "balance",
                                              label: "Recorded quantity",
                                              value: `${request.recorded_quantity ?? 0} ${unit}`,
                                          },
                                          {
                                              id: "change",
                                              label: "Proposed change",
                                              value: `${format_signed_quantity(request.quantity - (request.recorded_quantity ?? 0))} ${unit}`,
                                          },
                                          {
                                              id: "location",
                                              label: "Location / Storage area",
                                              value: request.location
                                                  ? inventory_location_label(
                                                        request.location,
                                                    )
                                                  : "—",
                                          },
                                          {
                                              id: "reference",
                                              label: "Supporting reference",
                                              value: request.reference || "—",
                                          },
                                      ]
                                    : [
                                          {
                                              id: "location",
                                              label: "Location / Storage area",
                                              value: request.location
                                                  ? inventory_location_label(
                                                        request.location,
                                                    )
                                                  : "Not recorded",
                                          },
                                          {
                                              id: "needed",
                                              label: "Required by",
                                              value: inventory_request_date(
                                                  request.needed_by,
                                              ),
                                          },
                                          {
                                              id: "date",
                                              label: "Date requested",
                                              value: inventory_request_date(
                                                  request.created_at,
                                              ),
                                          },
                                      ]),
                                {
                                    id: "requester",
                                    label: "Requested by",
                                    value: request.requester,
                                },
                                {
                                    id: "reason",
                                    label: "Reason",
                                    value: request.reason,
                                },
                                ...(request.reviewer
                                    ? [
                                          {
                                              id: "reviewer",
                                              label: "Reviewed by",
                                              value: request.reviewer,
                                          },
                                          {
                                              id: "reviewed",
                                              label: "Reviewed on",
                                              value: inventory_request_date(
                                                  request.reviewed_at,
                                              ),
                                          },
                                      ]
                                    : []),
                                ...(request.review_note
                                    ? [
                                          {
                                              id: "note",
                                              label: "Review note",
                                              value: request.review_note,
                                          },
                                      ]
                                    : []),
                            ]}
                        />
                    </div>
                    {returning && (
                        <WorkflowInput
                            name="review_note"
                            label="Reason for rejection"
                            required
                            multiline
                        />
                    )}
                </div>
                {reviewable ? (
                    <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                        <Button
                            variant="secondary"
                            className="mr-auto"
                            disabled={is_saving}
                            onClick={() => {
                                if (returning) {
                                    set_returning(false);
                                    set_error(null);
                                } else on_close();
                            }}
                        >
                            Cancel
                        </Button>
                        {returning ? (
                            <Button
                                type="submit"
                                variant="danger"
                                is_loading={is_saving}
                            >
                                Reject request
                            </Button>
                        ) : (
                            <>
                                <Button
                                    variant="danger"
                                    disabled={is_saving}
                                    onClick={() => {
                                        set_error(null);
                                        set_returning(true);
                                    }}
                                >
                                    Reject
                                </Button>
                                <Button
                                    className="bg-emerald-700! hover:bg-emerald-800!"
                                    is_loading={is_saving}
                                    onClick={() =>
                                        void decide({ status: "APPROVED" })
                                    }
                                >
                                    Approve request
                                </Button>
                            </>
                        )}
                    </div>
                ) : (
                    <div className="flex justify-end border-t border-slate-200 px-4 py-3 sm:px-5">
                        <Button onClick={on_close} className="bg-[#0b2238]!">
                            Close
                        </Button>
                    </div>
                )}
            </form>
        </FormDialog>
    );
}

export function RequestResultDialog({
    message,
    on_close,
}: {
    message: string;
    on_close: () => void;
}) {
    return (
        <FormDialog title={message} compact on_close={on_close}>
            <div className="flex flex-col items-center gap-4 p-5 text-center">
                <CheckCircle2
                    className="text-emerald-700"
                    size={32}
                    aria-hidden="true"
                />
                <p className="text-sm text-slate-600">
                    The request has been saved.
                </p>
                <Button onClick={on_close} className="bg-[#0b2238]!">
                    Done
                </Button>
            </div>
        </FormDialog>
    );
}
