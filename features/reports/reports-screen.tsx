"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import {
    Avatar, Button, Card, ChipRow, ErrorState, FilterChip, Icon, IconTile, ListGroup, ListItem, Section, Skeleton, TextField, TopAppBar,
} from "@/components/m3";
import type { IconName } from "@/components/m3";
import { supabase } from "@/lib/supabase";
import { useSettings } from "@/lib/data/queries";
import { formatINR, round2 } from "@/lib/domain/money";
import { addMonths, fyLabel, fyRange, fyStartYear, formatDate, today, ymd } from "@/lib/domain/dates";
import { invoiceView } from "@/lib/domain/invoice";
import { gstr1Files, receivablesAgeing, salesRegister, salesSummary, csvFile, toCSV, gstDate, type ReportInvoice } from "@/lib/reports";
import { saveFile, canShareFile, downloadFile } from "@/lib/platform";
import { friendlyError } from "@/lib/data/errors";

type Range = { id: string; label: string; start: string; end: string };

function presets(): Range[] {
    const now = today();
    const fy = fyStartYear(now);
    const m0 = new Date(now.getFullYear(), now.getMonth(), 1);
    const lm = addMonths(m0, -1);
    const q = Math.floor((now.getMonth() - 3 + 12) % 12 / 3); // FY quarter index (Apr–Jun = 0)
    const qStart = new Date(fy + (q === 3 ? 1 : 0), (3 + q * 3) % 12, 1);
    return [
        { id: "lm", label: `Last month`, start: ymd(lm), end: ymd(new Date(lm.getFullYear(), lm.getMonth() + 1, 0)) },
        { id: "tm", label: "This month", start: ymd(m0), end: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)) },
        { id: "q", label: "This quarter", start: ymd(qStart), end: ymd(new Date(qStart.getFullYear(), qStart.getMonth() + 3, 0)) },
        { id: "fy", label: fyLabel(fy), start: ymd(fyRange(fy).start), end: ymd(fyRange(fy).end) },
        { id: "pfy", label: fyLabel(fy - 1), start: ymd(fyRange(fy - 1).start), end: ymd(fyRange(fy - 1).end) },
    ];
}

const COLS = "id, invoice_number, date, due_date, status, subtotal, gst_total, grand_total, amount_paid, gst_type, gst_rate, client:clients(name, gst_number, state_code, phone, email)";

