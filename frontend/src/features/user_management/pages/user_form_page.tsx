import { usePersistedForm } from "../../../shared/hooks/use_persist_forms";
import { useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import FormField from "../../../shared/components/forms/form_field";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import {
    account_action_style,
    account_field_style,
    account_statuses,
} from "../config/user_management_config";
import useUserManagement from "../hooks/use_user_management";
import {
    create_account,
    change_account_position,
    list_account_access,
    list_eligible_employees,
    replace_position_features,
    update_account,
} from "../services/user_account_service";
import type { UserAccount } from "../types/user_account";
import { account_name } from "../types/user_account";

const form_body = "space-y-4 px-4 py-4 sm:px-5";
const form_footer =
    "flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5";

function same_feature_ids(current: string[], next: string[]) {
    const current_ids = new Set(current);
    const next_ids = new Set(next);
    return (
        current_ids.size === next_ids.size &&
        [...current_ids].every((id) => next_ids.has(id))
    );
}

export default function UserFormPage() {
    const { user_id } = useParams();
    const workspace = useUserManagement();
    const navigate = useNavigate();

    if (!user_id)
        return (
            <CreateAccountDialog
                on_close={() => void navigate("/users", { replace: true })}
            />
        );
    const account = workspace.accounts.find(
        ({ account_UUID }) => account_UUID === user_id,
    );
    const account_path = `/users/${encodeURIComponent(user_id)}`;
    if (!account || user_id === workspace.owner)
        return <Navigate to={account_path} replace />;
    return (
        <EditAccessDialog
            key={user_id}
            account={account}
            on_close={() => void navigate(account_path, { replace: true })}
        />
    );
}

function CreateAccountDialog({ on_close }: { on_close: () => void }) {
    const workspace = useUserManagement();
    const [eligible, set_eligible] =
        useState<Awaited<ReturnType<typeof list_eligible_employees>>>();
    const [load_error, set_load_error] = useState("");
    const [attempt, set_attempt] = useState(0);
    const [{ selected, username }, set_draft, { clear }] = usePersistedForm(
        "users:create",
        { selected: "", username: "" },
        { storage: "local" },
    );
    const [error, set_error] = useState("");
    const [pending, set_pending] = useState(false);
    const saving = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        void list_eligible_employees(controller.signal)
            .then((rows) => {
                if (!controller.signal.aborted) set_eligible(rows);
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted)
                    set_load_error(
                        cause instanceof Error
                            ? cause.message
                            : "Unable to load personnel.",
                    );
            });
        return () => controller.abort();
    }, [attempt]);

    const person = eligible?.find(({ id }) => id === selected);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!person || saving.current) return;
        const data = new FormData(event.currentTarget);
        const username = String(data.get("username") ?? "")
            .trim()
            .toLowerCase();
        const password = String(data.get("password") ?? "");
        if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
            set_error(
                "Use 3–50 letters, numbers, periods, underscores, or hyphens for the username.",
            );
            return;
        }
        if (
            password.length < 8 ||
            new TextEncoder().encode(password).length > 72 ||
            !/[A-Za-z]/.test(password) ||
            !/[0-9]/.test(password)
        ) {
            set_error(
                "Use at least 8 characters and at most 72 bytes, with a letter and a number.",
            );
            return;
        }
        saving.current = true;
        set_pending(true);
        set_error("");
        try {
            await create_account({ emp_UUID: person.id, username, password });
            clear();
            toast.success("Account created", { position: "bottom-right" });
            workspace.reload();
            on_close();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Unable to create the account.",
            );
        } finally {
            saving.current = false;
            set_pending(false);
        }
    }

    function discard() {
        clear();
        on_close();
    }

    return (
        <FormDialog
            title="Create user account"
            compact
            is_busy={pending}
            on_close={discard}
        >
            <form onSubmit={submit}>
                <div className={form_body}>
                    {load_error ? (
                        <>
                            <p role="alert" className="text-sm text-red-700">
                                {load_error}
                            </p>
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    set_load_error("");
                                    set_attempt((value) => value + 1);
                                }}
                            >
                                Retry
                            </Button>
                        </>
                    ) : !eligible ? (
                        <ScreenLoading compact label="Loading personnel…" />
                    ) : !eligible.length ? (
                        <p role="status" className="text-sm text-slate-600">
                            No active employees without an account are
                            available. A new hire needs an active personnel
                            record before an account can be created.
                        </p>
                    ) : (
                        <>
                            <p className="text-xs text-slate-600">
                                <span className="text-red-700">*</span>{" "}
                                indicates a required field.
                            </p>
                            <fieldset
                                disabled={pending}
                                className="grid min-w-0 gap-3 sm:grid-cols-2"
                            >
                                <FormField label="Existing employee" required>
                                    {(props) => (
                                        <select
                                            {...props}
                                            value={selected}
                                            className={account_field_style}
                                            onChange={(event) =>
                                                set_draft({
                                                    selected:
                                                        event.currentTarget
                                                            .value,
                                                    username,
                                                })
                                            }
                                        >
                                            <option value="">
                                                Select personnel
                                            </option>
                                            {eligible.map(
                                                ({
                                                    id,
                                                    name,
                                                    employee_number,
                                                }) => (
                                                    <option key={id} value={id}>
                                                        {name} ·{" "}
                                                        {employee_number}
                                                    </option>
                                                ),
                                            )}
                                        </select>
                                    )}
                                </FormField>
                                <FormField label="Username" required>
                                    {(props) => (
                                        <input
                                            {...props}
                                            name="username"
                                            value={username}
                                            onChange={(event) =>
                                                set_draft({
                                                    selected,
                                                    username:
                                                        event.currentTarget
                                                            .value,
                                                })
                                            }
                                            minLength={3}
                                            maxLength={50}
                                            placeholder="e.g. first.last"
                                            autoCapitalize="none"
                                            autoComplete="off"
                                            className={account_field_style}
                                        />
                                    )}
                                </FormField>
                                <FormField
                                    label="Temporary password"
                                    required
                                    hint="Use a letter and a number."
                                >
                                    {(props) => (
                                        <input
                                            {...props}
                                            name="password"
                                            type="password"
                                            minLength={8}
                                            maxLength={72}
                                            placeholder="Enter temporary password"
                                            autoComplete="new-password"
                                            className={account_field_style}
                                        />
                                    )}
                                </FormField>
                                <FormField label="Account status">
                                    {(props) => (
                                        <input
                                            {...props}
                                            readOnly
                                            value="Active"
                                            className={account_field_style}
                                        />
                                    )}
                                </FormField>
                            </fieldset>
                            <div className="rounded-lg bg-slate-100 p-3 text-sm">
                                <p className="font-semibold text-[#0b2238]">
                                    Assigned access
                                </p>
                                <p className="mt-1 text-slate-600">
                                    {person?.position ||
                                        "Select a person to see their position."}
                                </p>
                                {person && (
                                    <p className="mt-1 text-slate-600">
                                        Workspace access is assigned by the
                                        employee’s position.
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-red-700">
                            {error}
                        </p>
                    )}
                </div>
                <div className={form_footer}>
                    <Button
                        variant="secondary"
                        className="mr-auto"
                        disabled={pending}
                        onClick={discard}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        disabled={pending || !person}
                        className={account_action_style}
                    >
                        {pending ? "Creating…" : "Create account"}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}

