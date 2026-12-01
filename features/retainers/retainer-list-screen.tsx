"use client";

import Link from "next/link";
import { toast } from "sonner";
import { Avatar, Button, Card, EmptyState, ErrorState, Fab, Icon, ListSkeleton, StatusChip, Switch, TopAppBar } from "@/components/m3";
import { useRetainers } from "@/lib/data/queries";
import { setRetainerActive } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { formatINR, sum } from "@/lib/domain/money";
import { formatDate, today } from "@/lib/domain/dates";
import { nextRetainerDate } from "@/lib/domain/retainer";

export function RetainerListScreen() {
    const { data, error, isLoading, mutate } = useRetainers();
    const active = (data ?? []).filter((r) => r.is_active);
    const monthly = sum(active.map((r) => Number(r.amount)));

    async function toggle(id: string, v: boolean) {
        try {
            await setRetainerActive(id, v);
            toast.success(v ? "Retainer resumed" : "Retainer paused");
        } catch (e) {
            toast.error(friendlyError(e));
        }
    }

    return (
        <div className="animate-page">
            <TopAppBar
                title="Retainers"
                variant="large"
                back="/invoices"
                subtitle={data ? `${active.length} active · ${formatINR(monthly)} a month (before GST)` : "Recurring monthly invoices"}
            />

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : isLoading && !data ? (
                <div className="pt-2"><ListSkeleton rows={3} /></div>
            ) : (data ?? []).length === 0 ? (
                <Card className="mt-2">
                    <EmptyState
                        icon="autorenew"
                        title="No retainers"
                        message="Bill monthly clients automatically — an invoice is created on the day you choose each month."
                        action={<Button icon="add" href="/retainers/new">New retainer</Button>}
                    />
                </Card>
            ) : (
                <div className="space-y-3 pt-2">
                    <p className="flex items-start gap-2 px-1 type-body-s text-on-surface-variant">
                        <Icon name="info" size={16} className="mt-px" />
                        Invoices are created automatically every morning on each retainer&rsquo;s billing day.
                    </p>
                    {data!.map((r) => {
                        const next = r.is_active ? nextRetainerDate(r.generation_day ?? 1, today()) : null;
                        return (
                            <Card key={r.id} className="overflow-hidden">
                                <Link href={`/retainers/edit/${r.id}`} className="state-layer flex items-start gap-3 p-4">
                                    <Avatar name={r.client?.name ?? r.name} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate type-title-m">{r.client?.name ?? "Unknown client"}</p>
                                        <p className="truncate type-body-m text-on-surface-variant">{r.name}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="type-title-m tnum">{formatINR(r.amount)}</p>
                                        <p className="type-body-s text-on-surface-variant">per month</p>
                                    </div>
                                </Link>
                                <div className="mx-4 flex items-center justify-between gap-3 border-t border-outline-variant/60 py-3">
                                    <div className="flex min-w-0 items-center gap-2">
                                        <StatusChip state={r.is_active ? "active" : "paused"} label={r.is_active ? "Active" : "Paused"} />
                                        <span className="truncate type-body-s text-on-surface-variant">
                                            {next ? `Next ${formatDate(next)} · day ${r.generation_day ?? 1}` : "No invoices while paused"}
                                        </span>
                                    </div>
                                    <Switch checked={r.is_active} onChange={(v) => toggle(r.id, v)} label={r.is_active ? "Pause retainer" : "Resume retainer"} />
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Fab icon="add" label="New retainer" extended href="/retainers/new" />
        </div>
    );
}
