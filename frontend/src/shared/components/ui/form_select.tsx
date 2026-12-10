import { Children, isValidElement, useId, useRef, useState } from "react";
import type { ReactNode, SelectHTMLAttributes } from "react";
import StyledSelect from "./styled_select";

type Props = SelectHTMLAttributes<HTMLSelectElement>;
type Item = { value: string; label: string; disabled?: boolean };

function label_text(children: ReactNode): string {
    let result = "";
    Children.forEach(children, (child) => {
        if (typeof child === "string" || typeof child === "number")
            result += String(child);
        else if (isValidElement<{ children?: ReactNode }>(child))
            result += label_text(child.props.children);
    });
    return result;
}

// Preserve successful form controls, browser validation, event bubbling and
// FormData. Only the accessible presentation is replaced by StyledSelect.
export default function FormSelect({
    id,
    name,
    children,
    value,
    defaultValue,
    onChange,
    disabled,
    required,
    className = "",
    onFocus,
    onInvalid,
    "aria-label": label,
    "aria-labelledby": labelled_by,
    "aria-describedby": described_by,
    "aria-invalid": invalid,
    ...rest
}: Props) {
    const generated = useId();
    const control_id = id || generated;
    const native = useRef<HTMLSelectElement>(null);
    const [selection, set_selection] = useState(
        defaultValue == null ? undefined : String(defaultValue),
    );
    const [constraint_error, set_constraint_error] = useState(false);
    const items: Item[] = [];
    Children.forEach(children, (child) => {
        if (
            !isValidElement<{
                children?: ReactNode;
                value?: string | number;
                disabled?: boolean;
            }>(child) ||
            child.type !== "option"
        )
            return;
        const text = label_text(child.props.children)
            .replace(/\s+/g, " ")
            .trim();
        items.push({
            value: String(child.props.value ?? text),
            label: text,
            disabled: child.props.disabled,
        });
    });
    const wanted = value == null ? selection : String(value);
    const selected = items.some((item) => item.value === wanted)
        ? wanted!
        : (items.find((item) => !item.disabled)?.value ?? "");
    function choose(next: string) {
        const field = native.current;
        if (
            !field ||
            field.disabled ||
            field.matches(":disabled") ||
            field.value === next
        )
            return;
        field.value = next;
        field.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function focus_visible() {
        document.getElementById(control_id)?.focus();
    }
    return (
        <div className="relative min-w-0 w-full" data-form-select>
            <StyledSelect
                id={control_id}
                options={items}
                value={selected}
                on_change={choose}
                disabled={disabled}
                required={required}
                className={className.replace(
                    /\bappearance-none\b|\bpr-10\b/g,
                    "",
                )}
                aria-label={label}
                aria-labelledby={labelled_by}
                aria-describedby={described_by}
                aria-invalid={invalid || constraint_error ? true : undefined}
            />
            <select
                {...rest}
                ref={native}
                data-native-form-select
                aria-hidden="true"
                tabIndex={-1}
                className="sr-only"
                name={name}
                value={selected}
                disabled={disabled}
                required={required}
                onFocus={(event) => {
                    onFocus?.(event);
                    focus_visible();
                }}
                onInvalid={(event) => {
                    onInvalid?.(event);
                    set_constraint_error(true);
                    focus_visible();
                }}
                onChange={(event) => {
                    set_selection(event.currentTarget.value);
                    set_constraint_error(false);
                    onChange?.(event);
                }}
            >
                {children}
            </select>
        </div>
    );
}
