import { Check, LockKeyhole, Shield, UserMinus } from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import ConfirmDialog from "../../../shared/components/feedback/confirm_dialog";
import EmptyState from "../../../shared/components/feedback/empty_state";
import Button from "../../../shared/components/ui/button";
import Card from "../../../shared/components/ui/card";
import { button_styles } from "../../../shared/styles/button_styles";
import AccountStatus from "../components/account_status";
import useUserManagement from "../hooks/use_user_management";
import { account_name } from "../types/user_account";
import { deactivate_account } from "../services/user_account_service";

export default function UserDetailsPage() {
    const workspace = useUserManagement();
    const { user_id } = useParams();
    const navigate = useNavigate();
    const [confirming, set_confirming] = useState(false);
    const account = workspace.accounts.find(
        ({ account_UUID }) => account_UUID === user_id,
    );
    if (!account)
        return (
            <section className="space-y-4">
                <Card>
                    <EmptyState
                        title="Account not found"
                        action={
                            <Link
                                to="/users"
                                className={button_styles("secondary")}
                            >
                                Return to accounts
                            </Link>
                        }
                    />
                </Card>
            </section>
        );

    const id = account.account_UUID;
    const name = account_name(account);
    const status = account.account_status;
    const self = workspace.owner === id;
    const permissions = [
        ...new Set([
            ...(account.employee.position?.features?.map(
                ({ feature }) => feature.feature_name,
            ) ?? []),
            "Availability",
        ]),
    ];

    async function deactivate() {
        if (self || status === "Inactive") return;
        try {
            await deactivate_account(id);
            set_confirming(false);
            toast.success("Account deactivated", {
                position: "bottom-right",
            });
            workspace.reload();
            void navigate("/users");
        } catch (cause) {
            set_confirming(false);
            toast.error(
                cause instanceof Error
                    ? cause.message
                    : "Unable to deactivate the account.",
                { position: "bottom-right" },
            );
        }
    }

    return (
        <section
            aria-labelledby="page_title"
            className="@container/manage-account min-w-0 space-y-4"
        >
            <h1
                id="page_title"
                className="text-2xl font-semibold text-[#0b2238]"
            >
                Manage account
            </h1>
            <Card title="Account details" header_tone="navy">
                <div className="min-w-0 space-y-4">
                    <dl className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                        <div className="min-w-0">
                            <dt className="text-xs font-medium text-slate-600">
                                Linked personnel
                            </dt>
                            <dd className="mt-1 wrap-anywhere text-lg font-semibold text-[#0b2238]">
                                {[name, account.employee.emp_number]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </dd>
                        </div>
                        <div className="shrink-0">
                            <dt className="mb-1 text-xs font-medium text-slate-600">
                                Account status
                            </dt>
                            <dd>
                                <AccountStatus status={status} />
                            </dd>
                        </div>
                    </dl>
                    <dl className="grid min-w-0 gap-4 @sm/manage-account:grid-cols-2">
                        <div className="min-w-0">
                            <dt className="text-sm text-slate-600">Username</dt>
                            <dd className="mt-1 wrap-anywhere font-medium text-slate-900">
                                {account.username}
                            </dd>
                        </div>
                        <div className="min-w-0">
                            <dt className="text-sm text-slate-600">Position</dt>
                            <dd className="mt-1 wrap-anywhere font-medium text-slate-900">
                                {account.employee.position?.position_name ||
                                    "Not recorded"}
                            </dd>
                        </div>
                    </dl>
                </div>
            </Card>
            <Card
                title="Permissions"
                header_tone="navy"
                action={
                    self ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white">
                            <LockKeyhole size={14} aria-hidden="true" /> View
                            only
                        </span>
                    ) : (
                        <Link
                            to={`/users/${encodeURIComponent(id)}/edit`}
                            className={button_styles(
                                "primary",
                                "w-full border border-blue-400 @sm/manage-account:w-auto focus-visible:outline-white!",
                            )}
                        >
                            <Shield size={16} aria-hidden="true" /> Change
                            permissions
                        </Link>
                    )
                }
            >
                <p className="text-sm leading-6 text-slate-600">
                    Availability is standard for active employees. Other
                    permissions come from the employee’s position and are shared
                    by everyone assigned to it.
                </p>
                {permissions.length > 0 ? (
                    <>
                        <p className="mt-4 mb-2 text-xs font-medium text-slate-600">
                            {permissions.length} assigned{" "}
                            {permissions.length === 1
                                ? "permission"
                                : "permissions"}
                        </p>
                        <ul
                            aria-label="Current feature permissions"
                            className="grid min-w-0 gap-2 @sm/manage-account:grid-cols-2 @2xl/manage-account:grid-cols-3"
                        >
                            {permissions.map((permission) => (
                                <li
                                    key={permission}
                                    className="flex min-w-0 items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800"
                                >
                                    <Check
                                        size={15}
                                        className="mt-0.5 shrink-0 text-slate-600"
                                        aria-hidden="true"
                                    />
                                    <span className="min-w-0 wrap-anywhere">
                                        {permission === "Audit Trail"
                                            ? "Activity Log"
                                            : permission}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    <p className="mt-3 text-sm text-slate-600">
                        No active feature permissions are assigned.
                    </p>
                )}
                {self && (
                    <p className="mt-4 text-xs text-slate-600">
                        Your own access is read-only here.
                    </p>
                )}
            </Card>
            {!self && (
                <Card title="Account access">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 basis-48">
                            <h3 className="font-medium text-[#0b2238]">
                                Deactivate account
                            </h3>
                            <p className="mt-1 text-sm text-slate-600">
                                Deactivate sign-in access for this account.
                            </p>
                        </div>
                        <Button
                            variant="secondary"
                            className="w-full border-red-200! text-red-700! @lg/manage-account:w-auto"
                            disabled={status === "Inactive"}
                            onClick={() => set_confirming(true)}
                        >
                            <UserMinus size={16} aria-hidden="true" />{" "}
                            Deactivate account
                        </Button>
                    </div>
                </Card>
            )}
            <ConfirmDialog
                is_open={confirming}
                title={`Deactivate ${name}?`}
                message="The account will be persisted as inactive and will no longer be able to sign in."
                confirm_text="Deactivate account"
                on_confirm={deactivate}
                on_cancel={() => set_confirming(false)}
            />
            <Outlet context={workspace} />
        </section>
    );
}
