"use client";

/**
 * Read layer: every screen loads data through these SWR hooks, so caching,
 * refresh-on-focus, reconnect, pull-to-refresh and invalidation after a
 * mutation all behave the same everywhere. Keys are arrays whose first
 * element is the entity (see invalidate() in mutations.ts).
 */
import useSWR from "swr";
import { supabase } from "@/lib/supabase";
import type { Client, Expense, Invoice, Retainer, Service, Settings } from "@/types";
import type { SeriesStatus } from "@/lib/domain/numbering";
import { invoiceView } from "@/lib/domain/invoice";
import { resolvePeriod, ymd, parseYmd, today, type PeriodId } from "@/lib/domain/dates";
import { round2 } from "@/lib/domain/money";

async function unwrap<T>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
    const { data, error } = await p;
    if (error) throw error;
    return data as T;
}

/* ------------------------------------------------------------- invoices -- */

export type InvoiceRow = Pick<
    Invoice,
    "id" | "invoice_number" | "date" | "due_date" | "status" | "grand_total" | "amount_paid" | "client_id" | "type" | "created_at"
> & { client: { id: string; name: string } | null };

const INVOICE_LIST_COLS = "id, invoice_number, date, due_date, status, grand_total, amount_paid, client_id, type, created_at, client:clients(id, name)";

export function useInvoices() {
    return useSWR(["invoices", "list"], () =>
        unwrap<InvoiceRow[]>(
            supabase.from("invoices").select(INVOICE_LIST_COLS).order("date", { ascending: false }).order("created_at", { ascending: false })
        )
    );
}

export function useInvoice(id: string | undefined) {
    return useSWR(id ? ["invoices", "detail", id] : null, async () => {
        const inv = await unwrap<Invoice & { client: Invoice["client"]; items: Invoice["items"]; payments: Invoice["payments"] }>(
            supabase
                .from("invoices")
                .select("*, client:clients(*), items:invoice_items(*), payments(*)")
                .eq("id", id!)
                .single()
        );
        inv.payments = (inv.payments ?? []).sort((a, b) => (a.date < b.date ? 1 : -1));
        return inv;
    });
}

/* ------------------------------------------------------------- clients -- */

export interface ClientRow extends Client {
    billed: number;
    outstanding: number;
    overdue: number;
    activeRetainers: number;
    invoiceCount: number;
}

export function useClients() {
    return useSWR(["clients", "list"], async () => {
        const rows = await unwrap<(Client & { invoices: InvoiceRow[]; retainers: { is_active: boolean }[] })[]>(
            supabase
                .from("clients")
                .select("*, invoices(id, status, grand_total, amount_paid, due_date, date), retainers(is_active)")
                .order("name")
        );
        const now = today();
        return rows.map(({ invoices, retainers, ...c }): ClientRow => {
            let billed = 0, outstanding = 0, overdue = 0;
            for (const inv of invoices ?? []) {
                const v = invoiceView(inv, now);
                if (v.isIssued) billed += inv.grand_total;
                if (v.isReceivable) outstanding += v.balance;
                if (v.state === "overdue") overdue += v.balance;
            }
            return {
                ...c,
                billed: round2(billed),
                outstanding: round2(outstanding),
                overdue: round2(overdue),
                activeRetainers: (retainers ?? []).filter((r) => r.is_active).length,
                invoiceCount: (invoices ?? []).length,
            };
        });
    });
}

export function useClient(id: string | undefined) {
    return useSWR(id ? ["clients", "detail", id] : null, async () => {
        const [client, invoices, retainers] = await Promise.all([
            unwrap<Client>(supabase.from("clients").select("*").eq("id", id!).single()),
            unwrap<InvoiceRow[]>(
                supabase.from("invoices").select(INVOICE_LIST_COLS).eq("client_id", id!).order("date", { ascending: false }).order("created_at", { ascending: false })
            ),
            unwrap<Retainer[]>(supabase.from("retainers").select("*").eq("client_id", id!).order("created_at")),
        ]);
        return { client, invoices, retainers };
    });
}

/** Lightweight list for pickers (invoice / retainer forms). */
export function useClientOptions() {
    return useSWR(["clients", "options"], () =>
        unwrap<Client[]>(supabase.from("clients").select("*").order("name"))
    );
}

