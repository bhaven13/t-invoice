"use client";

import { useState } from "react";
import {
    Button, Card, ChipRow, EmptyState, ErrorState, Fab, FilterChip, Icon, ListGroup, ListSkeleton, Section, Skeleton, TopAppBar,
} from "@/components/m3";
import { InvoiceRow } from "@/components/app/invoice-row";
import { useDashboard } from "@/lib/data/queries";
import { formatINR } from "@/lib/domain/money";
import { fyLabel, fyStartYear, formatWeekday, resolvePeriod, today, type PeriodId } from "@/lib/domain/dates";
import { cn } from "@/lib/utils";

function greeting() {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function HomeScreen() {
    const now = today();
    const fy = fyStartYear(now);
    const periods: { id: PeriodId; label: string }[] = [
        { id: `fy-${fy}`, label: fyLabel(fy) },
        { id: "month", label: "This month" },
        { id: "quarter", label: "3 months" },
        { id: "half", label: "6 months" },
        { id: `fy-${fy - 1}`, label: fyLabel(fy - 1) },
        { id: `fy-${fy - 2}`, label: fyLabel(fy - 2) },
    ];
    const [periodId, setPeriodId] = useState<PeriodId>(periods[0].id);
    const period = resolvePeriod(periodId, now);
    const { data, error, isLoading, mutate } = useDashboard(periodId);

    const growth = data?.growth;
    const up = (growth ?? 0) >= 0;

    return (
        <div className="animate-page">
            <TopAppBar
                title={greeting()}
                variant="large"
                subtitle={formatWeekday(now)}
                below={
                    <ChipRow>
                        {periods.map((p) => (
                            <FilterChip key={p.id} label={p.label} selected={p.id === periodId} onClick={() => setPeriodId(p.id)} />
                        ))}
                    </ChipRow>
                }
            />

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : (
                <div className="space-y-6 pt-2">
                    {/* Revenue hero */}
                    <section
                        className="animate-in relative overflow-hidden rounded-xl-plus bg-primary-container p-6 text-on-primary-container"
                        aria-label="Revenue"
                    >
                        <span
                            aria-hidden
                            className="absolute -right-10 -top-12 size-44 bg-primary/10"
                            style={{ borderRadius: "38% 62% 63% 37% / 41% 44% 56% 59%" }}
                        />
                        <p className="relative type-label-l opacity-80">Revenue · {period.label}</p>
                        {isLoading && !data ? (
                            <Skeleton className="mt-3 h-11 w-48 bg-primary/10" />
                        ) : (
                            <p className="relative mt-1 type-display tnum font-[600] [font-variation-settings:'ROND'_100]">{formatINR(data?.revenue ?? 0)}</p>
                        )}
                        <div className="relative mt-3 flex flex-wrap items-center gap-2 type-label-l">
                            {data && growth !== null && growth !== undefined ? (
                                <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1", up ? "bg-success-container text-on-success-container" : "bg-error-container text-on-error-container")}>
                                    <Icon name={up ? "trending_up" : "trending_down"} size={16} />
                                    {Math.abs(growth).toFixed(1)}%
                                </span>
                            ) : data && data.revenue > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2.5 py-1 text-on-success-container">New</span>
                            ) : null}
                            {data && <span className="opacity-80">{period.compareLabel}</span>}
                        </div>
                        {data && (
                            <p className="relative mt-4 type-body-m opacity-80">
                                {data.invoiceCount} invoice{data.invoiceCount === 1 ? "" : "s"} issued · drafts and cancelled excluded
                            </p>
                        )}
                    </section>

                    {/* Outstanding + expenses */}
                    <div className="grid grid-cols-2 gap-3">
                        <Card href="/invoices?filter=unpaid" className="p-4">
                            <p className="flex items-center gap-1.5 type-label-l text-on-surface-variant">
                                <Icon name="schedule" size={18} /> Outstanding
                            </p>
                            {data ? <p className="mt-2 type-title-l tnum font-[600]">{formatINR(data.outstanding)}</p> : <Skeleton className="mt-2 h-7 w-24" />}
                            <p className={cn("mt-1 type-body-s", data?.overdueCount ? "text-error" : "text-on-surface-variant")}>
                                {data ? (data.overdueCount ? `${formatINR(data.overdueAmount)} overdue` : "Nothing overdue") : " "}
                            </p>
                        </Card>
                        <Card href="/expenses" className="p-4">
                            <p className="flex items-center gap-1.5 type-label-l text-on-surface-variant">
                                <Icon name="account_balance_wallet" size={18} /> Expenses
                            </p>
                            {data ? <p className="mt-2 type-title-l tnum font-[600]">{formatINR(data.expenses)}</p> : <Skeleton className="mt-2 h-7 w-24" />}
                            <p className="mt-1 type-body-s text-on-surface-variant">{period.label}</p>
                        </Card>
                    </div>

                    {data && data.attention.length > 0 && (
                        <Section title="Needs attention">
                            <ListGroup>
                                {data.attention.map((inv) => (
                                    <InvoiceRow key={inv.id} inv={inv} />
                                ))}
                            </ListGroup>
                        </Section>
                    )}

                    <Section title="Recent invoices" action={<Button variant="text" href="/invoices" trailingIcon="chevron_right">All</Button>}>
                        {isLoading && !data ? (
                            <ListSkeleton rows={4} />
                        ) : data && data.recent.length === 0 ? (
                            <Card>
                                <EmptyState icon="receipt_long" title="No invoices yet" message="Create your first invoice to see it here." />
                            </Card>
                        ) : (
                            <ListGroup>
                                {data?.recent.map((inv) => <InvoiceRow key={inv.id} inv={inv} />)}
                            </ListGroup>
                        )}
                    </Section>
                </div>
            )}

            <Fab icon="add" label="New invoice" extended href="/invoices/new" />
        </div>
    );
}
