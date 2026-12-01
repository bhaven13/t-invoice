"use client";

/**
 * Write layer: every change goes through here and then invalidates the
 * affected caches, so lists, details and the dashboard never show stale data.
 */
import { mutate } from "swr";
import { DEMO, supabase } from "@/lib/supabase";
import type { Client, Expense, InvoiceStatus, Retainer, Service, Settings } from "@/types";
import { computeTotals, type GstType } from "@/lib/domain/gst";
import { round2 } from "@/lib/domain/money";

type Entity = "invoices" | "clients" | "retainers" | "expenses" | "services" | "settings" | "series";

export function invalidate(...entities: Entity[]) {
    const set = new Set<string>(entities);
    return mutate((key) => Array.isArray(key) && set.has(key[0] as string), undefined, { revalidate: true });
}

/** Refresh everything (pull-to-refresh, app returning to foreground). */
export function refreshAll() {
    return mutate(() => true, undefined, { revalidate: true });
}

async function check<T = unknown>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
    const { data, error } = await p;
    if (error) throw error;
    return data as T;
}

/* ------------------------------------------------------------- invoices -- */

export interface InvoiceDraft {
    client_id: string;
    date: string;
    due_date: string | null;
    payment_terms: string | null;
    /** Empty -> next number in the series is allocated by the database. */
    invoice_number: string;
    gst_enabled: boolean;
    gst_rate: number;
    gst_type: GstType;
    items: { service_name: string; quantity: number; rate: number }[];
}

function money(d: InvoiceDraft) {
    const t = computeTotals(d.items, { gstEnabled: d.gst_enabled, rate: d.gst_rate, type: d.gst_type });
    return {
        subtotal: t.subtotal,
        gst_total: t.gst,
        grand_total: t.total,
        gst_rate: d.gst_enabled ? d.gst_rate : 0,
        items: d.items.map((i) => ({
            service_name: i.service_name.trim(),
            quantity: i.quantity,
            rate: round2(i.rate),
            amount: round2(i.quantity * i.rate),
        })),
    };
}

async function settingsSnapshot() {
    const { data } = await supabase.from("settings").select("*").limit(1).maybeSingle();
    return data;
}

export async function createInvoice(d: InvoiceDraft, status: "draft" | "sent"): Promise<string> {
    const m = money(d);
    const id = await check<string>(
        supabase.rpc("create_invoice_with_items", {
            p_invoice: {
                date: d.date,
                due_date: d.due_date,
                client_id: d.client_id,
                subtotal: m.subtotal,
                gst_total: m.gst_total,
                grand_total: m.grand_total,
                status,
                type: "one-time",
                gst_type: d.gst_type,
                gst_rate: m.gst_rate,
                payment_terms: d.payment_terms,
                settings_snapshot: await settingsSnapshot(),
            },
            p_items: m.items,
            p_invoice_number: d.invoice_number.trim() || null,
        })
    );
    await invalidate("invoices", "clients", "series");
    return id;
}

/**
 * Save edits to an invoice. Status is NOT touched (editing a paid invoice
 * keeps it paid; the database re-derives paid/unpaid from payments vs total).
 */
export async function updateInvoice(id: string, d: InvoiceDraft, opts: { issue?: boolean } = {}) {
    const m = money(d);
    const number = d.invoice_number.trim();
    if (!number) throw new Error("Invoice number can't be empty.");

    const { data: clash } = await supabase.from("invoices").select("id").eq("invoice_number", number).neq("id", id).limit(1);
    if (clash?.length) throw new Error(`Invoice number “${number}” is already used.`);

    const { data: before, error: e0 } = await supabase.from("invoice_items").select("service_name, quantity, rate, amount").eq("invoice_id", id);
    if (e0) throw e0;

    const patch: Record<string, unknown> = {
        invoice_number: number,
        date: d.date,
        due_date: d.due_date,
        payment_terms: d.payment_terms,
        client_id: d.client_id,
        subtotal: m.subtotal,
        gst_total: m.gst_total,
        grand_total: m.grand_total,
        gst_type: d.gst_type,
        gst_rate: m.gst_rate,
        settings_snapshot: await settingsSnapshot(),
    };
    if (opts.issue) patch.status = "sent";
    await check(supabase.from("invoices").update(patch).eq("id", id).select("id"));

    // Replace items; restore the previous set if the insert fails.
    await check(supabase.from("invoice_items").delete().eq("invoice_id", id).select("id"));
    const { error: insErr } = await supabase.from("invoice_items").insert(m.items.map((i) => ({ ...i, invoice_id: id })));
    if (insErr) {
        if (before?.length) await supabase.from("invoice_items").insert(before.map((i) => ({ ...i, invoice_id: id })));
        throw insErr;
    }
    await invalidate("invoices", "clients", "series");
}

