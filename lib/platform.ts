"use client";

/** Platform helpers for behaving like a native app on iPhone (home-screen PWA). */

export function isIOS(): boolean {
    if (typeof navigator === "undefined") return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
    if (typeof window === "undefined") return false;
    return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function canShareFile(file: File): boolean {
    try {
        return typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
    } catch {
        return false;
    }
}

/** Classic download (desktop). The object URL is revoked later, not immediately — Safari needs it alive. */
export function downloadFile(file: Blob, filename: string) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Save a file the way the platform expects. On iPhone/iPad (where <a download>
 * is unreliable in home-screen apps) this opens the share sheet, which has
 * "Save to Files". Call it synchronously from the tap handler with a ready File.
 * Returns "shared" | "downloaded" | "cancelled".
 */
export async function saveFile(file: File, opts: { title?: string; preferShare?: boolean } = {}): Promise<"shared" | "downloaded" | "cancelled"> {
    const wantShare = opts.preferShare || isIOS();
    if (wantShare && canShareFile(file)) {
        try {
            await navigator.share({ files: [file], title: opts.title ?? file.name });
            return "shared";
        } catch (e) {
            if ((e as Error).name === "AbortError") return "cancelled";
            // fall through to download
        }
    }
    downloadFile(file, file.name);
    return "downloaded";
}

/** Light haptic tick where supported (Android); silently ignored on iOS. */
export function haptic(ms = 10) {
    try {
        navigator.vibrate?.(ms);
    } catch {
        /* noop */
    }
}
