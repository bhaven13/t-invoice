"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";
import type { InvoiceState } from "@/lib/domain/invoice";

/* ------------------------------------------------------------ FilterChip -- */

export function FilterChip({
    label,
    selected,
    onClick,
    icon,
    count,
}: {
    label: string;
    selected?: boolean;
    onClick?: () => void;
    icon?: IconName;
    count?: number;
}) {
    return (
        <button
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={onClick}
            className={cn(
                "state-layer press-morph inline-flex h-8 shrink-0 items-center gap-2 rounded-sm px-3 type-label-l",
                selected
                    ? "bg-secondary-container text-on-secondary-container pl-2"
                    : "border border-outline-variant text-on-surface-variant"
            )}
        >
            {selected ? <Icon name="check" size={18} /> : icon ? <Icon name={icon} size={18} /> : null}
            {label}
            {count !== undefined && count > 0 && <span className="tnum opacity-80">{count}</span>}
        </button>
    );
}

/** Horizontally scrolling chip row that bleeds to the screen edge. */
export function ChipRow({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div role="tablist" className={cn("-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]", className)}>
            {children}
        </div>
    );
}

/* ------------------------------------------------------- SegmentedButton -- */

export function SegmentedButton<T extends string>({
    value,
    onChange,
    options,
    className,
    size = "md",
}: {
    value: T;
    onChange: (v: T) => void;
    options: { value: T; label: string; icon?: IconName }[];
    className?: string;
    size?: "sm" | "md";
}) {
    return (
        <div role="radiogroup" className={cn("flex w-full gap-0.5", className)}>
            {options.map((o, i) => {
                const on = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            "state-layer flex flex-1 items-center justify-center gap-1.5 px-3 type-label-l transition-[border-radius,background-color] duration-300 [transition-timing-function:var(--ease-spring-fast)]",
                            size === "sm" ? "h-9" : "h-10",
                            on ? "rounded-full bg-secondary-container text-on-secondary-container" : "bg-surface-container-high text-on-surface",
                            !on && i === 0 && "rounded-l-full rounded-r-sm",
                            !on && i === options.length - 1 && "rounded-r-full rounded-l-sm",
                            !on && i > 0 && i < options.length - 1 && "rounded-sm"
                        )}
                    >
                        {on ? <Icon name="check" size={18} /> : o.icon ? <Icon name={o.icon} size={18} /> : null}
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}

/* ----------------------------------------------------------------- Switch -- */

export function Switch({
    checked,
    onChange,
    label,
    disabled,
}: {
    checked: boolean;
    onChange: (v: boolean) => void;
    label: string;
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={cn(
                "group relative inline-flex h-8 w-[52px] shrink-0 items-center rounded-full border-2 transition-colors duration-200",
                checked ? "border-primary bg-primary" : "border-outline bg-surface-container-highest",
                disabled && "opacity-40"
            )}
        >
            <span
                className={cn(
                    "absolute flex items-center justify-center rounded-full transition-all duration-300 [transition-timing-function:var(--ease-spring-fast)]",
                    checked
                        ? "left-[22px] size-6 bg-on-primary text-primary group-active:left-[20px] group-active:size-7"
                        : "left-1.5 size-4 bg-outline group-active:left-0.5 group-active:size-7"
                )}
            >
                {checked && <Icon name="check" size={16} />}
            </span>
        </button>
    );
}

/* ------------------------------------------------------------ StatusChip -- */

const STATUS_STYLE: Record<InvoiceState | "active" | "paused", string> = {
    draft: "bg-surface-container-highest text-on-surface-variant",
    unpaid: "bg-secondary-container text-on-secondary-container",
    partial: "bg-warning-container text-on-warning-container",
    overdue: "bg-error-container text-on-error-container",
    paid: "bg-success-container text-on-success-container",
    cancelled: "bg-surface-container-highest text-on-surface-variant line-through",
    active: "bg-success-container text-on-success-container",
    paused: "bg-surface-container-highest text-on-surface-variant",
};

export function StatusChip({ state, label, className }: { state: keyof typeof STATUS_STYLE; label: string; className?: string }) {
    return (
        <span className={cn("inline-flex h-6 shrink-0 items-center rounded-sm px-2 type-label-m", STATUS_STYLE[state], className)}>
            {label}
        </span>
    );
}

/* ---------------------------------------------------------------- Banner -- */

export function Banner({
    icon = "info",
    tone = "neutral",
    title,
    children,
    action,
    className,
}: {
    icon?: IconName;
    tone?: "neutral" | "warning" | "error" | "success" | "info";
    title: React.ReactNode;
    children?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
}) {
    const tones = {
        neutral: "bg-surface-container text-on-surface",
        info: "bg-primary-container text-on-primary-container",
        warning: "bg-warning-container text-on-warning-container",
        error: "bg-error-container text-on-error-container",
        success: "bg-success-container text-on-success-container",
    };
    return (
        <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl p-4", tones[tone], className)}>
            <div className="flex gap-3">
                <Icon name={icon} filled className="mt-0.5" />
                <div className="min-w-0 flex-1">
                    <p className="type-title-s">{title}</p>
                    {children && <div className="mt-1 type-body-m opacity-90">{children}</div>}
                </div>
            </div>
            {action && <div className="mt-3 flex justify-end gap-2">{action}</div>}
        </div>
    );
}

/* ------------------------------------------------------------- SearchBar -- */

export function SearchBar({
    value,
    onChange,
    placeholder = "Search",
    className,
}: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    className?: string;
}) {
    return (
        <div className={cn("flex h-14 items-center gap-3 rounded-full bg-surface-container-high px-4", className)}>
            <Icon name="search" className="text-on-surface-variant" />
            <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-on-surface outline-none placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden"
            />
            {value && (
                <button type="button" aria-label="Clear search" onClick={() => onChange("")} className="state-layer -mr-2 flex size-10 items-center justify-center rounded-full text-on-surface-variant">
                    <Icon name="close" />
                </button>
            )}
        </div>
    );
}
