"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Warn before discarding unsaved form changes: on reload/close (beforeunload)
 * and on in-app Back/Close (returns `leave(href)` + dialog state).
 */
export function useUnsavedGuard(dirty: boolean) {
    const router = useRouter();
    const [pending, setPending] = useState<string | null>(null);

    useEffect(() => {
        if (!dirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [dirty]);

    const leave = useCallback(
        (href: string) => {
            if (dirty) setPending(href);
            else router.push(href);
        },
        [dirty, router]
    );

    return {
        leave,
        confirmOpen: pending !== null,
        cancel: () => setPending(null),
        discard: () => {
            const to = pending;
            setPending(null);
            if (to) router.push(to);
        },
    };
}