/* ----------------------------------------------------------- retainers -- */

export function useRetainers() {
    return useSWR(["retainers", "list"], () =>
        unwrap<Retainer[]>(supabase.from("retainers").select("*, client:clients(id, name)").order("created_at", { ascending: false }))
    );
}

export function useRetainer(id: string | undefined) {
    return useSWR(id ? ["retainers", "detail", id] : null, () =>
        unwrap<Retainer>(supabase.from("retainers").select("*").eq("id", id!).single())
    );
}

/* ------------------------------------------------------------ expenses -- */

export function useExpenses(month: Date) {
    const start = ymd(new Date(month.getFullYear(), month.getMonth(), 1));
    const end = ymd(new Date(month.getFullYear(), month.getMonth() + 1, 1));
    return useSWR(["expenses", "month", start], () =>
        unwrap<Expense[]>(
            supabase.from("expenses").select("*").gte("date", start).lt("date", end).order("date", { ascending: false }).order("created_at", { ascending: false })
        )
    );
}

export function useExpense(id: string | undefined) {
    return useSWR(id ? ["expenses", "detail", id] : null, () => unwrap<Expense>(supabase.from("expenses").select("*").eq("id", id!).single()));
}

/* ------------------------------------------------------ services/settings -- */

export function useServices() {
    return useSWR(["services", "list"], () => unwrap<Service[]>(supabase.from("services").select("*").order("name")));
}

export function useSettings() {
    return useSWR(["settings"], async () => {
        const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
        if (error) throw error;
        return data as Settings | null;
    });
}

/** Next invoice number for an invoice date + last issued number in that series. */
export function useSeriesStatus(date: string | null) {
    return useSWR(date ? ["series", date] : null, async () => {
        const { data, error } = await supabase.rpc("invoice_series_status", { p_date: date });
        if (error) throw error;
        return data as SeriesStatus | null;
    });
}

/* ----------------------------------------------------------- dashboard -- */

export interface DashboardData {
    revenue: number;
    prevRevenue: number;
    growth: number | null;
    invoiceCount: number;
    expenses: number;
    outstanding: number;
    overdueAmount: number;
    overdueCount: number;
    draftCount: number;
    attention: InvoiceRow[];
    recent: InvoiceRow[];
}

export function useDashboard(periodId: PeriodId) {
    return useSWR(["invoices", "dashboard", periodId], async (): Promise<DashboardData> => {
        const p = resolvePeriod(periodId);
        const [all, exp] = await Promise.all([
            unwrap<InvoiceRow[]>(
                supabase.from("invoices").select(INVOICE_LIST_COLS).order("date", { ascending: false }).order("created_at", { ascending: false })
            ),
            unwrap<{ amount: number }[]>(supabase.from("expenses").select("amount").gte("date", ymd(p.start)).lte("date", ymd(p.end))),
        ]);
        const now = today();
        const inRange = (d: string, a: Date, b: Date) => {
            const x = parseYmd(d);
            return !!x && x >= a && x <= b;
        };
        let revenue = 0, prevRevenue = 0, count = 0, outstanding = 0, overdueAmount = 0, overdueCount = 0, draftCount = 0;
        const attention: InvoiceRow[] = [];
        for (const inv of all) {
            const v = invoiceView(inv, now);
            if (v.isIssued && inRange(inv.date, p.start, p.end)) { revenue += inv.grand_total; count++; }
            if (v.isIssued && inRange(inv.date, p.prevStart, p.prevEnd)) prevRevenue += inv.grand_total;
            if (v.isReceivable) outstanding += v.balance;
            if (v.state === "overdue") { overdueAmount += v.balance; overdueCount++; attention.push(inv); }
            if (v.state === "draft") { draftCount++; attention.push(inv); }
        }
        return {
            revenue: round2(revenue),
            prevRevenue: round2(prevRevenue),
            growth: prevRevenue > 0 ? ((revenue - prevRevenue) / prevRevenue) * 100 : null,
            invoiceCount: count,
            expenses: round2(exp.reduce((s, e) => s + Number(e.amount), 0)),
            outstanding: round2(outstanding),
            overdueAmount: round2(overdueAmount),
            overdueCount,
            draftCount,
            attention: attention.slice(0, 6),
            recent: all.slice(0, 6),
        };
    });
}
