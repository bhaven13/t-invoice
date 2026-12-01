"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";

/* ------------------------------------------------------------------ Card -- */

type CardVariant = "filled" | "elevated" | "outlined" | "tonal";
const CARD: Record<CardVariant, string> = {
    filled: "bg-surface-container-lowest",
    elevated: "bg-surface-container-lowest shadow-soft",
    outlined: "bg-surface-container-lowest border border-outline-variant",
    tonal: "bg-primary-container text-on-primary-container",
};

export function Card({
    variant = "filled",
    className,
    href,
    onClick,
    children,
}: {
    variant?: CardVariant;
    className?: string;
    href?: string;
    onClick?: () => void;
    children: React.ReactNode;
}) {
    const classes = cn("rounded-xl", CARD[variant], (href || onClick) && "state-layer press-scale block text-left w-full", className);
    if (href) return <Link href={href} className={classes}>{children}</Link>;
    if (onClick) return <button type="button" onClick={onClick} className={classes}>{children}</button>;
    return <div className={classes}>{children}</div>;
}

/* --------------------------------------------------------------- Section -- */

export function Section({
    title,
    action,
    children,
    className,
}: {
    title?: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <section className={cn("space-y-2", className)}>
            {(title || action) && (
                <div className="flex min-h-9 items-center justify-between px-4">
                    {title && <h2 className="type-title-s text-primary">{title}</h2>}
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

/* ------------------------------------------------------------------ List -- */

/**
 * M3 Expressive grouped list: items are separate tiles with 2px gaps,
 * large outer corners and small inner corners (like Android 16 Settings).
 */
export function ListGroup({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div
            role="list"
            className={cn(
                "flex flex-col gap-0.5 overflow-hidden rounded-xl",
                "[&>*]:rounded-xs [&>*:first-child]:rounded-t-xl [&>*:last-child]:rounded-b-xl",
                className
            )}
        >
            {children}
        </div>
    );
}

export interface ListItemProps {
    headline: React.ReactNode;
    supporting?: React.ReactNode;
    overline?: React.ReactNode;
    leading?: React.ReactNode;
    trailing?: React.ReactNode;
    /** Trailing meta text (amount, date). */
    meta?: React.ReactNode;
    href?: string;
    onClick?: () => void;
    chevron?: boolean;
    className?: string;
    disabled?: boolean;
}

export function ListItem({ headline, supporting, overline, leading, trailing, meta, href, onClick, chevron, className, disabled }: ListItemProps) {
    const interactive = !!(href || onClick) && !disabled;
    const body = (
        <>
            {leading && <span className="flex shrink-0 items-center">{leading}</span>}
            <span className="min-w-0 flex-1">
                {overline && <span className="block type-label-m text-on-surface-variant">{overline}</span>}
                <span className="block truncate type-body-l text-on-surface">{headline}</span>
                {supporting && <span className="mt-0.5 block truncate type-body-m text-on-surface-variant">{supporting}</span>}
            </span>
            {(meta || trailing) && (
                <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                    {meta && <span className="type-label-l tnum text-on-surface">{meta}</span>}
                    {trailing}
                </span>
            )}
            {chevron && <Icon name="chevron_right" className="-mr-1 text-on-surface-variant" size={20} />}
        </>
    );
    const classes = cn(
        "flex w-full min-h-14 items-center gap-4 bg-surface-container-lowest px-4 py-3 text-left",
        interactive && "state-layer",
        disabled && "opacity-50",
        className
    );
    if (href && !disabled) return <Link role="listitem" href={href} className={classes}>{body}</Link>;
    if (onClick && !disabled) return <button role="listitem" type="button" onClick={onClick} className={classes}>{body}</button>;
    return <div role="listitem" className={classes}>{body}</div>;
}

/* ---------------------------------------------------------------- Avatar -- */

const CATS = 8;
function hash(s: string) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
}
export function initials(name: string) {
    const parts = name.replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[1][0]).toUpperCase();
}

export function Avatar({ name, size = 40, className, icon }: { name: string; size?: number; className?: string; icon?: IconName }) {
    const n = (hash(name) % CATS) + 1;
    return (
        <span
            aria-hidden="true"
            className={cn("inline-flex shrink-0 items-center justify-center rounded-full type-title-m", className)}
            style={{
                width: size,
                height: size,
                fontSize: size * 0.38,
                backgroundColor: `var(--color-cat-${n})`,
                color: `var(--color-on-cat-${n})`,
            }}
        >
            {icon ? <Icon name={icon} size={size * 0.5} /> : initials(name)}
        </span>
    );
}

/** Icon in a tonal rounded square (settings rows, empty states). */
export function IconTile({ icon, tone = "secondary", size = 40, className }: { icon: IconName; tone?: "primary" | "secondary" | "tertiary" | "error" | "warning" | "neutral"; size?: number; className?: string }) {
    const tones = {
        primary: "bg-primary-container text-on-primary-container",
        secondary: "bg-secondary-container text-on-secondary-container",
        tertiary: "bg-tertiary-container text-on-tertiary-container",
        error: "bg-error-container text-on-error-container",
        warning: "bg-warning-container text-on-warning-container",
        neutral: "bg-surface-container-high text-on-surface-variant",
    };
    return (
        <span className={cn("inline-flex shrink-0 items-center justify-center rounded-md", tones[tone], className)} style={{ width: size, height: size }}>
            <Icon name={icon} size={Math.round(size * 0.55)} />
        </span>
    );
}

/* --------------------------------------------------------------- Divider -- */

export const Divider = ({ className }: { className?: string }) => <hr className={cn("border-0 border-t border-outline-variant", className)} />;

/* -------------------------------------------------------------- Skeleton -- */

export function Skeleton({ className }: { className?: string }) {
    return <div className={cn("skeleton rounded-md", className)} />;
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
    return (
        <ListGroup>
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 bg-surface-container-lowest px-4 py-3.5">
                    <Skeleton className="size-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-2/5" />
                        <Skeleton className="h-3 w-1/4" />
                    </div>
                    <Skeleton className="h-4 w-16" />
                </div>
            ))}
        </ListGroup>
    );
}
