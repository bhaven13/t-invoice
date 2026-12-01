"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";

/**
 * M3 outlined text field with a floating label, supporting/error text,
 * optional leading icon, prefix (₹) and suffix. Font is 16px so iOS never
 * zooms on focus. Works with react-hook-form via ref + spread props.
 */

interface FieldShellProps {
    label: string;
    error?: string;
    supporting?: React.ReactNode;
    leadingIcon?: IconName;
    prefix?: string;
    suffix?: React.ReactNode;
    trailing?: React.ReactNode;
    optional?: boolean;
    /** Label always floats (selects, dates, prefilled). */
    floating?: boolean;
    multiline?: boolean;
    className?: string;
    id: string;
    children: React.ReactNode;
}

function FieldShell({ label, error, supporting, leadingIcon, prefix, suffix, trailing, optional, floating, multiline, className, id, children }: FieldShellProps) {
    const msg = error || supporting;
    return (
        <div className={cn("group/field w-full", className)}>
            <div
                className={cn(
                    "relative flex rounded-xs border bg-surface-container-lowest transition-colors",
                    multiline ? "items-start" : "h-14 items-center",
                    error
                        ? "border-error focus-within:border-2 focus-within:border-error"
                        : "border-outline hover:border-on-surface focus-within:border-2 focus-within:border-primary"
                )}
            >
                {leadingIcon && <Icon name={leadingIcon} className="ml-3 text-on-surface-variant" />}
                <div className={cn("relative flex min-w-0 flex-1 items-center self-stretch", multiline && "items-start")}>
                    {prefix && (
                        <span className="pl-4 type-body-l text-on-surface-variant">
                            {prefix}
                        </span>
                    )}
                    {children}
                    <label
                        htmlFor={id}
                        className={cn(
                            "pointer-events-none absolute left-4 origin-left truncate bg-surface-container-lowest px-1 -ml-1 text-on-surface-variant transition-all duration-150 [transition-timing-function:var(--ease-standard)]",
                            leadingIcon && "left-1",
                            // resting (inside field)
                            "top-1/2 -translate-y-1/2 type-body-l",
                            multiline && "top-4 translate-y-0",
                            // floated: when focused, filled, or forced
                            "peer-focus:-top-0.5 peer-focus:translate-y-[-50%] peer-focus:type-body-s peer-focus:text-primary",
                            "peer-[:not(:placeholder-shown)]:-top-0.5 peer-[:not(:placeholder-shown)]:translate-y-[-50%] peer-[:not(:placeholder-shown)]:type-body-s",
                            floating && "-top-0.5 translate-y-[-50%] type-body-s",
                            error && "text-error peer-focus:text-error"
                        )}
                    >
                        {label}
                        {optional && <span className="text-on-surface-variant/80"> (optional)</span>}
                    </label>
                </div>
                {suffix && <span className="pr-4 type-body-l text-on-surface-variant">{suffix}</span>}
                {trailing}
                {error && !trailing && <Icon name="error" filled className="mr-3 text-error" />}
            </div>
            {msg && (
                <p id={`${id}-msg`} className={cn("mt-1 px-4 type-body-s", error ? "text-error" : "text-on-surface-variant")}>
                    {msg}
                </p>
            )}
        </div>
    );
}

const inputBase =
    "peer h-full w-full min-w-0 bg-transparent px-4 text-[16px] leading-6 text-on-surface outline-none placeholder:text-transparent focus:placeholder:text-on-surface-variant/70 disabled:text-on-surface/40";

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "prefix"> &
    Omit<FieldShellProps, "id" | "children" | "multiline" | "className"> & { containerClassName?: string };

export const TextField = React.forwardRef<HTMLInputElement, InputProps>(function TextField(
    { label, error, supporting, leadingIcon, prefix, suffix, trailing, optional, floating, containerClassName, className, id, placeholder, ...props },
    ref
) {
    const auto = React.useId();
    const fid = id ?? auto;
    const isDate = props.type === "date" || props.type === "month";
    return (
        <FieldShell
            id={fid}
            label={label}
            error={error}
            supporting={supporting}
            leadingIcon={leadingIcon}
            prefix={prefix}
            suffix={suffix}
            trailing={trailing}
            optional={optional}
            floating={floating || isDate || !!prefix}
            className={containerClassName}
        >
            <input
                ref={ref}
                id={fid}
                placeholder={placeholder ?? " "}
                aria-invalid={!!error || undefined}
                aria-describedby={error || supporting ? `${fid}-msg` : undefined}
                className={cn(inputBase, prefix && "pl-1", isDate && "appearance-none", className)}
                {...props}
            />
        </FieldShell>
    );
});

type AreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> &
    Omit<FieldShellProps, "id" | "children" | "multiline" | "className" | "prefix" | "leadingIcon"> & { containerClassName?: string };

export const TextArea = React.forwardRef<HTMLTextAreaElement, AreaProps>(function TextArea(
    { label, error, supporting, optional, floating, containerClassName, className, id, placeholder, rows = 3, ...props },
    ref
) {
    const auto = React.useId();
    const fid = id ?? auto;
    return (
        <FieldShell id={fid} label={label} error={error} supporting={supporting} optional={optional} floating={floating} multiline className={containerClassName}>
            <textarea
                ref={ref}
                id={fid}
                rows={rows}
                placeholder={placeholder ?? " "}
                aria-invalid={!!error || undefined}
                className={cn(inputBase, "resize-y py-4", className)}
                {...props}
            />
        </FieldShell>
    );
});

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> &
    Omit<FieldShellProps, "id" | "children" | "multiline" | "className" | "floating" | "suffix" | "trailing" | "prefix"> & { containerClassName?: string };

/** Native <select> styled as an M3 outlined field (native pickers are best on phones). */
export const SelectField = React.forwardRef<HTMLSelectElement, SelectProps>(function SelectField(
    { label, error, supporting, leadingIcon, optional, containerClassName, className, id, children, ...props },
    ref
) {
    const auto = React.useId();
    const fid = id ?? auto;
    return (
        <FieldShell
            id={fid}
            label={label}
            error={error}
            supporting={supporting}
            leadingIcon={leadingIcon}
            optional={optional}
            floating
            className={containerClassName}
            trailing={<Icon name="keyboard_arrow_down" className="pointer-events-none absolute right-3 text-on-surface-variant" />}
        >
            <select
                ref={ref}
                id={fid}
                aria-invalid={!!error || undefined}
                className={cn(inputBase, "appearance-none pr-10", className)}
                {...props}
            >
                {children}
            </select>
        </FieldShell>
    );
});
