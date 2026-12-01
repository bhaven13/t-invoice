"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Icon, type IconName } from "./icon";

/* ----------------------------------------------------------- shared bits -- */

const noopSubscribe = () => () => {};
/** True in the browser, false during server render — portals need `document`. */
function usePortal() {
    return React.useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/** Locks page scroll, restores focus, closes on Escape, traps Tab. */
function useModal(open: boolean, panel: React.RefObject<HTMLElement | null>, onClose: () => void, dismissable = true) {
    React.useEffect(() => {
        if (!open) return;
        const prev = document.activeElement as HTMLElement | null;
        const { overflow } = document.body.style;
        document.body.style.overflow = "hidden";
        const t = window.setTimeout(() => {
            const el = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
            el?.focus();
        }, 30);
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape" && dismissable) onClose();
            if (e.key === "Tab" && panel.current) {
                const f = panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
                if (!f.length) return;
                const first = f[0];
                const last = f[f.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        };
        document.addEventListener("keydown", onKey);
        return () => {
            window.clearTimeout(t);
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = overflow;
            prev?.focus?.();
        };
    }, [open, panel, onClose, dismissable]);
}

/* ---------------------------------------------------------------- Dialog -- */

export interface DialogProps {
    open: boolean;
    onClose: () => void;
    title: string;
    icon?: IconName;
    children?: React.ReactNode;
    actions?: React.ReactNode;
    /** Prevent closing via scrim / Escape (e.g. while saving). */
    busy?: boolean;
}

/** M3 basic dialog: centred, extra-large corners, actions bottom-right. */
export function Dialog({ open, onClose, title, icon, children, actions, busy }: DialogProps) {
    const mounted = usePortal();
    const panel = React.useRef<HTMLDivElement>(null);
    useModal(open, panel, onClose, !busy);
    if (!open || !mounted) return null;
    return createPortal(
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-6" style={{ animation: "fade-in 150ms var(--ease-standard)" }}>
            <div className="absolute inset-0 bg-scrim/40" onClick={() => !busy && onClose()} />
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                className="relative w-full max-w-[400px] rounded-xl bg-surface-container-high p-6 shadow-3 outline-none"
                style={{ animation: "dialog-in 320ms var(--ease-spring) both" }}
            >
                {icon && <Icon name={icon} className="mx-auto mb-4 text-secondary" />}
                <h2 className={cn("type-headline-s text-on-surface", icon && "text-center")}>{title}</h2>
                {children && <div className="mt-4 type-body-m text-on-surface-variant">{children}</div>}
                {actions && <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>}
            </div>
        </div>,
        document.body
    );
}

/** Confirmation dialog with Cancel + confirm action. */
export function ConfirmDialog({
    open,
    onClose,
    onConfirm,
    title,
    message,
    confirmLabel = "Confirm",
    destructive,
    loading,
    icon,
}: {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: React.ReactNode;
    confirmLabel?: string;
    destructive?: boolean;
    loading?: boolean;
    icon?: IconName;
}) {
    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={title}
            icon={icon}
            busy={loading}
            actions={
                <>
                    <Button variant="text" onClick={onClose} disabled={loading} data-autofocus>
                        Cancel
                    </Button>
                    <Button variant={destructive ? "danger" : "text"} onClick={onConfirm} loading={loading}>
                        {confirmLabel}
                    </Button>
                </>
            }
        >
            {message}
        </Dialog>
    );
}

/* ----------------------------------------------------------- BottomSheet -- */

/**
 * Modal bottom sheet on phones; a centred sheet-dialog on wide screens.
 * The content scrolls; footer actions stay visible above the keyboard.
 */
export function BottomSheet({
    open,
    onClose,
    title,
    children,
    footer,
    busy,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    busy?: boolean;
}) {
    const mounted = usePortal();
    const panel = React.useRef<HTMLDivElement>(null);
    useModal(open, panel, onClose, !busy);
    if (!open || !mounted) return null;
    return createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center expanded:items-center expanded:p-6" style={{ animation: "fade-in 150ms var(--ease-standard)" }}>
            <div className="absolute inset-0 bg-scrim/40" onClick={() => !busy && onClose()} />
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                className="relative flex max-h-[92dvh] w-full max-w-[640px] flex-col rounded-t-xl bg-surface-container-low shadow-3 outline-none expanded:rounded-xl"
                style={{ animation: "sheet-in 380ms var(--ease-emphasized-decelerate) both" }}
            >
                <div className="flex justify-center pt-3 expanded:hidden">
                    <span className="h-1 w-8 rounded-full bg-on-surface-variant/40" />
                </div>
                <div className="flex items-center justify-between gap-2 px-6 pb-2 pt-3">
                    <h2 className="type-title-l text-on-surface">{title}</h2>
                    <button
                        type="button"
                        aria-label="Close"
                        onClick={() => !busy && onClose()}
                        className="state-layer -mr-2 flex size-10 items-center justify-center rounded-full text-on-surface-variant"
                    >
                        <Icon name="close" />
                    </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4">{children}</div>
                {footer && (
                    <div className="flex gap-2 border-t border-outline-variant/60 px-6 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}

/* ------------------------------------------------------------------ Menu -- */

export interface MenuItem {
    label: string;
    icon?: IconName;
    onClick: () => void;
    destructive?: boolean;
    disabled?: boolean;
    hidden?: boolean;
}

/** Overflow menu anchored to a trigger (M3 Expressive: rounded, vibrant selection). */
export function Menu({ trigger, items, align = "right" }: { trigger: (props: { onClick: () => void; "aria-expanded": boolean }) => React.ReactNode; items: MenuItem[]; align?: "left" | "right" }) {
    const [open, setOpen] = React.useState(false);
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        if (!open) return;
        const close = (e: Event) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
        document.addEventListener("pointerdown", close);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", close);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);
    const visible = items.filter((i) => !i.hidden);
    return (
        <div ref={ref} className="relative">
            {trigger({ onClick: () => setOpen((v) => !v), "aria-expanded": open })}
            {open && (
                <div
                    role="menu"
                    className={cn(
                        "absolute top-full z-50 mt-1 min-w-[200px] overflow-hidden rounded-lg bg-surface-container p-1 shadow-2",
                        align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"
                    )}
                    style={{ animation: "menu-in 220ms var(--ease-spring) both" }}
                >
                    {visible.map((it) => (
                        <button
                            key={it.label}
                            type="button"
                            role="menuitem"
                            disabled={it.disabled}
                            onClick={() => {
                                setOpen(false);
                                it.onClick();
                            }}
                            className={cn(
                                "state-layer flex h-12 w-full items-center gap-3 rounded-sm px-3 text-left type-body-l disabled:opacity-40",
                                it.destructive ? "text-error" : "text-on-surface"
                            )}
                        >
                            {it.icon && <Icon name={it.icon} className={it.destructive ? "text-error" : "text-on-surface-variant"} />}
                            {it.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
