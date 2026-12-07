import { MessageSquare, Info, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { toast } from "sonner";
import { api } from "../../../shared/api/client";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import StyledSelect from "../../../shared/components/ui/styled_select";
import type { PersonnelRecord } from "../types/personnel_types";

const categories = [
    "Personal information",
    "Work information",
    "Contact information",
    "Licenses",
    "Training",
    "Medical",
    "Documents",
    "Flight hours",
    "Other",
];

export default function PersonnelCorrectionRequest({
    person,
    pilot,
}: {
    person: Pick<PersonnelRecord, "id" | "name" | "employee_number">;
    pilot: boolean;
}) {
    const [open, set_open] = useState(false);
    const [category, set_category] = useState("");
    const [correction, set_correction] = useState("");
    const [error, set_error] = useState<string | null>(null);
    const [saving, set_saving] = useState(false);
    const busy = useRef(false);
    function reset() {
        set_category("");
        set_correction("");
        set_error(null);
    }
    function close() {
        if (busy.current) return;
        set_open(false);
        reset();
    }
    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy.current || !category || !correction.trim()) return;
        busy.current = true;
        set_saving(true);
        set_error(null);
        try {
            await api<{ notification_UUID: string }>(
                `/personnel/record-view/${encodeURIComponent(person.id)}/correction-request`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        category,
                        correction: correction.trim(),
                    }),
                },
            );
            toast.success("Correction request sent");
            set_open(false);
            reset();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Unable to send the request. Please try again.",
            );
        } finally {
            busy.current = false;
            set_saving(false);
        }
    }
    return (
        <>
            <Button variant="secondary" onClick={() => set_open(true)}>
                <MessageSquare size={16} aria-hidden="true" /> Request
                correction
            </Button>
            {open && (
                <FormDialog
                    title="Request correction"
                    compact
                    is_busy={saving}
                    on_close={close}
                >
                    <form
                        onSubmit={submit}
                        className="correction-request-form-polished"
                    >
                        <div className="space-y-5 px-4 py-5 sm:px-5">
                            <p className="text-sm leading-relaxed text-slate-600">
                                Let your personnel administrator know what needs
                                to be corrected in your record.
                            </p>
                            <div className="flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#526273] ring-1 ring-slate-200">
                                    <UserRound size={19} aria-hidden="true" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium text-slate-500">
                                        Personnel
                                    </p>
                                    <p className="wrap-anywhere text-sm font-semibold leading-snug text-[#0b2238]">
                                        {person.name}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        {person.employee_number}
                                    </p>
                                </div>
                            </div>
                            <FormField label="Correction category" required>
                                {(props) => (
                                    <StyledSelect
                                        {...props}
                                        name="category"
                                        value={category}
                                        on_change={set_category}
                                        options={[
                                            {
                                                value: "",
                                                label: "Select category",
                                            },
                                            ...categories
                                                .filter(
                                                    (value) =>
                                                        pilot ||
                                                        value !==
                                                            "Flight hours",
                                                )
                                                .map((value) => ({
                                                    value,
                                                    label: value,
                                                })),
                                        ]}
                                        placeholder="Select category"
                                        disabled={saving}
                                    />
                                )}
                            </FormField>
                            <FormField
                                label="Requested correction"
                                required
                                hint={`${correction.length}/1000 characters`}
                            >
                                {(props) => (
                                    <textarea
                                        {...props}
                                        name="correction"
                                        value={correction}
                                        onChange={(event) =>
                                            set_correction(event.target.value)
                                        }
                                        maxLength={1000}
                                        rows={4}
                                        disabled={saving}
                                        placeholder="Which detail is incorrect? What should it be instead?"
                                        className="block min-h-28 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-[#0b2238] placeholder:text-slate-400 transition-colors hover:border-slate-400 focus:border-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-[#1d4ed8] disabled:bg-slate-50"
                                    />
                                )}
                            </FormField>
                            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                                <Info
                                    size={17}
                                    aria-hidden="true"
                                    className="mt-0.5 shrink-0 text-[#526273]"
                                />
                                <div className="min-w-0 space-y-1 text-xs leading-relaxed text-slate-600">
                                    <p className="font-medium text-[#0b2238]">
                                        What happens next?
                                    </p>
                                    <p>
                                        Your administrator receives an in-app
                                        notification. Your record stays
                                        unchanged until reviewed.
                                    </p>
                                    <p>
                                        Do not include passwords or unnecessary
                                        sensitive information.
                                    </p>
                                </div>
                            </div>
                            {error && (
                                <p
                                    role="alert"
                                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-700"
                                >
                                    {error}
                                </p>
                            )}
                        </div>
                        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
                            <Button
                                variant="secondary"
                                disabled={saving}
                                onClick={close}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                is_loading={saving}
                                disabled={!category || !correction.trim()}
                                className="bg-[#0b2238]! hover:bg-[#193951]!"
                            >
                                Send request
                            </Button>
                        </div>
                    </form>
                </FormDialog>
            )}
        </>
    );
}
