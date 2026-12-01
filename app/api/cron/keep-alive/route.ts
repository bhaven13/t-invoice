import { isCronAuthorized } from "@/lib/cron-auth";
import { getServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    // Verify this is called by Vercel Cron. Fails closed if CRON_SECRET is unset.
    if (!isCronAuthorized(request)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // Lightweight ping — just touch the settings table
        const supabase = await getServerSupabase();
        const { error } = await supabase
            .from("settings")
            .select("id")
            .limit(1);

        if (error) throw error;

        console.log("[keep-alive] Supabase pinged successfully at", new Date().toISOString());
        return NextResponse.json({ ok: true, pingedAt: new Date().toISOString() });
    } catch (err) {
        const error = err as Error;
        console.error("[keep-alive] Failed to ping Supabase:", error.message);
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
}