export function ReportsScreen() {
    const [ranges] = useState(presets);
    const [range, setRange] = useState<Range>(ranges[0]);
    const [custom, setCustom] = useState(false);
    const { data: settings } = useSettings();

    const { data, error, isLoading, mutate } = useSWR(["invoices", "report", range.start, range.end], async () => {
        const [inv, all, exp, pay] = await Promise.all([
            supabase.from("invoices").select(COLS).gte("date", range.start).lte("date", range.end).order("date"),
            supabase.from("invoices").select(COLS).in("status", ["sent", "overdue"]),
            supabase.from("expenses").select("date, category, description, amount, payment_method").gte("date", range.start).lte("date", range.end).order("date"),
            supabase.from("payments").select("date, amount, method, reference, invoice:invoices(invoice_number, client:clients(name))").gte("date", range.start).lte("date", range.end).order("date"),
        ]);
        for (const r of [inv, all, exp, pay]) if (r.error) throw r.error;
        return {
            invoices: inv.data as unknown as ReportInvoice[],
            open: all.data as unknown as ReportInvoice[],
            expenses: exp.data as { date: string; category: string; description: string | null; amount: number; payment_method: string | null }[],
            payments: pay.data as unknown as { date: string; amount: number; method: string | null; reference: string | null; invoice: { invoice_number: string; client: { name: string } | null } | null }[],
        };
    });

    const summary = data ? salesSummary(data.invoices) : null;
    const collected = data ? round2(data.payments.reduce((s, p) => s + Number(p.amount), 0)) : 0;
    const spent = data ? round2(data.expenses.reduce((s, e) => s + Number(e.amount), 0)) : 0;
    const owing = useMemo(() => {
        const m = new Map<string, number>();
        for (const r of data?.open ?? []) {
            const v = invoiceView(r);
            if (v.isReceivable) m.set(r.client?.name ?? "Unknown", (m.get(r.client?.name ?? "Unknown") ?? 0) + v.balance);
        }
        return [...m.entries()].sort((a, b) => b[1] - a[1]);
    }, [data]);

    const tag = `${range.start}_to_${range.end}`;

    async function deliver(files: File[], title: string) {
        try {
            if (files.length === 1) {
                const r = await saveFile(files[0], { title });
                if (r === "downloaded") toast("Downloaded " + files[0].name);
                return;
            }
            if (canShareFile(files[0]) && navigator.canShare?.({ files })) {
                await navigator.share({ files, title });
                return;
            }
            files.forEach((f, i) => window.setTimeout(() => downloadFile(f, f.name), i * 400));
            toast(`Downloading ${files.length} files`);
        } catch (e) {
            if ((e as Error).name !== "AbortError") toast.error(friendlyError(e));
        }
    }

    const reports: { icon: IconName; title: string; sub: string; run: () => void }[] = data
        ? [
              {
                  icon: "request_quote",
                  title: "GSTR-1 files",
                  sub: "b2b, b2cs, b2cl, hsn, docs — GST Offline Tool format",
                  run: () => deliver(gstr1Files(data.invoices, settings?.state_code ?? "", settings?.hsn_code ?? "").map((f) => new File([f], `GSTR1_${tag}_${f.name}`, { type: f.type })), "GSTR-1"),
              },
              { icon: "receipt_long", title: "Sales register", sub: "Every invoice with tax split and balance", run: () => deliver([new File([salesRegister(data.invoices)], `Sales_${tag}.csv`, { type: "text/csv" })], "Sales register") },
              {
                  icon: "payments",
                  title: "Payments received",
                  sub: `${data.payments.length} payment${data.payments.length === 1 ? "" : "s"} in this period`,
                  run: () =>
                      deliver(
                          [csvFile(`Payments_${tag}.csv`, toCSV(["Date", "Invoice", "Client", "Amount", "Method", "Reference"], data.payments.map((p) => [gstDate(p.date), p.invoice?.invoice_number ?? "", p.invoice?.client?.name ?? "", round2(p.amount).toFixed(2), p.method ?? "", p.reference ?? ""])))],
                          "Payments"
                      ),
              },
              { icon: "schedule", title: "Receivables ageing", sub: "Everything still owed, by how late it is", run: () => deliver([new File([receivablesAgeing(data.open)], `Receivables_${ymd(today())}.csv`, { type: "text/csv" })], "Receivables") },
              {
                  icon: "account_balance_wallet",
                  title: "Expenses",
                  sub: `${data.expenses.length} expense${data.expenses.length === 1 ? "" : "s"} in this period`,
                  run: () =>
                      deliver(
                          [csvFile(`Expenses_${tag}.csv`, toCSV(["Date", "Category", "Description", "Amount", "Paid with"], data.expenses.map((e) => [gstDate(e.date), e.category, e.description ?? "", round2(e.amount).toFixed(2), e.payment_method ?? ""])))],
                          "Expenses"
                      ),
              },
          ]
        : [];

    return (
        <div className="animate-page">
            <TopAppBar
                title="Reports & GST"
                variant="large"
                back="/settings"
                subtitle={`${formatDate(range.start)} – ${formatDate(range.end)}`}
                below={
                    <div className="space-y-3">
                        <ChipRow>
                            {ranges.map((r) => (
                                <FilterChip key={r.id} label={r.label} selected={!custom && r.id === range.id} onClick={() => { setCustom(false); setRange(r); }} />
                            ))}
                            <FilterChip label="Custom" icon="calendar_month" selected={custom} onClick={() => { setCustom(true); setRange({ ...range, id: "custom", label: "Custom" }); }} />
                        </ChipRow>
                        {custom && (
                            <div className="grid grid-cols-2 gap-3 pt-1">
                                <TextField label="From" type="date" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} />
                                <TextField label="To" type="date" value={range.end} min={range.start} onChange={(e) => setRange({ ...range, end: e.target.value })} />
                            </div>
                        )}
                    </div>
                }
            />

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : (
                <div className="space-y-6 pt-2">
                    <Section title="GST summary">
                        <Card className="p-5">
                            {!summary || isLoading ? (
                                <div className="space-y-3"><Skeleton className="h-8 w-40" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
                            ) : (
                                <>
                                    <p className="type-label-l text-on-surface-variant">Output tax payable</p>
                                    <p className="mt-1 type-headline-m tnum font-[600]">{formatINR(summary.cgst + summary.sgst + summary.igst, { paise: true })}</p>
                                    <div className="mt-4 grid grid-cols-3 gap-2">
                                        <Mini label="CGST" value={formatINR(summary.cgst)} />
                                        <Mini label="SGST" value={formatINR(summary.sgst)} />
                                        <Mini label="IGST" value={formatINR(summary.igst)} />
                                    </div>
                                    <div className="mt-4 space-y-1.5 border-t border-outline-variant pt-3 type-body-m">
                                        <Line label="Taxable value" value={formatINR(summary.taxable, { paise: true })} />
                                        <Line label="Invoice value" value={formatINR(summary.total, { paise: true })} />
                                        <Line label="Invoices issued" value={String(summary.count)} />
                                        {summary.cancelled > 0 && <Line label="Cancelled (excluded)" value={String(summary.cancelled)} />}
                                        {summary.drafts > 0 && <Line label="Drafts (excluded)" value={String(summary.drafts)} />}
                                    </div>
                                </>
                            )}
                        </Card>
                    </Section>

                    <div className="grid grid-cols-2 gap-3">
                        <Card className="p-4">
                            <p className="flex items-center gap-1.5 type-label-l text-on-surface-variant"><Icon name="payments" size={18} /> Collected</p>
                            {data ? <p className="mt-2 type-title-l tnum font-[600]">{formatINR(collected)}</p> : <Skeleton className="mt-2 h-7 w-24" />}
                        </Card>
                        <Card className="p-4">
                            <p className="flex items-center gap-1.5 type-label-l text-on-surface-variant"><Icon name="account_balance_wallet" size={18} /> Spent</p>
                            {data ? <p className="mt-2 type-title-l tnum font-[600]">{formatINR(spent)}</p> : <Skeleton className="mt-2 h-7 w-24" />}
                        </Card>
                    </div>

                    {owing.length > 0 && (
                        <Section title="Who owes you (all time)">
                            <ListGroup>
                                {owing.slice(0, 8).map(([name, amt]) => (
                                    <ListItem key={name} leading={<Avatar name={name} />} headline={name} meta={formatINR(amt)} />
                                ))}
                            </ListGroup>
                        </Section>
                    )}

                    <Section title="Download">
                        <ListGroup>
                            {reports.map((r) => (
                                <ListItem key={r.title} onClick={r.run} leading={<IconTile icon={r.icon} tone="secondary" />} headline={r.title} supporting={r.sub} trailing={<Icon name="share" className="text-on-surface-variant" />} />
                            ))}
                        </ListGroup>
                        <p className="px-4 pt-1 type-body-s text-on-surface-variant">
                            On iPhone these open the share sheet — choose “Save to Files” or send them to your CA. GSTR-1 files follow the GST Offline Tool CSV format; have your CA review before filing.
                        </p>
                    </Section>
                    {!data && isLoading && <div className="flex justify-center"><Button variant="text" disabled>Loading…</Button></div>}
                </div>
            )}
        </div>
    );
}

function Mini({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-md bg-surface-container-low p-2.5">
            <p className="type-label-m text-on-surface-variant">{label}</p>
            <p className="truncate type-title-s tnum">{value}</p>
        </div>
    );
}

function Line({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex justify-between text-on-surface-variant">
            <span>{label}</span>
            <span className="tnum text-on-surface">{value}</span>
        </div>
    );
}
