"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const CHECK_EVERY_MS = 30 * 60 * 1000;
const RELOAD_GUARD = "t-invoice:chunk-reload";

/**
 * Keeps a home-screen app current without losing work:
 * - checks for a new version on launch, every 30 min, and when the app returns to the foreground;
 * - once the new version takes over, offers "Reload" (never reloads on its own — that would
 *   throw away a half-filled form);
 * - if the old version tries to open a screen whose code was replaced by a deploy
 *   (ChunkLoadError), reloads once so the user lands on the new version instead of a blank page.
 */
export function UpdateWatcher() {
    useEffect(() => {
        // --- recover from stale code after a deploy ---
        const isChunkError = (reason: unknown) => {
            const msg = reason instanceof Error ? `${reason.name} ${reason.message}` : String(reason ?? "");
            return /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg);
        };
        const recover = (reason: unknown) => {
            if (!isChunkError(reason)) return;
            try {
                if (sessionStorage.getItem(RELOAD_GUARD)) return; // don't loop
                sessionStorage.setItem(RELOAD_GUARD, "1");
            } catch {
                /* storage blocked — still reload once */
            }
            window.location.reload();
        };
        const onError = (e: ErrorEvent) => recover(e.error ?? e.message);
        const onRejection = (e: PromiseRejectionEvent) => recover(e.reason);
        window.addEventListener("error", onError);
        window.addEventListener("unhandledrejection", onRejection);
        // A clean load clears the guard so a later deploy can recover again.
        const clearGuard = window.setTimeout(() => {
            try {
                sessionStorage.removeItem(RELOAD_GUARD);
            } catch {
                /* noop */
            }
        }, 10_000);

        if (!("serviceWorker" in navigator)) {
            return () => {
                window.removeEventListener("error", onError);
                window.removeEventListener("unhandledrejection", onRejection);
                window.clearTimeout(clearGuard);
            };
        }

        // --- new version available ---
        let shown = false;
        // Track the version actually running: the first service worker taking control is an
        // install, every later change of controller is an update (even on a long-open page).
        let current = navigator.serviceWorker.controller;
        const onControllerChange = () => {
            const previous = current;
            current = navigator.serviceWorker.controller;
            if (!previous || shown) return;
            shown = true;
            toast("A new version of T-Invoice is ready", {
                duration: Infinity,
                action: { label: "Reload", onClick: () => window.location.reload() },
            });
        };
        navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

        const check = () => {
            if (document.visibilityState !== "visible" || !navigator.onLine) return;
            navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
        };
        check();
        const timer = window.setInterval(check, CHECK_EVERY_MS);
        document.addEventListener("visibilitychange", check);

        return () => {
            window.removeEventListener("error", onError);
            window.removeEventListener("unhandledrejection", onRejection);
            window.clearTimeout(clearGuard);
            window.clearInterval(timer);
            navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
            document.removeEventListener("visibilitychange", check);
        };
    }, []);
    return null;
}