function EditAccessDialog({
    account,
    on_close,
}: {
    account: UserAccount;
    on_close: () => void;
}) {
    const workspace = useUserManagement();
    const [access, set_access] =
        useState<Awaited<ReturnType<typeof list_account_access>>>();
    const [load_error, set_load_error] = useState("");
    const [username, set_username] = useState(account.username);
    const [status, set_status] = useState(account.account_status);
    const [position_uuid, set_position_uuid] = useState(
        account.employee.position?.position_UUID ?? "",
    );
    const current_position_uuid =
        account.employee.position?.position_UUID ?? "";
    const [feature_uuids, set_feature_uuids] = useState<string[]>([]);
    const [error, set_error] = useState("");
    const [pending, set_pending] = useState(false);
    const selected_position = access?.positions.find(
        (position) => position.position_UUID === position_uuid,
    );
    const selected_feature_uuids =
        selected_position?.features.map((item) => item.feature_UUID) ?? [];
    const username_changed = username.trim().toLowerCase() !== account.username;
    const status_changed = status !== account.account_status;
    const position_changed = position_uuid !== current_position_uuid;
    const feature_access_changed =
        Boolean(selected_position) &&
        !same_feature_ids(selected_feature_uuids, feature_uuids);
    const has_changes =
        username_changed ||
        status_changed ||
        position_changed ||
        feature_access_changed;

    useEffect(() => {
        const controller = new AbortController();
        void list_account_access(controller.signal)
            .then((rows) => {
                if (controller.signal.aborted) return;
                set_access(rows);
                const position_uuid = account.employee.position?.position_UUID;
                const position = rows.positions.find(
                    (item) => item.position_UUID === position_uuid,
                );
                set_feature_uuids(
                    position?.features.map((item) => item.feature_UUID) ?? [],
                );
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted)
                    set_load_error(
                        cause instanceof Error
                            ? cause.message
                            : "Unable to load access settings.",
                    );
            });
        return () => controller.abort();
    }, [account.employee.position?.position_UUID]);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const next_status = account_statuses.find(
            (value) => value === data.get("status"),
        ) as "Active" | "Inactive" | "Locked" | undefined;
        if (!access || !next_status || !selected_position) return;
        if (!feature_uuids.length) {
            set_error("A position must keep at least one feature.");
            return;
        }
        const account_updates: {
            username?: string;
            account_status?: "Active" | "Inactive" | "Locked";
        } = {};
        if (username_changed)
            account_updates.username = username.trim().toLowerCase();
        if (next_status !== account.account_status)
            account_updates.account_status = next_status;

        const next_position_changed = position_uuid !== current_position_uuid;
        const next_feature_access_changed = !same_feature_ids(
            selected_feature_uuids,
            feature_uuids,
        );
        if (
            !Object.keys(account_updates).length &&
            !next_position_changed &&
            !next_feature_access_changed
        ) {
            on_close();
            return;
        }

        set_pending(true);
        set_error("");
        try {
            if (Object.keys(account_updates).length)
                await update_account(account.account_UUID, account_updates);
            if (next_position_changed)
                await change_account_position(
                    account.account_UUID,
                    position_uuid,
                );
            if (next_feature_access_changed)
                await replace_position_features(position_uuid, feature_uuids);
            toast.success("Account access updated", {
                position: "bottom-right",
            });
            workspace.reload();
            on_close();
        } catch (cause) {
            set_error(
                cause instanceof Error
                    ? cause.message
                    : "Unable to update account access.",
            );
        } finally {
            set_pending(false);
        }
    }

    function discard() {
        on_close();
    }

    return (
        <FormDialog
            title="Edit account access"
            compact
            is_busy={pending}
            on_close={discard}
        >
            <form onSubmit={submit}>
                <div className={form_body}>
                    <p className="text-sm font-semibold">
                        {account_name(account)} · {account.employee.emp_number}
                    </p>
                    <p className="rounded-lg bg-blue-50 p-3 text-sm text-slate-700">
                        Availability is standard for active employees. Other
                        feature permissions are assigned by position. Changing
                        them affects everyone assigned to the selected position.
                    </p>
                    {load_error ? (
                        <p role="alert" className="text-sm text-red-700">
                            {load_error}
                        </p>
                    ) : !access ? (
                        <ScreenLoading
                            compact
                            label="Loading access settings…"
                        />
                    ) : (
                        <>
                            <FormField label="Username" required>
                                {(props) => (
                                    <input
                                        {...props}
                                        value={username}
                                        onChange={(event) =>
                                            set_username(
                                                event.currentTarget.value,
                                            )
                                        }
                                        minLength={3}
                                        maxLength={50}
                                        autoCapitalize="none"
                                        autoComplete="off"
                                        className={account_field_style}
                                    />
                                )}
                            </FormField>
                            <FormField label="Account status" required>
                                {(props) => (
                                    <select
                                        {...props}
                                        name="status"
                                        value={status}
                                        onChange={(event) =>
                                            set_status(
                                                event.currentTarget.value,
                                            )
                                        }
                                        className={account_field_style}
                                    >
                                        {account_statuses.map((value) => (
                                            <option key={value}>{value}</option>
                                        ))}
                                    </select>
                                )}
                            </FormField>
                            <FormField label="Employee position" required>
                                {(props) => (
                                    <select
                                        {...props}
                                        value={position_uuid}
                                        onChange={(event) => {
                                            const next_uuid =
                                                event.currentTarget.value;
                                            set_position_uuid(next_uuid);
                                            const position =
                                                access.positions.find(
                                                    (item) =>
                                                        item.position_UUID ===
                                                        next_uuid,
                                                );
                                            set_feature_uuids(
                                                position?.features.map(
                                                    (item) => item.feature_UUID,
                                                ) ?? [],
                                            );
                                        }}
                                        className={account_field_style}
                                    >
                                        {access.positions.map((position) => (
                                            <option
                                                key={position.position_UUID}
                                                value={position.position_UUID}
                                            >
                                                {position.position_name}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </FormField>
                            <fieldset className="space-y-2 text-sm">
                                <legend className="mb-2 font-semibold text-[#0b2238]">
                                    Feature permissions
                                </legend>
                                {access.features.map((feature) => (
                                    <label
                                        key={feature.feature_UUID}
                                        className="flex min-h-10 items-center gap-3 rounded-md bg-slate-100 px-3"
                                    >
                                        <input
                                            type="checkbox"
                                            value={feature.feature_UUID}
                                            checked={
                                                feature.feature_name ===
                                                    "Availability" ||
                                                feature_uuids.includes(
                                                    feature.feature_UUID,
                                                )
                                            }
                                            disabled={
                                                feature.feature_name ===
                                                "Availability"
                                            }
                                            onChange={(event) => {
                                                const { checked } =
                                                    event.currentTarget;
                                                set_feature_uuids((current) =>
                                                    checked
                                                        ? [
                                                              ...current,
                                                              feature.feature_UUID,
                                                          ]
                                                        : current.filter(
                                                              (value) =>
                                                                  value !==
                                                                  feature.feature_UUID,
                                                          ),
                                                );
                                            }}
                                        />
                                        {feature.feature_name}
                                    </label>
                                ))}
                            </fieldset>
                        </>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-red-700">
                            {error}
                        </p>
                    )}
                </div>
                <div className={form_footer}>
                    <Button
                        variant="secondary"
                        className="mr-auto"
                        disabled={pending}
                        onClick={discard}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        disabled={pending || !access || !has_changes}
                        className={account_action_style}
                    >
                        {pending ? "Saving…" : "Save changes"}
                    </Button>
                </div>
            </form>
        </FormDialog>
    );
}
