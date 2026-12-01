"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { Icon, LoadingIndicator, Spinner } from "@/components/m3";

const LENGTH = 4;

/** Sign out and return to the passcode screen. */
export async function lockApp() {
    await supabase.auth.signOut();
}

export function PasscodeGuard({ children }: { children: React.ReactNode }) {
    const [authed, setAuthed] = useState<boolean | null>(null);
    const [verifying, setVerifying] = useState(false);
    const [code, setCode] = useState("");
    const [error, setError] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => setAuthed(!!session));
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => setAuthed(!!session));
        return () => subscription.unsubscribe();
    }, []);

    const fail = useCallback((msg: string | null) => {
        setError(true);
        setMessage(msg);
        setCode("");
        window.setTimeout(() => setError(false), 450);
    }, []);

    const attempt = useCallback(
        async (passcode: string) => {
            if (!navigator.onLine) {
                setCode("");
                setMessage("You're offline. Connect to the internet to unlock.");
                return;
            }
            setVerifying(true);
            setMessage(null);
            try {
                const res = await fetch("/api/auth/login", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ passcode }),
                });
                const body = await res.json().catch(() => ({}));
                if (res.status === 429) return fail(body.error || "Too many attempts. Try again in a few minutes.");
                if (res.status === 401) return fail("Wrong passcode");
                if (!res.ok) return fail(body.error || "Couldn't sign in. Try again.");
                const { error: sessionError } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
                if (sessionError) throw sessionError;
            } catch {
                fail(navigator.onLine ? "Couldn't reach the server. Try again." : "You're offline. Connect to the internet to unlock.");
            } finally {
                setVerifying(false);
            }
        },
        [fail]
    );

    const press = useCallback(
        (d: string) => {
            if (verifying || code.length >= LENGTH) return;
            setMessage(null);
            const next = code + d;
            setCode(next);
            if (next.length === LENGTH) void attempt(next);
        },
        [attempt, verifying, code]
    );
    const backspace = useCallback(() => !verifying && setCode((p) => p.slice(0, -1)), [verifying]);

    // Physical keyboard (desktop / iPad keyboard)
    useEffect(() => {
        if (authed !== false) return;
        const onKey = (e: KeyboardEvent) => {
            if (/^\d$/.test(e.key)) press(e.key);
            else if (e.key === "Backspace") backspace();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [authed, press, backspace]);

    if (authed === null) return <LaunchScreen />;
    if (authed) return <>{children}</>;

    return (
        <div
            className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-surface px-6"
            style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
        >
            <div className="mb-10 flex flex-col items-center text-center">
                <Image src="/icon.png" alt="" width={80} height={80} className="mb-5 rounded-[22px] shadow-2" priority />
                <h1 className="type-headline-s text-on-surface">T-Invoice</h1>
                <p className={cn("mt-1 min-h-5 type-body-m", message ? "text-error" : "text-on-surface-variant")} role="status">
                    {verifying ? "Checking…" : message || "Enter your passcode"}
                </p>
            </div>

            <div className={cn("mb-12 flex h-4 gap-5", error && "animate-shake")} aria-label={`${code.length} of ${LENGTH} digits entered`}>
                {Array.from({ length: LENGTH }).map((_, i) => (
                    <span
                        key={i}
                        className={cn(
                            "size-4 rounded-full transition-all duration-200 [transition-timing-function:var(--ease-spring-fast)]",
                            code.length > i ? "scale-110 bg-primary" : "bg-surface-container-highest"
                        )}
                    />
                ))}
            </div>

            <div className="grid w-full max-w-[300px] grid-cols-3 gap-x-6 gap-y-4">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
                    <Key key={n} onPress={() => press(n)}>{n}</Key>
                ))}
                <span />
                <Key onPress={() => press("0")}>0</Key>
                <button
                    type="button"
                    aria-label="Delete"
                    onClick={backspace}
                    className="state-layer mx-auto flex size-[76px] items-center justify-center rounded-full text-on-surface-variant"
                >
                    {verifying ? <Spinner size={24} /> : <Icon name="backspace" size={28} />}
                </button>
            </div>
        </div>
    );
}

function Key({ children, onPress }: { children: React.ReactNode; onPress: () => void }) {
    return (
        <button
            type="button"
            onClick={onPress}
            className="state-layer press-morph mx-auto flex size-[76px] items-center justify-center rounded-full bg-surface-container-high text-[28px] font-[450] text-on-surface active:rounded-xl"
        >
            {children}
        </button>
    );
}

/**
 * Shown while the saved session is checked. Matches the iOS launch image
 * (same icon, same place) so opening the app feels like one smooth step;
 * the loading indicator only appears if the check takes a moment.
 */
function LaunchScreen() {
    const [slow, setSlow] = useState(false);
    useEffect(() => {
        const t = window.setTimeout(() => setSlow(true), 350);
        return () => window.clearTimeout(t);
    }, []);
    return (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-surface" aria-busy="true" aria-label="Opening T-Invoice">
            <Image src="/icon.png" alt="" width={240} height={240} className="h-auto w-[26vw] rounded-[22.5%]" priority />
            <div className="mt-10 h-12 transition-opacity duration-300" style={{ opacity: slow ? 1 : 0 }}>
                <LoadingIndicator size={44} />
            </div>
        </div>
    );
}
