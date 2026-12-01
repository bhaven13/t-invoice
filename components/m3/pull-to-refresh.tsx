"use client";

import * as React from "react";
import { Icon } from "./icon";
import { Spinner } from "./progress";

const THRESHOLD = 72;
const MAX = 120;

/**
 * Pull-to-refresh for home-screen apps (which have no reload button).
 * Pull down while the page is scrolled to the top; release past the threshold.
 */
export function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> | void }) {
    const [pull, setPull] = React.useState(0);
    const [busy, setBusy] = React.useState(false);
    const start = React.useRef<number | null>(null);
    const pullRef = React.useRef(0);
    const busyRef = React.useRef(false);
    const refresh = React.useRef(onRefresh);
    React.useEffect(() => {
        refresh.current = onRefresh;
    }, [onRefresh]);

    React.useEffect(() => {
        const onStart = (e: TouchEvent) => {
            if (busyRef.current || window.scrollY > 0 || e.touches.length !== 1) return;
            // ignore pulls that start inside scrollable overlays / inputs
            if ((e.target as HTMLElement).closest("[role=dialog], input, textarea, select")) return;
            start.current = e.touches[0].clientY;
        };
        const onMove = (e: TouchEvent) => {
            if (start.current === null) return;
            const dy = e.touches[0].clientY - start.current;
            if (dy <= 0 || window.scrollY > 0) {
                pullRef.current = 0;
                setPull(0);
                return;
            }
            const eased = Math.min(MAX, dy * 0.5);
            pullRef.current = eased;
            setPull(eased);
        };
        const onEnd = async () => {
            if (start.current === null) return;
            start.current = null;
            const reached = pullRef.current >= THRESHOLD;
            pullRef.current = 0;
            setPull(0);
            if (!reached) return;
            busyRef.current = true;
            setBusy(true);
            try {
                await refresh.current();
            } finally {
                busyRef.current = false;
                setBusy(false);
            }
        };
        window.addEventListener("touchstart", onStart, { passive: true });
        window.addEventListener("touchmove", onMove, { passive: true });
        window.addEventListener("touchend", onEnd);
        window.addEventListener("touchcancel", onEnd);
        return () => {
            window.removeEventListener("touchstart", onStart);
            window.removeEventListener("touchmove", onMove);
            window.removeEventListener("touchend", onEnd);
            window.removeEventListener("touchcancel", onEnd);
        };
    }, []);

    const visible = busy || pull > 4;
    if (!visible) return null;
    const progress = Math.min(1, pull / THRESHOLD);
    const y = busy ? 56 : pull;

    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 z-50 flex justify-center"
            style={{ top: `calc(env(safe-area-inset-top) + ${y - 40}px)`, transition: busy ? "top 250ms var(--ease-spring)" : undefined }}
        >
            <span className="flex size-10 items-center justify-center rounded-full bg-primary-container text-on-primary-container shadow-2">
                {busy ? (
                    <Spinner size={22} />
                ) : (
                    <Icon name="refresh" size={22} style={{ transform: `rotate(${progress * 270}deg)`, opacity: 0.4 + progress * 0.6 }} />
                )}
            </span>
            <span className="sr-only">{busy ? "Refreshing" : ""}</span>
        </div>
    );
}
