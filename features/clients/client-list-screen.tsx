"use client";

import { useMemo, useState } from "react";
import {
    Avatar, Button, Card, ChipRow, EmptyState, ErrorState, Fab, FilterChip, ListGroup, ListItem, ListSkeleton, SearchBar, StatusChip, TopAppBar,
} from "@/components/m3";
import { useClients } from "@/lib/data/queries";
import { formatINR, sum } from "@/lib/domain/money";

type Filter = "active" | "owing" | "retainer" | "archived";

export function ClientListScreen() {
    const { data, error, isLoading, mutate } = useClients();
    const [q, setQ] = useState("");
    const [filter, setFilter] = useState<Filter>("active");

    const rows = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return (data ?? []).filter((c) => {
            if (filter === "archived" ? !c.archived : c.archived) return false;
            if (filter === "owing" && c.outstanding <= 0) return false;
            if (filter === "retainer" && c.activeRetainers === 0) return false;
            if (!needle) return true;
            return [c.name, c.contact_person, c.gst_number, c.email, c.phone].some((v) => v?.toLowerCase().includes(needle));
        });
    }, [data, q, filter]);

    const active = (data ?? []).filter((c) => !c.archived);
    const receivable = sum(active.map((c) => c.outstanding));
    const archivedCount = (data ?? []).length - active.length;

    return (
        <div className="animate-page">
            <TopAppBar
                title="Clients"
                variant="large"
                subtitle={data ? `${active.length} client${active.length === 1 ? "" : "s"} · ${formatINR(receivable)} to collect` : undefined}
                below={
                    <div className="space-y-3">
                        <SearchBar value={q} onChange={setQ} placeholder="Search name, GSTIN, phone" />
                        <ChipRow>
                            <FilterChip label="All" selected={filter === "active"} onClick={() => setFilter("active")} />
                            <FilterChip label="Owes money" selected={filter === "owing"} onClick={() => setFilter("owing")} />
                            <FilterChip label="On retainer" selected={filter === "retainer"} onClick={() => setFilter("retainer")} />
                            {archivedCount > 0 && <FilterChip label="Archived" count={archivedCount} selected={filter === "archived"} onClick={() => setFilter("archived")} />}
                        </ChipRow>
                    </div>
                }
            />

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : isLoading && !data ? (
                <div className="pt-2"><ListSkeleton rows={6} /></div>
            ) : rows.length === 0 ? (
                <Card className="mt-2">
                    {q ? (
                        <EmptyState icon="search" title="No matches" message={`No client matches “${q}”.`} action={<Button variant="tonal" onClick={() => setQ("")}>Clear search</Button>} />
                    ) : filter === "active" ? (
                        <EmptyState icon="group" title="No clients yet" message="Add a client to start invoicing." action={<Button icon="person_add" href="/clients/new">Add client</Button>} />
                    ) : (
                        <EmptyState icon="task_alt" title="Nobody here" message="No clients match this filter." />
                    )}
                </Card>
            ) : (
                <ListGroup className="mt-2">
                    {rows.map((c) => (
                        <ListItem
                            key={c.id}
                            href={`/clients/${c.id}`}
                            leading={<Avatar name={c.name} />}
                            headline={c.name}
                            supporting={
                                c.overdue > 0
                                    ? `${formatINR(c.overdue)} overdue`
                                    : c.outstanding > 0
                                      ? `Owes ${formatINR(c.outstanding)}`
                                      : c.billed > 0
                                        ? `Billed ${formatINR(c.billed)}`
                                        : c.contact_person || "No invoices yet"
                            }
                            trailing={
                                c.archived ? <StatusChip state="paused" label="Archived" /> : c.activeRetainers > 0 ? <StatusChip state="unpaid" label="Retainer" /> : undefined
                            }
                            chevron
                        />
                    ))}
                </ListGroup>
            )}

            <Fab icon="person_add" label="Add client" extended href="/clients/new" />
        </div>
    );
}
