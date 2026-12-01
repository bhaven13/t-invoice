import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { generateRetainerInvoices } from "@/lib/retainer-utils";

export const dynamic = "force-dynamic";

/**
 * Create a retainer's due invoices immediately after it is saved, so the user
 * doesn't wait for the daily job. Requires the signed-in user's access token.
 */
export async function POST(request: Request) {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });

    const authClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await authClient.auth.getUser(token);
    // Only the app's own account (defence in depth alongside the database allowlist).
    const appEmail = process.env.SUPABASE_AUTH_EMAIL?.toLowerCase();
    if (userError || !userData.user || !appEmail || userData.user.email?.toLowerCase() !== appEmail) {
        return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { retainerId } = (await request.json().catch(() => ({}))) as { retainerId?: string };
    if (!retainerId || !/^[0-9a-f-]{36}$/i.test(retainerId)) {
        return NextResponse.json({ success: false, message: "Missing retainer" }, { status: 400 });
    }

    try {
        const result = await generateRetainerInvoices(retainerId);
        return NextResponse.json({ success: true, created: result.count });
    } catch (error) {
        console.error("[retainers/generate]", error);
        return NextResponse.json({ success: false, message: "Couldn't create the retainer's invoices" }, { status: 500 });
    }
}
