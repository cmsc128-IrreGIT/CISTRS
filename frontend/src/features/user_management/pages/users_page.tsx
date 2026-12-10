import ResponsiveFilterToolbar from "../../../shared/components/forms/responsive_filter_toolbar";
import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { Link, Navigate, Outlet, useSearchParams } from "react-router";
import { FieldHelp } from "../../../shared/components/forms/form_field";
import SearchInput from "../../../shared/components/forms/search_input";
import Card from "../../../shared/components/ui/card";
import DataTable from "../../../shared/components/ui/data_table";
import Pagination from "../../../shared/components/ui/pagination";
import useTablePagination from "../../../shared/hooks/use_table_pagination";
import { button_styles } from "../../../shared/styles/button_styles";
import AccountStatus from "../components/account_status";
import StyledSelect from "../../../shared/components/ui/styled_select";
import useUserManagement from "../hooks/use_user_management";
import { account_name } from "../types/user_account";

const sign_in_format = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

export default function UsersPage() {
    const workspace = useUserManagement();
    const accounts_help_id = useId();
    const position_filter_id = useId();
    const status_filter_id = useId();
    const [search, set_search] = useState("");
    const [position, set_position] = useState("");
    const [status, set_status] = useState("");
    const [params] = useSearchParams();
    const adding_reference = params.get("form") === "add-reference-data";

    const term = search.trim().toLowerCase();
    const rows = workspace.accounts.map((account) => ({
        account,
        name: account_name(account),
        position: account.employee.position?.position_name || "Not recorded",
        status:
            workspace.previews?.get(account.account_UUID)?.status ??
            account.account_status,
        preview: workspace.previews?.has(account.account_UUID),
    }));
    const positions = [...new Set(rows.map((row) => row.position))].sort();
    const statuses = [...new Set(rows.map((row) => row.status))].sort();
    const filtered = rows.filter(
        (row) =>
            (!position || row.position === position) &&
            (!status || row.status === status) &&
            [row.name, row.account.username].some((value) =>
                value.toLowerCase().includes(term),
            ),
    );
    const { visible_rows, footer } = useTablePagination(
        filtered,
        JSON.stringify([term, position, status]),
    );

    if (adding_reference)
        return <Navigate to="/administration/reference-data" replace />;

    return (
        <section aria-labelledby="page_title" className="min-w-0 space-y-4">
            <h1 id="page_title" className="sr-only">
                User Accounts
            </h1>
            <Card className="@container/accounts min-w-0">
                <div className="relative mb-4 flex min-w-0 items-center gap-1">
                    <h2 className="font-semibold text-[#0b2238]">
                        System accounts
                    </h2>
                    <FieldHelp
                        id={accounts_help_id}
                        label="System accounts"
                        text="Manage sign-in accounts and their linked personnel."
                    />
                </div>
                <ResponsiveFilterToolbar
                    active_count={[position, status].filter(Boolean).length}
                    search_active={Boolean(search.trim())}
                    on_clear={() => {
                        set_search("");
                        set_position("");
                        set_status("");
                    }}
                    className="mb-4 grid min-w-0 items-end gap-3 rounded-lg bg-slate-100 p-3 @sm/accounts:grid-cols-2 @min-[34rem]/accounts:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] @min-[34rem]/accounts:gap-2 @min-[48rem]/accounts:gap-3"
                >
                    <div className="grid min-w-0 gap-1.5 @sm/accounts:col-span-2 @min-[34rem]/accounts:col-span-1 filter-toolbar-search">
                        <p
                            aria-hidden="true"
                            className="text-sm text-slate-700"
                        >
                            Search accounts
                        </p>
                        <SearchInput
                            label="Search accounts"
                            placeholder="Name or username"
                            className={search ? "" : "[&_input]:pr-3"}
                            value={search}
                            on_change={set_search}
                        />
                    </div>
                    <div className="grid min-w-0 gap-1.5 text-sm text-slate-700 filter-toolbar-field">
                        <label htmlFor={position_filter_id}>Position</label>
                        <StyledSelect
                            id={position_filter_id}
                            value={position}
                            options={[
                                { value: "", label: "All positions" },
                                ...positions,
                            ]}
                            on_change={set_position}
                            className="min-h-11 rounded-lg @min-[34rem]/accounts:px-2! @min-[48rem]/accounts:px-3!"
                        />
                    </div>
                    <div className="grid min-w-0 gap-1.5 text-sm text-slate-700 filter-toolbar-field">
                        <label htmlFor={status_filter_id}>Account status</label>
                        <StyledSelect
                            id={status_filter_id}
                            value={status}
                            options={[
                                { value: "", label: "All statuses" },
                                ...statuses,
                            ]}
                            on_change={set_status}
                            className="min-h-11 rounded-lg @min-[34rem]/accounts:px-2! @min-[48rem]/accounts:px-3!"
                        />
                    </div>
                    <div className="flex min-w-0 justify-end @sm/accounts:col-span-2 @min-[34rem]/accounts:col-span-1 filter-toolbar-actions">
                        <Link
                            to="/users/new"
                            className={button_styles(
                                "primary",
                                "w-full shrink-0 whitespace-nowrap @sm/accounts:w-auto @min-[34rem]/accounts:px-2.5! @min-[48rem]/accounts:px-4!",
                            )}
                        >
                            <Plus size={16} aria-hidden="true" /> Add account
                        </Link>
                    </div>
                </ResponsiveFilterToolbar>
                <DataTable
                    inventory
                    caption="System accounts"
                    rows={visible_rows}
                    get_row_key={(row) => row.account.account_UUID}
                    empty_title="No matching accounts"
                    columns={[
                        {
                            id: "name",
                            header: "Name / username",
                            cell_class_name: "min-w-[10rem] wrap-anywhere",
                            render: (row) => (
                                <>
                                    <span className="block font-semibold">
                                        {row.name}
                                    </span>
                                    <span className="font-medium text-slate-600">
                                        {row.account.username}
                                    </span>
                                </>
                            ),
                        },
                        {
                            id: "position",
                            header: "Position",
                            cell_class_name: "min-w-[9rem] wrap-anywhere",
                            render: (row) => row.position,
                        },
                        {
                            id: "status",
                            header: "Account status",
                            cell_class_name: "whitespace-nowrap",
                            render: (row) => (
                                <AccountStatus
                                    status={row.status}
                                    preview={row.preview}
                                />
                            ),
                        },
                        {
                            id: "last_login",
                            header: "Last sign-in",
                            cell_class_name: "min-w-[9rem]",
                            render: ({ account }) => {
                                const login = Date.parse(
                                    account.last_login_at ?? "",
                                );
                                return Number.isFinite(login)
                                    ? sign_in_format.format(login)
                                    : "Not yet signed in";
                            },
                        },
                        {
                            id: "action",
                            header: "Action",
                            cell_class_name: "whitespace-nowrap",
                            render: (row) => (
                                <Link
                                    to={`/users/${encodeURIComponent(row.account.account_UUID)}`}
                                    aria-label={`Manage ${row.name}`}
                                    className="font-medium text-link"
                                >
                                    Manage
                                </Link>
                            ),
                        },
                    ]}
                />
                {filtered.length > footer.default_page_size && (
                    <Pagination {...footer} item_label="account" />
                )}
            </Card>
            <Outlet context={workspace} />
        </section>
    );
}
