import { TriangleAlert } from "lucide-react";
import { usePersistedForm } from "../../../shared/hooks/use_persist_forms";
import { useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import FormField from "../../../shared/components/forms/form_field";
import ScreenLoading from "../../../shared/components/feedback/screen_loading";
import Button from "../../../shared/components/ui/button";
import FormDialog from "../../../shared/components/ui/form_dialog";
import StyledSelect from "../../../shared/components/ui/styled_select";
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
            toast.success("Account created", { position: "top-right" });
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
                                        <StyledSelect
                                            {...props}
                                            value={selected}
                                            disabled={pending}
                                            options={[
                                                {
                                                    value: "",
                                                    label: "Select personnel",
                                                },
                                                ...eligible.map(
                                                    ({
                                                        id,
                                                        name,
                                                        employee_number,
                                                    }) => ({
                                                        value: id,
                                                        label: `${name} · ${employee_number}`,
                                                    }),
                                                ),
                                            ]}
                                            className="min-h-11 rounded-lg"
                                            on_change={(next) =>
                                                set_draft({
                                                    selected: next,
                                                    username,
                                                })
                                            }
                                        />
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
                                            placeholder={
                                                "Use a unique temporary password"
                                            }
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
                position: "top-right",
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
            max_width="2xl"
            is_busy={pending}
            on_close={discard}
        >
            <form onSubmit={submit}>
                <div className="@container/access min-w-0 space-y-5 px-4 py-5 sm:space-y-6 sm:px-5">
                    <div className="border-b border-slate-200 pb-4">
                        <p className="text-xs font-medium text-slate-600">
                            Selected account
                        </p>
                        <p className="mt-1 wrap-anywhere text-sm font-semibold text-[#0b2238]">
                            {account_name(account)} ·{" "}
                            {account.employee.emp_number}
                        </p>
                    </div>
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
                            <div className="grid min-w-0 gap-x-4 gap-y-4 @min-[25rem]/access:grid-cols-2 @min-[36rem]/access:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.25fr)]">
                                <FormField label="Username" required>
                                    {(props) => (
                                        <input
                                            {...props}
                                            placeholder={"e.g. first.last"}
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
                                        <StyledSelect
                                            {...props}
                                            name="status"
                                            value={status}
                                            disabled={pending}
                                            options={account_statuses}
                                            on_change={set_status}
                                            className="min-h-11 rounded-lg"
                                        />
                                    )}
                                </FormField>
                                <div className="min-w-0 @min-[25rem]/access:col-span-2 @min-[36rem]/access:col-span-1">
                                    <FormField
                                        label="Employee position"
                                        required
                                    >
                                        {(props) => (
                                            <StyledSelect
                                                {...props}
                                                value={position_uuid}
                                                disabled={pending}
                                                options={access.positions.map(
                                                    (position) => ({
                                                        value: position.position_UUID,
                                                        label: position.position_name,
                                                    }),
                                                )}
                                                on_change={(next_uuid) => {
                                                    set_position_uuid(
                                                        next_uuid,
                                                    );
                                                    const position =
                                                        access.positions.find(
                                                            (item) =>
                                                                item.position_UUID ===
                                                                next_uuid,
                                                        );
                                                    set_feature_uuids(
                                                        position?.features.map(
                                                            (item) =>
                                                                item.feature_UUID,
                                                        ) ?? [],
                                                    );
                                                }}
                                                className="min-h-11 rounded-lg"
                                            />
                                        )}
                                    </FormField>
                                </div>
                            </div>
                            <div className="border-t border-slate-200 pt-5 sm:pt-6">
                                <div
                                    id="position_permission_warning"
                                    className="flex min-w-0 items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 sm:p-4"
                                >
                                    <TriangleAlert
                                        size={20}
                                        className="mt-0.5 shrink-0 text-amber-700"
                                        aria-hidden="true"
                                    />
                                    <div className="min-w-0 space-y-1">
                                        <p className="font-semibold">
                                            Shared position permissions
                                        </p>
                                        <p className="leading-6 wrap-anywhere">
                                            Changes to feature permissions
                                            affect everyone assigned to{" "}
                                            <strong className="font-semibold">
                                                {selected_position?.position_name ??
                                                    "the selected position"}
                                            </strong>
                                            , not just this account.
                                        </p>
                                        <p className="leading-6">
                                            Availability is standard for active
                                            employees and cannot be removed
                                            here.
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <fieldset
                                disabled={pending}
                                aria-labelledby="feature_permissions_label"
                                aria-describedby="position_permission_warning"
                                className="min-w-0 text-sm"
                            >
                                <legend className="mb-4 w-full">
                                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                        <span
                                            id="feature_permissions_label"
                                            className="font-semibold text-[#0b2238]"
                                        >
                                            Feature permissions
                                        </span>
                                        <span
                                            className="text-xs tabular-nums text-slate-600"
                                            role="status"
                                        >
                                            {
                                                access.features.filter(
                                                    (feature) =>
                                                        feature.feature_name ===
                                                            "Availability" ||
                                                        feature_uuids.includes(
                                                            feature.feature_UUID,
                                                        ),
                                                ).length
                                            }{" "}
                                            of {access.features.length} selected
                                        </span>
                                    </span>
                                </legend>
                                <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                                    {access.features.map((feature) => {
                                        const standard =
                                            feature.feature_name ===
                                            "Availability";
                                        const checked =
                                            standard ||
                                            feature_uuids.includes(
                                                feature.feature_UUID,
                                            );
                                        return (
                                            <label
                                                key={feature.feature_UUID}
                                                className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#1d4ed8] ${checked ? "border-blue-400 bg-blue-50 text-[#153c78]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"} ${pending || standard ? "cursor-default opacity-60" : ""}`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    className="size-4 shrink-0 accent-[#1d4ed8]"
                                                    value={feature.feature_UUID}
                                                    checked={checked}
                                                    disabled={standard}
                                                    onChange={(event) => {
                                                        const next_checked =
                                                            event.currentTarget
                                                                .checked;
                                                        set_feature_uuids(
                                                            (current) =>
                                                                next_checked
                                                                    ? [
                                                                          ...current,
                                                                          feature.feature_UUID,
                                                                      ]
                                                                    : current.filter(
                                                                          (
                                                                              value,
                                                                          ) =>
                                                                              value !==
                                                                              feature.feature_UUID,
                                                                      ),
                                                        );
                                                    }}
                                                />
                                                <span className="min-w-0 wrap-anywhere font-medium">
                                                    {feature.feature_name ===
                                                    "Audit Trail"
                                                        ? "Activity Log"
                                                        : feature.feature_name}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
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
