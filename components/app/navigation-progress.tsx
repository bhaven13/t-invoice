"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Thin M3 progress bar at the top while moving between screens, so a tap
 * always gets instant feedback. Starts on internal link taps, finishes when
 * the new route renders.
 */
export function NavigationProgress() {
    const pathname = usePathname();
    const search = useSearchParams();
    const [state, setState] = useState<"idle" | "loading" | "done">("idle");
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => {
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as HTMLElement).closest("a");
            if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
            const url = new URL(a.href, location.href);
            if (url.origin !== location.origin) return;
            if (url.pathname === location.pathname && url.search === location.search) return;
            window.clearTimeout(timer.current);
            // Only show for navigations that take noticeable time.
            const from = location.href;
            timer.current = window.setTimeout(() => location.href === from && setState("loading"), 120);
        };
        document.addEventListener("click", onClick, true);
        return () => document.removeEventListener("click", onClick, true);
    }, []);

    // Route changed -> finish the bar (state adjusted during render, not in an effect).
    const routeKey = `${pathname}?${search.toString()}`;
    const [lastKey, setLastKey] = useState(routeKey);
    if (routeKey !== lastKey) {
        setLastKey(routeKey);
        if (state === "loading") setState("done");
    }

    useEffect(() => {
        if (state !== "done") return;
        const t = window.setTimeout(() => setState("idle"), 400);
        return () => window.clearTimeout(t);
    }, [state]);

    if (state === "idle") return null;
    return (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-1 pt-[env(safe-area-inset-top)]" role="progressbar" aria-label="Loading">
            <div
                className="h-1 rounded-r-full bg-primary"
                style={{
                    width: state === "done" ? "100%" : "75%",
                    opacity: state === "done" ? 0 : 1,
                    transition:
                        state === "done"
                            ? "width 200ms var(--ease-standard), opacity 300ms 150ms"
                            : "width 8s cubic-bezier(0.1, 0.7, 0.2, 1)",
                    animation: state === "loading" ? "nav-start 400ms var(--ease-emphasized-decelerate)" : undefined,
                }}
            />
            <style>{`@keyframes nav-start{from{width:0}}`}</style>
        </div>
    );
}
