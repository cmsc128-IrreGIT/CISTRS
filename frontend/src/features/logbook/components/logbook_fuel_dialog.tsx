import FormSelect from "../../../shared/components/ui/form_select";
import { useId, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../../../shared/api/client";
import DatePicker from "../../../shared/components/forms/date_picker";
import { today_local } from "../../../shared/utils/local_date";
import FormField from "../../../shared/components/forms/form_field";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import { INVENTORY_FORM_INPUT } from "../../inventory/constants/inventory_form_constants";
import type { PersonnelEmployeeResponse } from "../../personnel/types/personnel_types";
import { logbook_service } from "../services/logbook_service";
import type {
    LogbookEmployee,
    LogbookFuelDraft,
    LogbookFuelInput,
    LogbookFuelTransaction,
} from "../types/logbook_types";
import { employee_name } from "../utils/logbook_entries";

type FieldName = keyof LogbookFuelDraft;
type FieldErrors = Partial<Record<FieldName, string>>;

export default function LogbookFuelDialog({
    transaction_types = [],
    sector_UUID,
    transaction,
    flight_date,
    on_close,
    on_saved,
}: {
    transaction_types?: string[];
    sector_UUID: string;
    transaction?: LogbookFuelTransaction;
    flight_date: string;
    on_close: () => void;
    on_saved: () => void;
}) {
    const fuel_type_suggestions_id = useId();
    const fuel_type_suggestions = [
        ...new Set(
            [
                "Uptake",
                ...transaction_types,
                transaction?.transaction_type ?? "",
            ]
                .map((value) => value.trim())
                .filter(Boolean),
        ),
    ].sort((a, b) => a.localeCompare(b));

    const [employees, set_employees] = useState<LogbookEmployee[]>([]);
    const [loading, set_loading] = useState(true);
    const [saving, set_saving] = useState(false);
    const [error, set_error] = useState("");
    const [field_errors, set_field_errors] = useState<FieldErrors>({});
    const [values, set_values] = useState({
        issued_to: transaction?.issued_to.emp_UUID ?? "",
        transaction_date: transaction?.transaction_date ?? flight_date,
        transaction_type: transaction?.transaction_type ?? "",
        quantity_gal: transaction ? String(transaction.quantity_gal) : "",
        remarks: transaction?.remarks ?? "",
    });

    useEffect(() => {
        let active = true;
        api<PersonnelEmployeeResponse[]>("/personnel/staff-lookup")
            .then((rows) => {
                if (!active) return;
                const records: LogbookEmployee[] = rows.map(
                    ({ emp_UUID, emp_number, f_name, l_name }) => ({
                        emp_UUID,
                        emp_number,
                        f_name,
                        l_name,
                    }),
                );
                if (
                    transaction &&
                    !records.some(
                        (row) =>
                            row.emp_UUID === transaction.issued_to.emp_UUID,
                    )
                )
                    records.push(transaction.issued_to);
                set_employees(records);
            })
            .catch((cause: unknown) => {
                if (active)
                    set_error(
                        cause instanceof Error
                            ? cause.message
                            : "Could not load active employees.",
                    );
            })
            .finally(() => {
                if (active) set_loading(false);
            });
        return () => {
            active = false;
        };
    }, [transaction]);

    function change_value(name: FieldName, value: string) {
        set_values((current) => ({ ...current, [name]: value }));
        set_field_errors((current) => ({ ...current, [name]: undefined }));
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) return;
        set_error("");
        const next_errors: FieldErrors = {};
        if (!values.issued_to) next_errors.issued_to = "Select an employee.";
        if (
            !values.transaction_date ||
            values.transaction_date > today_local()
        ) {
            next_errors.transaction_date =
                "Transaction date must be today or an earlier date.";
        }
        if (!values.transaction_type.trim()) {
            next_errors.transaction_type = "Enter a transaction type.";
        }
        const quantity = event.currentTarget.elements.namedItem("quantity_gal");
        if (quantity instanceof HTMLInputElement && !quantity.validity.valid) {
            next_errors.quantity_gal = quantity.validationMessage;
        }
        set_field_errors(next_errors);
        if (Object.keys(next_errors).length) return;
        const body: LogbookFuelInput = {
            issued_to: values.issued_to,
            transaction_date: values.transaction_date,
            transaction_type: values.transaction_type.trim(),
            quantity_gal: Number(values.quantity_gal),
            remarks: values.remarks.trim() || null,
        };
        set_saving(true);
        try {
            if (transaction)
                await logbook_service.update_fuel_transaction(
                    transaction.fuel_transaction_UUID,
                    body,
                );
            else await logbook_service.add_fuel_transaction(sector_UUID, body);
            on_saved();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Could not save the fuel transaction.",
            );
        } finally {
            set_saving(false);
        }
    }

    return (
        <FormDialog
            title={
                transaction ? "Edit fuel transaction" : "Add fuel transaction"
            }
            compact
            on_close={on_close}
            is_busy={saving}
        >
            <form onSubmit={submit} noValidate>
                <div className="grid gap-3 p-4 sm:grid-cols-2 sm:px-5">
                    {error && (
                        <p
                            role="alert"
                            className="sm:col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
                        >
                            {error}
                        </p>
                    )}
                    <FormField
                        label="Transaction date"
                        required
                        error={field_errors.transaction_date}
                    >
                        {(props) => (
                            <DatePicker
                                {...props}
                                name="transaction_date"
                                label="Transaction date"
                                value={values.transaction_date}
                                max_date={today_local()}
                                disabled={saving}
                                on_change={(date) =>
                                    change_value("transaction_date", date)
                                }
                                className={INVENTORY_FORM_INPUT}
                            />
                        )}
                    </FormField>
                    <FormField
                        label="Transaction type"
                        required
                        error={field_errors.transaction_type}
                    >
                        {(props) => (
                            <>
                                <input
                                    list={fuel_type_suggestions_id}
                                    placeholder="Enter or choose a type"
                                    {...props}
                                    required
                                    maxLength={50}
                                    value={values.transaction_type}
                                    disabled={saving}
                                    onChange={(event) =>
                                        change_value(
                                            "transaction_type",
                                            event.currentTarget.value,
                                        )
                                    }
                                    className={INVENTORY_FORM_INPUT}
                                />
                                <datalist id={fuel_type_suggestions_id}>
                                    {fuel_type_suggestions.map((type) => (
                                        <option key={type} value={type} />
                                    ))}
                                </datalist>
                            </>
                        )}
                    </FormField>
                    <FormField
                        label="Issued to"
                        required
                        error={field_errors.issued_to}
                    >
                        {(props) => (
                            <FormSelect
                                {...props}
                                required
                                value={values.issued_to}
                                disabled={loading || saving}
                                onChange={(event) =>
                                    change_value(
                                        "issued_to",
                                        event.currentTarget.value,
                                    )
                                }
                                className={INVENTORY_FORM_INPUT}
                            >
                                <option value="">
                                    {loading
                                        ? "Loading active employees…"
                                        : "Select an employee"}
                                </option>
                                {employees.map((row) => (
                                    <option
                                        key={row.emp_UUID}
                                        value={row.emp_UUID}
                                    >
                                        {employee_name(row)} ({row.emp_number})
                                    </option>
                                ))}
                            </FormSelect>
                        )}
                    </FormField>
                    <FormField
                        label="Quantity (gal)"
                        required
                        error={field_errors.quantity_gal}
                    >
                        {(props) => (
                            <input
                                placeholder="0.00"
                                {...props}
                                name="quantity_gal"
                                type="number"
                                min="0.01"
                                step="0.01"
                                required
                                value={values.quantity_gal}
                                disabled={saving}
                                onChange={(event) =>
                                    change_value(
                                        "quantity_gal",
                                        event.currentTarget.value,
                                    )
                                }
                                className={INVENTORY_FORM_INPUT}
                            />
                        )}
                    </FormField>
                    <div className="sm:col-span-2">
                        <FormField label="Remarks">
                            {(props) => (
                                <textarea
                                    placeholder="Enter remarks (optional)"
                                    {...props}
                                    rows={3}
                                    maxLength={500}
                                    value={values.remarks}
                                    disabled={saving}
                                    onChange={(event) =>
                                        set_values({
                                            ...values,
                                            remarks: event.currentTarget.value,
                                        })
                                    }
                                    className={`${INVENTORY_FORM_INPUT} resize-y`}
                                />
                            )}
                        </FormField>
                    </div>
                </div>
                <div className="flex justify-end gap-2 border-t border-slate-200 p-4 sm:px-5">
                    <Button
                        type="button"
                        variant="secondary"
                        className="mr-auto"
                        onClick={on_close}
                        disabled={saving}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        is_loading={saving}
                        disabled={loading || !employees.length}
                    >
                        {transaction
                            ? "Update transaction"
                            : "Save transaction"}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}
