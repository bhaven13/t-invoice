"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Button, Card, ChipRow, EmptyState, ErrorState, Fab, FilterChip, ListGroup, ListSkeleton, SearchBar, Section, TopAppBar,
} from "@/components/m3";
import { InvoiceRow } from "@/components/app/invoice-row";
import { useInvoices, type InvoiceRow as Row } from "@/lib/data/queries";
import { invoiceView, type InvoiceState } from "@/lib/domain/invoice";
import { formatINR, sum } from "@/lib/domain/money";
import { formatMonth, parseYmd, today } from "@/lib/domain/dates";

type Filter = "all" | "unpaid" | "overdue" | "draft" | "paid" | "cancelled";
const FILTERS: { id: Filter; label: string; match: (s: InvoiceState) => boolean }[] = [
    { id: "all", label: "All", match: (s) => s !== "cancelled" },
    { id: "unpaid", label: "Unpaid", match: (s) => s === "unpaid" || s === "partial" || s === "overdue" },
    { id: "overdue", label: "Overdue", match: (s) => s === "overdue" },
    { id: "draft", label: "Drafts", match: (s) => s === "draft" },
    { id: "paid", label: "Paid", match: (s) => s === "paid" },
    { id: "cancelled", label: "Cancelled", match: (s) => s === "cancelled" },
];

export function InvoiceListScreen() {
    const router = useRouter();
    const params = useSearchParams();
    const initial = (params.get("filter") as Filter) || "all";
    const [filter, setFilterState] = useState<Filter>(FILTERS.some((f) => f.id === initial) ? initial : "all");
    const [q, setQ] = useState("");
    const { data, error, isLoading, mutate } = useInvoices();

    const setFilter = (f: Filter) => {
        setFilterState(f);
        router.replace(f === "all" ? "/invoices" : `/invoices?filter=${f}`, { scroll: false });
    };

    const now = today();
    const withState = (data ?? []).map((inv) => ({ inv, view: invoiceView(inv, now) }));

    const counts: Record<Filter, number> = { all: 0, unpaid: 0, overdue: 0, draft: 0, paid: 0, cancelled: 0 };
    for (const { view } of withState) for (const f of FILTERS) if (f.match(view.state)) counts[f.id]++;

    const groups = (() => {
        const needle = q.trim().toLowerCase();
        const match = FILTERS.find((f) => f.id === filter)!.match;
        const out = new Map<string, { label: string; rows: Row[]; total: number }>();
        for (const { inv, view } of withState) {
            if (!match(view.state)) continue;
            if (needle) {
                const hay = `${inv.invoice_number} ${inv.client?.name ?? ""} ${inv.grand_total}`.toLowerCase();
                if (!hay.includes(needle)) continue;
            }
            const d = parseYmd(inv.date) ?? now;
            const key = `${d.getFullYear()}-${d.getMonth()}`;
            if (!out.has(key)) out.set(key, { label: formatMonth(d), rows: [], total: 0 });
            const g = out.get(key)!;
            g.rows.push(inv);
            g.total = filter === "unpaid" || filter === "overdue" ? sum([g.total, view.balance]) : view.isIssued || filter === "draft" ? sum([g.total, inv.grand_total]) : g.total;
        }
        return [...out.values()];
    })();

    const totalShown = sum(groups.map((g) => g.total));

    return (
        <div className="animate-page">
            <TopAppBar
                title="Invoices"
                variant="large"
                actions={<Button variant="text" icon="autorenew" href="/retainers">Retainers</Button>}
                below={
                    <div className="space-y-3">
                        <SearchBar value={q} onChange={setQ} placeholder="Search number, client or amount" />
                        <ChipRow>
                            {FILTERS.map((f) => (
                                <FilterChip key={f.id} label={f.label} count={f.id === "all" ? undefined : counts[f.id]} selected={filter === f.id} onClick={() => setFilter(f.id)} />
                            ))}
                        </ChipRow>
                    </div>
                }
            />

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : isLoading && !data ? (
                <div className="pt-2"><ListSkeleton rows={6} /></div>
            ) : groups.length === 0 ? (
                <Card className="mt-2">
                    {q ? (
                        <EmptyState icon="search" title="No matches" message={`Nothing matches “${q}”.`} action={<Button variant="tonal" onClick={() => setQ("")}>Clear search</Button>} />
                    ) : filter === "all" ? (
                        <EmptyState icon="receipt_long" title="No invoices yet" message="Create your first invoice to bill a client." action={<Button icon="add" href="/invoices/new">New invoice</Button>} />
                    ) : (
                        <EmptyState icon="task_alt" title={`No ${FILTERS.find((f) => f.id === filter)!.label.toLowerCase()} invoices`} message="Nothing here right now." />
                    )}
                </Card>
            ) : (
                <div className="space-y-5 pt-2">
                    {(filter === "unpaid" || filter === "overdue") && (
                        <p className="px-4 type-body-m text-on-surface-variant">
                            {formatINR(totalShown)} {filter === "overdue" ? "overdue" : "to collect"}
                        </p>
                    )}
                    {groups.map((g) => (
                        <Section
                            key={g.label}
                            title={g.label}
                            action={g.total > 0 ? <span className="type-label-l tnum text-on-surface-variant">{formatINR(g.total)}</span> : undefined}
                        >
                            <ListGroup>
                                {g.rows.map((inv) => <InvoiceRow key={inv.id} inv={inv} />)}
                            </ListGroup>
                        </Section>
                    ))}
                </div>
            )}

            <Fab icon="add" label="New invoice" extended href="/invoices/new" />
        </div>
    );
}
