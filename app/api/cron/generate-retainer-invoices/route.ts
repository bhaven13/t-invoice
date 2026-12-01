import { isCronAuthorized } from "@/lib/cron-auth";
import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";
import { generateRetainerInvoices } from "@/lib/retainer-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    try {
        // Only Vercel Cron (sends this header when CRON_SECRET is set). Fails closed.
        if (!isCronAuthorized(request)) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const supabase = await getServerSupabase();

        // Get all active retainers
        const { data: retainers, error } = await supabase
            .from("retainers")
            .select("*")
            .eq("is_active", true);

        if (error) throw error;

        const results = [];
        for (const retainer of retainers || []) {
            try {
                const result = await generateRetainerInvoices(retainer.id);
                results.push({ retainer_id: retainer.id, ...result });
            } catch (err) {
                console.error(`Failed to generate invoices for retainer ${retainer.id}:`, err);
                results.push({ retainer_id: retainer.id, error: String(err) });
            }
        }

        return NextResponse.json({
            success: true,
            processed: results.length,
            results
        });
    } catch (error) {
        console.error("Cron job error:", error);
        return NextResponse.json({ error: String(error) }, { status: 500 });
    }
}
