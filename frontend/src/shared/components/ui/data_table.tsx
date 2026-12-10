import { Fragment } from "react";
import type { ReactNode, RefCallback } from "react";
import EmptyState from "../feedback/empty_state";

export type TableColumn<T> = {
    id: string;
    header: string;
    header_content?: ReactNode;
    render: (row: T) => ReactNode;
    cell_class_name?: string;
    width?: number;
};

export type TableRowHighlight = {
    id: string;
    ref: RefCallback<HTMLTableRowElement>;
};

type DataTableProps<T> = {
    responsive_personnel?: "documents" | "qualification";

    columns: TableColumn<T>[];
    rows: T[];
    get_row_key: (row: T) => string | number;
    caption: string;
    empty_title?: string;
    empty_description?: string;
    empty_action?: ReactNode;
    bounded?: boolean;
    compact_empty?: boolean;
    inventory?: boolean;
    mobile_cards?: boolean;
    render_row_footer?: (row: T) => ReactNode;
    highlight_row?: TableRowHighlight;
};

export default function DataTable<T>({
    responsive_personnel,
    columns,
    rows,
    get_row_key,
    caption,
    empty_title = "No records yet",
    empty_description,
    empty_action,
    bounded = false,
    compact_empty = false,
    inventory = false,
    mobile_cards = false,
    render_row_footer,
    highlight_row,
}: DataTableProps<T>) {
    const fixed_width =
        !mobile_cards &&
        !responsive_personnel &&
        columns.length > 0 &&
        columns.every((column) => column.width !== undefined);
    const min_width = fixed_width
        ? columns.reduce((total, column) => total + (column.width ?? 0), 0)
        : undefined;
    return (
        <div
            data-personnel-table={responsive_personnel}
            role="region"
            aria-label={caption}
            data-mobile-cards={mobile_cards ? "" : undefined}
            data-mobile-sortable={
                mobile_cards &&
                columns.some((column) => column.header_content != null)
                    ? ""
                    : undefined
            }
            tabIndex={0}
            className={`thin-scrollbar overflow-auto rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:outline-[#1d4ed8] ${bounded ? "max-h-[min(45dvh,24rem)] sm:max-h-[min(55dvh,32rem)]" : ""}`}
        >
            <table
                data-cistrs-striped-table=""
                role={mobile_cards ? "table" : undefined}
                className={`w-full text-left text-sm ${fixed_width ? "table-fixed" : ""}`}
                style={fixed_width ? { minWidth: min_width } : undefined}
            >
                <caption className="sr-only">{caption}</caption>
                {fixed_width && (
                    <colgroup>
                        {columns.map((column) => (
                            <col
                                key={column.id}
                                style={{ width: column.width }}
                            />
                        ))}
                    </colgroup>
                )}

                <thead
                    role={mobile_cards ? "rowgroup" : undefined}
                    className={`sticky top-0 z-10 ${inventory ? "bg-[#152e45] text-white" : "bg-[#f4f6f9] text-[#526273]"}`}
                >
                    <tr role={mobile_cards ? "row" : undefined}>
                        {columns.map((column) => (
                            <th
                                data-personnel-column={
                                    responsive_personnel ? column.id : undefined
                                }
                                data-personnel-label={
                                    responsive_personnel
                                        ? column.header
                                        : undefined
                                }
                                key={column.id}
                                scope="col"
                                role={mobile_cards ? "columnheader" : undefined}
                                data-mobile-header={
                                    mobile_cards &&
                                    column.header_content != null
                                        ? ""
                                        : undefined
                                }
                                className="whitespace-nowrap border-b border-slate-200 px-3 py-2.5 text-sm font-semibold"
                            >
                                {column.header_content ?? column.header}
                            </th>
                        ))}
                    </tr>
                </thead>

                <tbody
                    role={mobile_cards ? "rowgroup" : undefined}
                    className={`divide-y divide-slate-200 ${inventory && rows.length ? "bg-[#f4f6f9]" : "bg-white"}`}
                >
                    {rows.length === 0 ? (
                        <tr role={mobile_cards ? "row" : undefined}>
                            <td
                                role={mobile_cards ? "cell" : undefined}
                                colSpan={columns.length}
                            >
                                <EmptyState
                                    compact={compact_empty}
                                    title={empty_title}
                                    description={empty_description}
                                    action={empty_action}
                                />
                            </td>
                        </tr>
                    ) : (
                        rows.map((row, cistrs_row_index) => {
                            const footer = render_row_footer?.(row);
                            const has_footer =
                                footer != null && footer !== false;
                            return (
                                <Fragment key={get_row_key(row)}>
                                    <tr
                                        data-cistrs-row-tone={
                                            cistrs_row_index % 2 === 0
                                                ? "odd"
                                                : "even"
                                        }
                                        data-row-has-footer={
                                            has_footer ? "" : undefined
                                        }
                                        role={mobile_cards ? "row" : undefined}
                                        ref={
                                            highlight_row &&
                                            highlight_row.id ===
                                                get_row_key(row)
                                                ? highlight_row.ref
                                                : undefined
                                        }
                                        className="hover:bg-slate-50"
                                    >
                                        {columns.map((column, index) => (
                                            <td
                                                data-personnel-column={
                                                    responsive_personnel
                                                        ? column.id
                                                        : undefined
                                                }
                                                data-personnel-label={
                                                    responsive_personnel
                                                        ? column.header
                                                        : undefined
                                                }
                                                key={column.id}
                                                role={
                                                    mobile_cards
                                                        ? "cell"
                                                        : undefined
                                                }
                                                data-mobile-label={
                                                    mobile_cards &&
                                                    index !== 0 &&
                                                    column.id !== "action" &&
                                                    column.id !== "actions"
                                                        ? column.header
                                                        : undefined
                                                }
                                                data-mobile-action={
                                                    mobile_cards &&
                                                    (column.id === "action" ||
                                                        column.id === "actions")
                                                        ? ""
                                                        : undefined
                                                }
                                                className={`px-3 ${inventory ? "py-4 text-[#0b2238]" : "py-2 text-slate-700"} ${index === 0 || column.id === "action" || column.id === "actions" ? "font-semibold" : "font-medium"} [&_a]:font-semibold [&_button]:font-semibold ${fixed_width ? "wrap-anywhere" : ""} ${column.cell_class_name ?? ""}`}
                                            >
                                                {column.render(row)}
                                            </td>
                                        ))}
                                    </tr>
                                    {has_footer && (
                                        <tr
                                            data-cistrs-row-tone={
                                                cistrs_row_index % 2 === 0
                                                    ? "odd"
                                                    : "even"
                                            }
                                            data-table-row-footer=""
                                            role={
                                                mobile_cards ? "row" : undefined
                                            }
                                            aria-label="Record details"
                                        >
                                            <td
                                                role={
                                                    mobile_cards
                                                        ? "cell"
                                                        : undefined
                                                }
                                                colSpan={columns.length}
                                            >
                                                {footer}
                                            </td>
                                        </tr>
                                    )}
                                </Fragment>
                            );
                        })
                    )}
                </tbody>
            </table>
        </div>
    );
}