export async function setInvoiceStatus(id: string, status: Extract<InvoiceStatus, "sent" | "draft">) {
    await check(supabase.from("invoices").update({ status }).eq("id", id).select("id"));
    await invalidate("invoices", "clients");
}

/** Cancel an issued invoice: it keeps its number (no gap in the series) but stops counting. */
export async function cancelInvoice(id: string, reason: string | null) {
    await check(
        supabase.from("invoices").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancel_reason: reason || null }).eq("id", id).select("id")
    );
    await invalidate("invoices", "clients");
}

export async function restoreInvoice(id: string) {
    await check(supabase.from("invoices").update({ status: "sent", cancelled_at: null, cancel_reason: null }).eq("id", id).select("id"));
    await invalidate("invoices", "clients");
}

/** Only drafts can be deleted — issued invoices are cancelled instead. */
export async function deleteDraftInvoice(id: string) {
    const { data } = await supabase.from("invoices").select("status").eq("id", id).single();
    if (data && data.status !== "draft") throw new Error("Only drafts can be deleted. Cancel issued invoices instead.");
    await check(supabase.from("invoices").delete().eq("id", id).select("id"));
    await invalidate("invoices", "clients", "series");
}

export async function recordPayment(p: { invoice_id: string; date: string; amount: number; method: string | null; reference: string | null }) {
    if (!(p.amount > 0)) throw new Error("Enter an amount greater than zero.");
    await check(supabase.from("payments").insert({ ...p, amount: round2(p.amount) }).select("id"));
    await invalidate("invoices", "clients");
}

export async function deletePayment(id: string) {
    await check(supabase.from("payments").delete().eq("id", id).select("id"));
    await invalidate("invoices", "clients");
}

/* -------------------------------------------------------------- clients -- */

export type ClientInput = Omit<Client, "id" | "created_at" | "archived">;

function cleanClient(c: ClientInput) {
    const t = (v: string | null | undefined) => (v ?? "").trim() || null;
    return {
        name: c.name.trim(),
        contact_person: t(c.contact_person),
        phone: t(c.phone),
        email: t(c.email),
        address: t(c.address),
        website: t(c.website),
        gst_number: t(c.gst_number)?.replace(/\s+/g, "").toUpperCase() ?? null,
        pan_number: t(c.pan_number)?.replace(/\s+/g, "").toUpperCase() ?? null,
        state_code: t(c.state_code),
    };
}

export async function createClient(c: ClientInput): Promise<Client> {
    const row = await check<Client>(supabase.from("clients").insert(cleanClient(c)).select().single());
    await invalidate("clients");
    return row;
}

export async function updateClient(id: string, c: ClientInput) {
    await check(supabase.from("clients").update(cleanClient(c)).eq("id", id).select("id"));
    await invalidate("clients", "invoices");
}

export async function setClientArchived(id: string, archived: boolean) {
    await check(supabase.from("clients").update({ archived }).eq("id", id).select("id"));
    await invalidate("clients");
}

/** Deletes a client with no invoices (and its retainers). */
export async function deleteClient(id: string) {
    const { count } = await supabase.from("invoices").select("id", { count: "exact", head: true }).eq("client_id", id);
    if (count) throw new Error(`This client has ${count} invoice${count === 1 ? "" : "s"}, so it can't be deleted. Archive it instead.`);
    await check(supabase.from("clients").delete().eq("id", id).select("id"));
    await invalidate("clients", "retainers");
}

/* ------------------------------------------------------------ retainers -- */

