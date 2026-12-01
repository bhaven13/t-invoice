"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
    Button, Card, ConfirmDialog, EmptyState, ErrorState, Fab, IconButton, IconTile, ListGroup, ListSkeleton, TopAppBar,
} from "@/components/m3";
import type { IconName } from "@/components/m3";
import { useExpenses } from "@/lib/data/queries";
import { deleteExpense } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { formatINR, sum } from "@/lib/domain/money";
import { formatDate, formatMonth, monthKey, parseMonthKey, today } from "@/lib/domain/dates";
import type { Expense, ExpenseCategory } from "@/types";

export const CATEGORY_ICON: Record<ExpenseCategory, IconName> = {
    Software: "apps",
    Hosting: "cloud",
    Freelancers: "work",
    Salary: "badge",
    Office: "domain",
    Marketing: "campaign",
    Hardware: "computer",
    Other: "category",
};

export function ExpenseListScreen() {
    const router = useRouter();
    const params = useSearchParams();
    const month = parseMonthKey(params.get("m")) ?? new Date(today().getFullYear(), today().getMonth(), 1);
    const { data, error, isLoading, mutate } = useExpenses(month);
    const [del, setDel] = useState<Expense | null>(null);
    const [deleting, setDeleting] = useState(false);

    const go = (delta: number) => router.replace(`/expenses?m=${monthKey(new Date(month.getFullYear(), month.getMonth() + delta, 1))}`, { scroll: false });
    const isCurrent = monthKey(month) === monthKey(today());

    const total = sum((data ?? []).map((e) => Number(e.amount)));
    const byCat = useMemo(() => {
        const m = new Map<string, number>();
        for (const e of data ?? []) m.set(e.category, (m.get(e.category) ?? 0) + Number(e.amount));
        return [...m.entries()].sort((a, b) => b[1] - a[1]);
    }, [data]);

    async function confirmDelete() {
        if (!del) return;
        setDeleting(true);
        try {
            await deleteExpense(del.id);
            toast.success("Expense deleted");
            setDel(null);
        } catch (e) {
            toast.error(friendlyError(e));
        } finally {
            setDeleting(false);
        }
    }

    return (
        <div className="animate-page">
            <TopAppBar
                title="Expenses"
                variant="large"
                below={
                    <div className="flex items-center justify-between rounded-full bg-surface-container-high p-1">
                        <IconButton icon="chevron_left" label="Previous month" onClick={() => go(-1)} />
                        <p className="type-title-m">{formatMonth(month)}</p>
                        <IconButton icon="chevron_right" label="Next month" onClick={() => go(1)} disabled={isCurrent} />
                    </div>
                }
            />

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : (
                <div className="space-y-5 pt-2">
                    <section className="rounded-xl-plus bg-secondary-container p-5 text-on-secondary-container">
                        <p className="type-label-l opacity-80">Spent in {formatMonth(month)}</p>
                        <p className="mt-1 type-headline-l tnum font-[600] [font-variation-settings:'ROND'_100]">{formatINR(total)}</p>
                        {byCat.length > 0 && (
                            <div className="mt-4 space-y-2">
                                <div className="flex h-2 overflow-hidden rounded-full bg-on-secondary-container/10">
                                    {byCat.map(([c, v], i) => (
                                        <span key={c} style={{ width: `${(v / total) * 100}%`, opacity: 1 - i * 0.14 }} className="h-full bg-tertiary first:rounded-l-full last:rounded-r-full" />
                                    ))}
                                </div>
                                <div className="flex flex-wrap gap-x-4 gap-y-1 type-body-s">
                                    {byCat.slice(0, 4).map(([c, v]) => (
                                        <span key={c}>
                                            {c} <span className="tnum opacity-80">{formatINR(v)}</span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>

                    {isLoading && !data ? (
                        <ListSkeleton rows={4} />
                    ) : (data ?? []).length === 0 ? (
                        <Card>
                            <EmptyState
                                icon="account_balance_wallet"
                                title="No expenses"
                                message={`Nothing recorded for ${formatMonth(month)}.`}
                                action={<Button icon="add" href={`/expenses/new?m=${monthKey(month)}`}>Add expense</Button>}
                            />
                        </Card>
                    ) : (
                        <ListGroup>
                            {data!.map((e) => (
                                <div key={e.id} className="flex items-center bg-surface-container-lowest">
                                    <Link href={`/expenses/edit/${e.id}`} className="state-layer flex min-w-0 flex-1 items-center gap-4 py-3 pl-4 pr-2">
                                        <IconTile icon={CATEGORY_ICON[e.category] ?? "category"} tone="tertiary" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate type-body-l">{e.description || e.category}</span>
                                            <span className="block truncate type-body-m text-on-surface-variant">
                                                {formatDate(e.date, { year: false })} · {e.category}
                                                {e.payment_method ? ` · ${e.payment_method}` : ""}
                                            </span>
                                        </span>
                                        <span className="shrink-0 type-label-l tnum">{formatINR(e.amount)}</span>
                                    </Link>
                                    <IconButton icon="delete" label={`Delete ${e.description || e.category}`} className="mr-2" onClick={() => setDel(e)} />
                                </div>
                            ))}
                        </ListGroup>
                    )}
                </div>
            )}

            <Fab icon="add" label="Add expense" extended href={`/expenses/new?m=${monthKey(month)}`} />

            <ConfirmDialog
                open={!!del}
                onClose={() => setDel(null)}
                onConfirm={confirmDelete}
                loading={deleting}
                icon="delete"
                title="Delete expense?"
                message={del ? `${del.description || del.category} · ${formatINR(del.amount)} on ${formatDate(del.date)}` : ""}
                confirmLabel="Delete"
                destructive
            />
        </div>
    );
}
