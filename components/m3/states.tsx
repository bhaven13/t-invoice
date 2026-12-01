"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";
import { Button } from "./button";

/** Expressive empty state: a soft "cookie" shape behind the icon. */
export function EmptyState({
    icon,
    title,
    message,
    action,
    className,
}: {
    icon: IconName;
    title: string;
    message?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
            <span
                className="mb-5 flex size-24 items-center justify-center bg-primary-container text-on-primary-container"
                style={{ borderRadius: "42% 58% 55% 45% / 48% 42% 58% 52%" }}
            >
                <Icon name={icon} size={40} />
            </span>
            <h2 className="type-title-l text-on-surface">{title}</h2>
            {message && <p className="mt-1.5 max-w-xs type-body-m text-on-surface-variant">{message}</p>}
            {action && <div className="mt-6">{action}</div>}
        </div>
    );
}

/** A load failed. Says whether it's the connection and offers a retry — never pretends the data is empty. */
export function ErrorState({ error, onRetry, className }: { error?: unknown; onRetry?: () => void; className?: string }) {
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    const message = offline
        ? "You're offline. Reconnect and try again."
        : describeError(error) || "Something went wrong while loading. Your data is safe.";
    return (
        <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
            <span className="mb-5 flex size-20 items-center justify-center rounded-xl bg-error-container text-on-error-container">
                <Icon name={offline ? "wifi_off" : "error"} size={36} />
            </span>
            <h2 className="type-title-l text-on-surface">{offline ? "No connection" : "Couldn't load"}</h2>
            <p className="mt-1.5 max-w-xs type-body-m text-on-surface-variant">{message}</p>
            {onRetry && (
                <Button className="mt-6" variant="tonal" icon="refresh" onClick={onRetry}>
                    Try again
                </Button>
            )}
        </div>
    );
}

function describeError(e: unknown): string {
    if (!e) return "";
    const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
    if (/JWT|session|auth/i.test(msg)) return "Your session expired. Lock and unlock the app to sign in again.";
    if (/fetch|network|Failed to fetch/i.test(msg)) return "Couldn't reach the server. Check your connection.";
    return msg.length < 140 ? msg : "";
}