export type RetainerInput = Pick<Retainer, "client_id" | "name" | "amount" | "start_date" | "end_date" | "generation_day" | "is_active">;

export async function saveRetainer(id: string | null, r: RetainerInput): Promise<string> {
    const row = { ...r, name: r.name.trim(), amount: round2(r.amount), end_date: r.end_date || null };
    const saved = id
        ? await check<{ id: string }>(supabase.from("retainers").update(row).eq("id", id).select("id").single())
        : await check<{ id: string }>(supabase.from("retainers").insert({ ...row, next_invoice_date: r.start_date }).select("id").single());
    await invalidate("retainers", "clients");
    return saved.id;
}

export async function setRetainerActive(id: string, is_active: boolean) {
    await check(supabase.from("retainers").update({ is_active }).eq("id", id).select("id"));
    await invalidate("retainers", "clients");
}

export async function deleteRetainer(id: string) {
    await check(supabase.from("retainers").delete().eq("id", id).select("id"));
    await invalidate("retainers", "clients");
}

/**
 * Create this retainer's due invoices right after it's saved (server-side,
 * same rules as the daily job). Returns how many were created.
 */
export async function generateRetainerNow(retainerId: string): Promise<number> {
    if (DEMO) return 0; // the daily job does this on a real install
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch("/api/retainers/generate", {
        method: "POST",
        headers: { "content-type": "application/json", ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        body: JSON.stringify({ retainerId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.success) throw new Error(body.message || "Couldn't create the retainer's invoices.");
    await invalidate("invoices", "retainers", "clients", "series");
    return body.created ?? 0;
}

/* ------------------------------------------------------------- expenses -- */

export type ExpenseInput = Pick<Expense, "date" | "category" | "description" | "amount" | "payment_method">;

export async function saveExpense(id: string | null, e: ExpenseInput) {
    const row = { ...e, amount: round2(e.amount), description: e.description?.trim() || null };
    if (id) await check(supabase.from("expenses").update(row).eq("id", id).select("id"));
    else await check(supabase.from("expenses").insert(row).select("id"));
    await invalidate("expenses", "invoices");
}

export async function deleteExpense(id: string) {
    await check(supabase.from("expenses").delete().eq("id", id).select("id"));
    await invalidate("expenses", "invoices");
}

/* ------------------------------------------------------- services/settings -- */

export async function saveService(id: string | null, s: Pick<Service, "name" | "rate">) {
    const row = { name: s.name.trim(), rate: round2(s.rate) };
    if (id) await check(supabase.from("services").update(row).eq("id", id).select("id"));
    else await check(supabase.from("services").insert(row).select("id"));
    await invalidate("services");
}

export async function deleteService(id: string) {
    await check(supabase.from("services").delete().eq("id", id).select("id"));
    await invalidate("services");
}

export async function addServices(rows: Pick<Service, "name" | "rate">[]) {
    if (rows.length) await check(supabase.from("services").insert(rows).select("id"));
    await invalidate("services");
}

/**
 * Save ONLY the given settings fields. (Previously each settings screen wrote
 * back the whole row it had loaded, which could reset the invoice counter.)
 */
export async function saveSettings(patch: Partial<Omit<Settings, "id">>) {
    const { data: existing, error } = await supabase.from("settings").select("id").limit(1).maybeSingle();
    if (error) throw error;
    if (existing) await check(supabase.from("settings").update(patch).eq("id", existing.id).select("id"));
    else await check(supabase.from("settings").insert(patch).select("id"));
    await invalidate("settings", "series");
}

/** Upload a branding image to the public `branding` bucket; returns its public URL. */
export async function uploadBranding(kind: "logo" | "seal" | "upi-qr", file: File): Promise<string> {
    if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
    if (file.size > 2 * 1024 * 1024) throw new Error("Image is too large (max 2 MB).");
    const ext = (file.name.split(".").pop() || "png").toLowerCase();
    const path = `${kind}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("branding").upload(path, file, { upsert: true, contentType: file.type, cacheControl: "31536000" });
    if (error) throw error;
    return supabase.storage.from("branding").getPublicUrl(path).data.publicUrl;
}
