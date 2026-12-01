"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Avatar, Banner, Button, Card, ConfirmDialog, EmptyState, ErrorState, Icon, IconButton, ListGroup, ListItem, Menu, PageLoader, Section,
    StatusChip, TopAppBar,
} from "@/components/m3";
import { InvoiceRow } from "@/components/app/invoice-row";
import { useClient } from "@/lib/data/queries";
import { deleteClient, setClientArchived } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { invoiceView } from "@/lib/domain/invoice";
import { formatINR, formatINRCompact, sum } from "@/lib/domain/money";
import { formatMonthShort, fyLabel, fyStartYear, parseYmd } from "@/lib/domain/dates";
import { placeOfSupplyLabel, partyState } from "@/lib/domain/gst";
import type { InvoiceRow as Row } from "@/lib/data/queries";

/** Keep a leading + so international numbers dial correctly. */
const telHref = (phone: string) => `tel:${phone.trim().startsWith("+") ? "+" : ""}${phone.replace(/[^\d]/g, "")}`;
const webHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);

export function ClientDetailScreen({ id }: { id: string }) {
    const router = useRouter();
    const { data, error, isLoading, mutate } = useClient(id);
    const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
    const [busy, setBusy] = useState(false);

    const stats = useMemo(() => {
        const inv = data?.invoices ?? [];
        const views = inv.map((i) => invoiceView(i));
        return {
            billed: sum(inv.filter((_, k) => views[k].isIssued).map((i) => i.grand_total)),
            outstanding: sum(views.filter((v) => v.isReceivable).map((v) => v.balance)),
            overdue: sum(views.filter((v) => v.state === "overdue").map((v) => v.balance)),
        };
    }, [data]);

    const byFy = useMemo(() => {
        const groups = new Map<number, Row[]>();
        for (const inv of data?.invoices ?? []) {
            const y = fyStartYear(parseYmd(inv.date) ?? new Date());
            if (!groups.has(y)) groups.set(y, []);
            groups.get(y)!.push(inv);
        }
        return [...groups.entries()].sort((a, b) => b[0] - a[0]);
    }, [data]);

    if (isLoading && !data) return <PageLoader />;
    if (!data) {
        return (
            <div className="animate-page">
                <TopAppBar title="Client" back="/clients" />
                {error && (error as { code?: string }).code !== "PGRST116" ? (
                    <ErrorState error={error} onRetry={() => mutate()} />
                ) : (
                    <EmptyState icon="group" title="Client not found" message="It may have been deleted." action={<Button href="/clients">Back to clients</Button>} />
                )}
            </div>
        );
    }

    const { client, invoices, retainers } = data;
    const state = placeOfSupplyLabel(partyState(client));

    async function doConfirm() {
        setBusy(true);
        try {
            if (confirm === "delete" && invoices.length === 0) {
                await deleteClient(client.id);
                toast.success(`${client.name} deleted`);
                router.replace("/clients");
            } else {
                await setClientArchived(client.id, !client.archived);
                toast.success(client.archived ? "Client restored" : "Client archived");
                setConfirm(null);
            }
        } catch (e) {
            toast.error(friendlyError(e));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="animate-page">
            <TopAppBar
                title={client.name}
                back="/clients"
                actions={
                    <>
                        <IconButton icon="edit" label="Edit client" href={`/clients/edit/${client.id}`} />
                        <Menu
                            trigger={(p) => <IconButton icon="more_vert" label="More actions" {...p} />}
                            items={[
                                { label: client.archived ? "Restore client" : "Archive client", icon: client.archived ? "unarchive" : "archive", onClick: () => setConfirm("archive") },
                                { label: "Delete client", icon: "delete", destructive: true, onClick: () => setConfirm("delete") },
                            ]}
                        />
                    </>
                }
            />

            <div className="space-y-5 pt-2">
                {/* Profile */}
                <section className="flex flex-col items-center px-4 pb-2 pt-2 text-center">
                    <Avatar name={client.name} size={80} />
                    <h2 className="mt-4 type-headline-s">{client.name}</h2>
                    {client.contact_person && <p className="mt-0.5 type-body-m text-on-surface-variant">{client.contact_person}</p>}
                    {client.archived && <StatusChip state="paused" label="Archived" className="mt-2" />}
                </section>

                {/* Quick actions — M3 button group */}
                <div className="flex justify-center gap-3">
                    <QuickAction icon="add" label="Invoice" href={`/invoices/new?client_id=${client.id}`} primary />
                    {client.phone && <QuickAction icon="call" label="Call" href={telHref(client.phone)} />}
                    {client.email && <QuickAction icon="mail" label="Email" href={`mailto:${client.email}`} />}
                    {client.website && <QuickAction icon="open_in_new" label="Website" href={webHref(client.website)} external />}
                </div>

                {client.archived && (
                    <Banner tone="neutral" icon="archive" title="Archived client" action={<Button variant="text" onClick={() => setConfirm("archive")}>Restore</Button>}>
                        Hidden from client pickers. Invoices are kept.
                    </Banner>
                )}

                {/* Money */}
                <div className="grid grid-cols-3 gap-2">
                    <Stat label="Billed" amount={stats.billed} />
                    <Stat label="Outstanding" amount={stats.outstanding} />
                    <Stat label="Overdue" amount={stats.overdue} danger={stats.overdue > 0} />
                </div>

                {/* Details */}
                {(client.gst_number || client.pan_number || state || client.address || client.email || client.phone) && (
                    <Section title="Details">
                        <ListGroup>
                            {client.gst_number && <ListItem leading={<Icon name="numbers" className="text-on-surface-variant" />} overline="GSTIN" headline={client.gst_number} />}
                            {client.pan_number && <ListItem leading={<Icon name="numbers" className="text-on-surface-variant" />} overline="PAN" headline={client.pan_number} />}
                            {state && <ListItem leading={<Icon name="location_on" className="text-on-surface-variant" />} overline="Place of supply" headline={state} />}
                            {client.phone && <ListItem leading={<Icon name="call" className="text-on-surface-variant" />} overline="Phone" headline={client.phone} href={telHref(client.phone)} />}
                            {client.email && <ListItem leading={<Icon name="mail" className="text-on-surface-variant" />} overline="Email" headline={client.email} href={`mailto:${client.email}`} />}
                            {client.address && (
                                <div className="flex gap-4 bg-surface-container-lowest px-4 py-3">
                                    <Icon name="location_on" className="mt-0.5 text-on-surface-variant" />
                                    <div>
                                        <p className="type-label-m text-on-surface-variant">Address</p>
                                        <p className="whitespace-pre-line type-body-l">{client.address}</p>
                                    </div>
                                </div>
                            )}
                        </ListGroup>
                    </Section>
                )}

                {retainers.length > 0 && (
                    <Section title="Retainers">
                        <ListGroup>
                            {retainers.map((r) => (
                                <ListItem
                                    key={r.id}
                                    href={`/retainers/edit/${r.id}`}
                                    leading={<span className="flex size-10 items-center justify-center rounded-full bg-tertiary-container text-on-tertiary-container"><Icon name="autorenew" size={20} /></span>}
                                    headline={r.name}
                                    supporting={`Since ${formatMonthShort(parseYmd(r.start_date) ?? new Date())} · day ${r.generation_day ?? 1}`}
                                    meta={`${formatINR(r.amount)}/mo`}
                                    trailing={<StatusChip state={r.is_active ? "active" : "paused"} label={r.is_active ? "Active" : "Paused"} />}
                                />
                            ))}
                        </ListGroup>
                    </Section>
                )}

                {invoices.length === 0 ? (
                    <Card>
                        <EmptyState icon="receipt_long" title="No invoices yet" action={<Button icon="add" href={`/invoices/new?client_id=${client.id}`}>Create invoice</Button>} />
                    </Card>
                ) : (
                    byFy.map(([y, rows]) => (
                        <Section key={y} title={`Invoices · ${fyLabel(y)}`} action={<span className="type-label-l tnum text-on-surface-variant">{formatINR(sum(rows.filter((r) => invoiceView(r).isIssued).map((r) => r.grand_total)))}</span>}>
                            <ListGroup>
                                {rows.map((inv) => <InvoiceRow key={inv.id} inv={inv} showClient={false} />)}
                            </ListGroup>
                        </Section>
                    ))
                )}
            </div>

            <ConfirmDialog
                open={confirm === "archive"}
                onClose={() => setConfirm(null)}
                onConfirm={doConfirm}
                loading={busy}
                icon={client.archived ? "unarchive" : "archive"}
                title={client.archived ? "Restore client?" : "Archive client?"}
                message={client.archived ? "They'll appear in client pickers again." : "They'll be hidden from client pickers and the main list. Invoices and history are kept."}
                confirmLabel={client.archived ? "Restore" : "Archive"}
            />
            <ConfirmDialog
                open={confirm === "delete"}
                onClose={() => setConfirm(null)}
                onConfirm={doConfirm}
                loading={busy}
                icon="delete"
                title="Delete client?"
                destructive
                confirmLabel={invoices.length ? (client.archived ? "Keep archived" : "Archive instead") : "Delete"}
                message={
                    invoices.length
                        ? `${client.name} has ${invoices.length} invoice${invoices.length === 1 ? "" : "s"}, so they can't be deleted — archive them instead.`
                        : `${client.name}${retainers.length ? ` and their ${retainers.length} retainer${retainers.length === 1 ? "" : "s"}` : ""} will be removed permanently.`
                }
            />
        </div>
    );
}

function QuickAction({ icon, label, href, primary, external }: { icon: "add" | "call" | "mail" | "open_in_new"; label: string; href: string; primary?: boolean; external?: boolean }) {
    const Wrapper = href.startsWith("/") ? Link : "a";
    return (
        <Wrapper href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className="group flex w-16 flex-col items-center gap-1.5">
            <span className={`state-layer press-morph flex h-14 w-14 items-center justify-center rounded-lg-plus ${primary ? "bg-primary text-on-primary" : "bg-secondary-container text-on-secondary-container"} group-active:rounded-md`}>
                <Icon name={icon} />
            </span>
            <span className="type-label-m text-on-surface-variant">{label}</span>
        </Wrapper>
    );
}

/** Narrow tile: compact amount (₹11.6L) so it never truncates; exact value for screen readers + tooltip. */
function Stat({ label, amount, danger }: { label: string; amount: number; danger?: boolean }) {
    const exact = formatINR(amount);
    return (
        <div className="rounded-lg bg-surface-container-lowest p-3" title={exact}>
            <p className="type-label-m text-on-surface-variant">{label}</p>
            <p className={`mt-1 truncate type-title-m tnum ${danger ? "text-error" : ""}`} aria-label={exact}>
                {amount >= 100000 ? formatINRCompact(amount) : exact}
            </p>
        </div>
    );
}
