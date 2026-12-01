import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

function constantTimeEquals(a: string, b: string): boolean {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
}

function clientIp(request: Request): string {
    const fwd = request.headers.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0].trim();
    return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: Request) {
    const appPasscode = process.env.APP_PASSCODE;
    const authEmail = process.env.SUPABASE_AUTH_EMAIL;
    const authPassword = process.env.SUPABASE_AUTH_PASSWORD;

    if (!appPasscode || !authEmail || !authPassword) {
        console.error("[auth/login] Missing APP_PASSCODE / SUPABASE_AUTH_EMAIL / SUPABASE_AUTH_PASSWORD");
        return NextResponse.json({ error: "Server not configured" }, { status: 500 });
    }

    let passcode = "";
    try {
        const body = await request.json();
        passcode = typeof body?.passcode === "string" ? body.passcode : "";
    } catch {
        return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const ip = clientIp(request);
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });

    // 1. Lockout check
    const { data: locked } = await supabase.rpc("login_is_locked", { p_ip: ip });
    if (locked === true) {
        return NextResponse.json(
            { error: "Too many attempts. Try again in a few minutes." },
            { status: 429, headers: { "Retry-After": "900" } }
        );
    }

    // 2. Fixed delay — blunts brute forcing regardless of outcome
    await new Promise((r) => setTimeout(r, 400));

    // 3. Verify passcode
    if (!constantTimeEquals(passcode, appPasscode)) {
        await supabase.rpc("record_login_result", { p_ip: ip, p_success: false });
        return NextResponse.json({ error: "Incorrect passcode" }, { status: 401 });
    }

    // 4. Exchange for a real Supabase session (credentials never leave the server)
    const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail,
        password: authPassword,
    });

    if (error || !data.session) {
        console.error("[auth/login] Supabase sign-in failed:", error?.message);
        await supabase.rpc("record_login_result", { p_ip: ip, p_success: false });
        return NextResponse.json({ error: "Authentication failed" }, { status: 502 });
    }

    await supabase.rpc("record_login_result", { p_ip: ip, p_success: true });

    return NextResponse.json({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
    });
}
