import { getServerSupabase } from "@/lib/supabase-server";
import { computeTotals, resolveGstType } from "@/lib/domain/gst";
import { dueRetainerDates, nextRetainerDate } from "@/lib/domain/retainer";
import { ymd, today as todayFn } from "@/lib/domain/dates";
import { dueDateFor } from "@/lib/domain/terms";

/**
 * Create any missing monthly invoices for one retainer, up to today.
 * One invoice per month on the retainer's generation day. A month counts as
 * done if ANY invoice (including a cancelled one) exists for this retainer in
 * that month — so cancelled retainer invoices are never re-created.
 */
export async function generateRetainerInvoices(retainerId: string) {
    const supabase = await getServerSupabase();

    const { data: retainer, error } = await supabase.from("retainers").select("*, clients(*)").eq("id", retainerId).single();
    if (error || !retainer) throw error ?? new Error("Retainer not found");
    if (!retainer.is_active) return { success: true, count: 0 };

    const { data: settings } = await supabase.from("settings").select("*").limit(1).maybeSingle();
    const gstEnabled = settings?.gst_enabled ?? true;
    const gstRate = Number(settings?.gst_rate ?? 18);
    const gstType = resolveGstType(settings?.state_code, retainer.clients);
    const terms: string | null = settings?.default_payment_terms || null;

    const today = todayFn();
    const dates = dueRetainerDates(retainer, today);

    const { data: existing, error: exErr } = await supabase.from("invoices").select("date").eq("retainer_id", retainer.id);
    if (exErr) throw exErr;
    const doneMonths = new Set((existing ?? []).map((i: { date: string }) => i.date.slice(0, 7)));

    let count = 0;
    for (const d of dates) {
        const date = ymd(d);
        if (doneMonths.has(date.slice(0, 7))) continue;
        const t = computeTotals([{ quantity: 1, rate: Number(retainer.amount) }], { gstEnabled, rate: gstRate, type: gstType });
        const { error: rpcErr } = await supabase.rpc("create_invoice_with_items", {
            p_invoice: {
                date,
                due_date: dueDateFor(date, terms),
                client_id: retainer.client_id,
                retainer_id: retainer.id,
                subtotal: t.subtotal,
                gst_total: t.gst,
                grand_total: t.total,
                status: "sent",
                type: "retainer",
                gst_type: gstType,
                gst_rate: gstEnabled ? gstRate : 0,
                payment_terms: terms,
                settings_snapshot: settings ?? null,
            },
            p_items: [{ service_name: retainer.name, quantity: 1, rate: t.subtotal, amount: t.subtotal }],
            p_invoice_number: null,
        });
        if (rpcErr) throw rpcErr;
        doneMonths.add(date.slice(0, 7));
        count++;
    }

    await supabase
        .from("retainers")
        .update({ next_invoice_date: ymd(nextRetainerDate(retainer.generation_day || 1, today)) })
        .eq("id", retainerId);

    return { success: true, count };
}
