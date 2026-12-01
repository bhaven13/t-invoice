"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";
import { Spinner } from "./progress";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "text" | "elevated" | "danger" | "danger-tonal";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
    filled: "bg-primary text-on-primary disabled:bg-on-surface/10 disabled:text-on-surface/40",
    tonal: "bg-secondary-container text-on-secondary-container disabled:bg-on-surface/10 disabled:text-on-surface/40",
    outlined: "border border-outline-variant text-primary disabled:border-on-surface/10 disabled:text-on-surface/40",
    text: "text-primary disabled:text-on-surface/40",
    elevated: "bg-surface-container-low text-primary shadow-1 disabled:shadow-none disabled:text-on-surface/40",
    danger: "bg-error text-on-error disabled:bg-on-surface/10 disabled:text-on-surface/40",
    "danger-tonal": "bg-error-container text-on-error-container disabled:bg-on-surface/10 disabled:text-on-surface/40",
};

// M3 Expressive button sizes (small 40 / medium 56 / large 72-ish for hero CTAs)
const SIZE: Record<ButtonSize, string> = {
    sm: "h-10 px-4 gap-2 type-label-l [&_svg]:size-5",
    md: "h-14 px-6 gap-2 type-title-m [&_svg]:size-6",
    lg: "h-16 px-8 gap-3 text-[1.125rem] font-[550] [&_svg]:size-6",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    icon?: IconName;
    trailingIcon?: IconName;
    loading?: boolean;
    fullWidth?: boolean;
    /** Square-ish shape instead of the default fully-round pill. */
    square?: boolean;
    href?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    { variant = "filled", size = "sm", icon, trailingIcon, loading, fullWidth, square, href, className, children, disabled, type = "button", ...props },
    ref
) {
    const classes = cn(
        "state-layer press-morph relative inline-flex shrink-0 items-center justify-center whitespace-nowrap select-none",
        "disabled:cursor-not-allowed",
        square ? "rounded-lg" : "rounded-full",
        VARIANT[variant],
        SIZE[size],
        fullWidth && "w-full",
        className
    );
    const content = (
        <>
            {loading ? <Spinner className="absolute" size={size === "sm" ? 18 : 22} /> : null}
            <span className={cn("inline-flex items-center justify-center gap-[inherit]", loading && "invisible")}>
                {icon && <Icon name={icon} />}
                {children}
                {trailingIcon && <Icon name={trailingIcon} />}
            </span>
        </>
    );

    if (href && !disabled && !loading) {
        return (
            <Link href={href} className={classes}>
                {content}
            </Link>
        );
    }
    return (
        <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={classes} {...props}>
            {content}
        </button>
    );
});

/* -------------------------------------------------------------------------- */

export type IconButtonVariant = "standard" | "filled" | "tonal" | "outlined";

const ICON_VARIANT: Record<IconButtonVariant, string> = {
    standard: "text-on-surface-variant",
    filled: "bg-primary text-on-primary",
    tonal: "bg-secondary-container text-on-secondary-container",
    outlined: "border border-outline-variant text-on-surface-variant",
};

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    icon: IconName;
    label: string;
    variant?: IconButtonVariant;
    selected?: boolean;
    size?: "sm" | "md" | "lg";
    href?: string;
    target?: string;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
    { icon, label, variant = "standard", selected, size = "md", href, target, className, type = "button", ...props },
    ref
) {
    const dim = size === "sm" ? "size-8 [&_svg]:size-5" : size === "lg" ? "size-14 [&_svg]:size-7" : "size-10 [&_svg]:size-6";
    const classes = cn(
        "state-layer press-morph relative inline-flex shrink-0 items-center justify-center rounded-full",
        // 48px minimum touch target
        "before:absolute before:left-1/2 before:top-1/2 before:size-12 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']",
        "disabled:text-on-surface/40 disabled:cursor-not-allowed",
        dim,
        ICON_VARIANT[variant],
        selected && variant === "standard" && "text-primary",
        className
    );
    const glyph = <Icon name={icon} filled={selected} />;
    if (href) {
        const external = /^(https?:|tel:|mailto:)/.test(href);
        return external ? (
            <a href={href} target={target} rel={target ? "noreferrer" : undefined} aria-label={label} title={label} className={classes}>
                {glyph}
            </a>
        ) : (
            <Link href={href} aria-label={label} title={label} className={classes}>
                {glyph}
            </Link>
        );
    }
    return (
        <button ref={ref} type={type} aria-label={label} title={label} aria-pressed={selected} className={classes} {...props}>
            {glyph}
        </button>
    );
});

/* -------------------------------------------------------------------------- */

interface FabProps {
    icon: IconName;
    label: string;
    /** Show the label (extended FAB). */
    extended?: boolean;
    href?: string;
    onClick?: () => void;
    className?: string;
}

/**
 * Floating action button — the screen's single primary action.
 * Sits above the navigation bar on phones and bottom-right on wide screens.
 */
export function Fab({ icon, label, extended, href, onClick, className }: FabProps) {
    const classes = cn(
        "state-layer press-morph fixed z-30 inline-flex items-center justify-center gap-3 rounded-lg-plus bg-primary-container text-on-primary-container shadow-3",
        "right-4 bottom-[calc(var(--nav-bar-h)+env(safe-area-inset-bottom)+16px)] expanded:right-8 expanded:bottom-8",
        extended ? "h-14 pl-4 pr-5 type-title-m" : "size-14",
        "active:rounded-lg",
        className
    );
    const inner = (
        <>
            <Icon name={icon} size={24} />
            {extended && <span>{label}</span>}
        </>
    );
    return href ? (
        <Link href={href} aria-label={label} className={classes}>
            {inner}
        </Link>
    ) : (
        <button type="button" aria-label={label} onClick={onClick} className={classes}>
            {inner}
        </button>
    );
}
