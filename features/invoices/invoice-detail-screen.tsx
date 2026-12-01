"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Avatar, Banner, BottomSheet, Button, Card, ConfirmDialog, Dialog, EmptyState, ErrorState, Icon, IconButton, ListGroup, ListItem, Menu, PageLoader,
    Section, StatusChip, TextField, TopAppBar,
} from "@/components/m3";
import { useInvoice, useSettings } from "@/lib/data/queries";
import { cancelInvoice, deleteDraftInvoice, deletePayment, restoreInvoice, setInvoiceStatus } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { invoiceView } from "@/lib/domain/invoice";
import { formatINR } from "@/lib/domain/money";
import { formatDate } from "@/lib/domain/dates";
import { placeOfSupplyLabel, partyState, splitGst } from "@/lib/domain/gst";
import { generateInvoicePDF } from "@/lib/pdf-generator";
import { resolveStyle } from "@/lib/domain/invoice-style";
import { canShareFile, saveFile } from "@/lib/platform";
import type { Invoice } from "@/types";
import { PaymentSheet } from "./payment-sheet";
import { PdfPreview } from "@/components/app/pdf-preview";

export function InvoiceDetailScreen({ id }: { id: string }) {
    const router = useRouter();
    const { data: inv, error, isLoading, mutate } = useInvoice(id);
    const { data: settings } = useSettings();
    const [payOpen, setPayOpen] = useState(false);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [undoPay, setUndoPay] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [reason, setReason] = useState("");

    // Build the PDF ahead of time so Share opens instantly (iOS only allows the
    // share sheet right after a tap — slow async work before it gets rejected).
    const [built, setBuilt] = useState<{ key: string; file: File | null }>({ key: "", file: null });
    const pdfKey = inv ? `${JSON.stringify(settings?.invoice_style ?? null)}:${settings?.logo_url}:${settings?.signature_url}:${settings?.show_stamps}:${inv.id}:${inv.status}:${inv.amount_paid}:${inv.grand_total}:${inv.invoice_number}:${inv.date}:${inv.items?.length}` : "";
    const building = useRef<string>("");
    useEffect(() => {
        if (!inv || !settings && !inv.settings_snapshot) return;
        building.current = pdfKey;
        buildPdf(inv, settings ?? null)
            .then((f) => building.current === pdfKey && setBuilt({ key: pdfKey, file: f }))
            .catch(() => building.current === pdfKey && setBuilt({ key: pdfKey, file: null }));
    }, [pdfKey, settings]); // eslint-disable-line react-hooks/exhaustive-deps
    // A PDF built for older data is never shown or shared.
    const pdf = built.key === pdfKey ? built.file : null;

    if (isLoading && !inv) return <PageLoader />;
    if (!inv) {
        return (
            <div className="animate-page">
                <TopAppBar title="Invoice" back="/invoices" />
                {error && (error as { code?: string }).code !== "PGRST116" ? (
                    <ErrorState error={error} onRetry={() => mutate()} />
                ) : (
                    <EmptyState icon="receipt_long" title="Invoice not found" message="It may have been deleted." action={<Button href="/invoices">Back to invoices</Button>} />
                )}
            </div>
        );
    }

    const v = invoiceView(inv);
    const client = inv.client;
    const gst = splitGst(inv.gst_total, inv.gst_type);
    const pos = placeOfSupplyLabel(partyState(client) || settings?.state_code);

    async function share() {
        const file = pdf ?? (await buildPdf(inv!, settings ?? null));
        const r = await saveFile(file, { title: `Invoice ${inv!.invoice_number}`, preferShare: true });
        if (r === "downloaded" && !canShareFile(file)) toast("PDF downloaded");
    }
    async function download() {
        const file = pdf ?? (await buildPdf(inv!, settings ?? null));
        const r = await saveFile(file, { title: `Invoice ${inv!.invoice_number}` });
        if (r === "downloaded") toast("PDF downloaded");
    }
    async function run(label: string, fn: () => Promise<unknown>, done?: string) {
        setBusy(label);
        try {
            await fn();
            if (done) toast.success(done);
        } catch (e) {
            toast.error(friendlyError(e));
        } finally {
            setBusy(null);
        }
    }

    const issued = inv.status !== "draft" && inv.status !== "cancelled";

    return (
        <div className="animate-page pb-28">
            <TopAppBar
                title={inv.invoice_number}
                back="/invoices"
                actions={
                    <Menu
                        trigger={(p) => <IconButton icon="more_vert" label="More actions" {...p} />}
                        items={[
                            { label: "Edit", icon: "edit", onClick: () => router.push(`/invoices/edit/${inv.id}`), hidden: inv.status === "cancelled" },
                            { label: "Download PDF", icon: "download", onClick: download },
                            { label: "Mark as draft", icon: "draft", onClick: () => run("draft", () => setInvoiceStatus(inv.id, "draft"), "Moved back to drafts"), hidden: !issued || v.paid > 0 },
                            { label: "Restore invoice", icon: "undo", onClick: () => run("restore", () => restoreInvoice(inv.id), "Invoice restored"), hidden: inv.status !== "cancelled" },
                            { label: "Cancel invoice", icon: "block", destructive: true, onClick: () => { setReason(""); setCancelOpen(true); }, hidden: !issued },
                            { label: "Delete draft", icon: "delete", destructive: true, onClick: () => setDeleteOpen(true), hidden: inv.status !== "draft" },
                        ]}
                    />
                }
            />

            <div className="space-y-4 pt-2">
                {inv.status === "cancelled" && (
                    <Banner tone="neutral" icon="block" title="This invoice is cancelled">
                        It keeps its number but doesn&rsquo;t count towards revenue, receivables or GST.
                        {inv.cancel_reason ? ` Reason: ${inv.cancel_reason}` : ""}
                    </Banner>
                )}
                {inv.status === "draft" && (
                    <Banner tone="info" icon="draft" title="Draft — not issued yet" action={<Button onClick={() => run("issue", () => setInvoiceStatus(inv.id, "sent"), "Invoice issued")} loading={busy === "issue"} icon="send">Issue invoice</Button>}>
                        Drafts don&rsquo;t count as revenue or money owed.
                    </Banner>
                )}

                {/* Amount hero */}
                <section className="animate-in rounded-xl-plus bg-surface-container-lowest p-6">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="type-label-l text-on-surface-variant">{v.state === "partial" || (v.isReceivable && v.paid > 0) ? "Balance due" : "Total"}</p>
                            <p className="mt-1 type-display tnum font-[600] [font-variation-settings:'ROND'_100]">
                                {formatINR(v.isReceivable ? v.balance : inv.grand_total, { paise: true })}
                            </p>
                        </div>
                        <StatusChip state={v.state} label={v.label} className="mt-1" />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-4 border-t border-outline-variant/60 pt-4">
                        <Meta label="Invoice date" value={formatDate(inv.date)} />
                        <Meta
                            label="Due"
                            value={inv.due_date ? formatDate(inv.due_date) : "Not set"}
                            hint={v.isReceivable && inv.due_date ? v.hint : undefined}
                            danger={v.state === "overdue"}
                        />
                        {v.paid > 0 && <Meta label="Received" value={formatINR(v.paid, { paise: true })} hint={inv.paid_at && v.state === "paid" ? `Paid ${formatDate(inv.paid_at)}` : undefined} />}
                        {inv.payment_terms && <Meta label="Terms" value={inv.payment_terms} />}
                    </div>
                </section>

                {/* Client */}
                <Card href={client ? `/clients/${client.id}` : undefined} className="flex items-center gap-4 p-4">
                    <Avatar name={client?.name ?? "?"} size={44} />
                    <div className="min-w-0 flex-1">
                        <p className="type-label-m text-on-surface-variant">Billed to</p>
                        <p className="truncate type-title-m">{client?.name ?? "Unknown client"}</p>
                        <p className="truncate type-body-s text-on-surface-variant">
                            {[client?.gst_number && `GSTIN ${client.gst_number}`, inv.gst_total > 0 && pos && `POS ${pos}`].filter(Boolean).join(" · ") || client?.contact_person || " "}
                        </p>
                    </div>
                    <Icon name="chevron_right" className="text-on-surface-variant" />
                </Card>

                {/* Items + totals */}
                <Section title="Items">
                    <Card className="p-4">
                        <div className="divide-y divide-outline-variant/60">
                            {(inv.items ?? []).map((it) => (
                                <div key={it.id} className="flex items-start justify-between gap-4 py-3 first:pt-0">
                                    <div className="min-w-0">
                                        <p className="type-body-l">{it.service_name}</p>
                                        {(it.quantity !== 1 || (inv.items?.length ?? 0) > 1) && (
                                            <p className="type-body-s text-on-surface-variant tnum">
                                                {Number(it.quantity)} × {formatINR(it.rate, { paise: true })}
                                            </p>
                                        )}
                                    </div>
                                    <p className="shrink-0 type-body-l tnum">{formatINR(it.amount, { paise: true })}</p>
                                </div>
                            ))}
                        </div>
                        <div className="mt-2 space-y-1.5 border-t border-outline-variant pt-3 type-body-m">
                            <Row label={inv.gst_total > 0 ? "Taxable value" : "Subtotal"} value={formatINR(inv.subtotal, { paise: true })} />
                            {inv.gst_total > 0 && inv.gst_type === "igst" && <Row label={`IGST @ ${inv.gst_rate ?? 18}%`} value={formatINR(gst.igst, { paise: true })} />}
                            {inv.gst_total > 0 && inv.gst_type !== "igst" && (
                                <>
                                    <Row label={`CGST @ ${(inv.gst_rate ?? 18) / 2}%`} value={formatINR(gst.cgst, { paise: true })} />
                                    <Row label={`SGST @ ${(inv.gst_rate ?? 18) / 2}%`} value={formatINR(gst.sgst, { paise: true })} />
                                </>
                            )}
                            <div className="flex items-center justify-between pt-2 type-title-m">
                                <span>Total</span>
                                <span className="tnum">{formatINR(inv.grand_total, { paise: true })}</span>
                            </div>
                        </div>
                    </Card>
                </Section>

                {/* Payments */}
                {issued || (inv.payments?.length ?? 0) > 0 ? (
                    <Section
                        title="Payments"
                        action={v.isReceivable ? <Button variant="text" icon="add" onClick={() => setPayOpen(true)}>Record</Button> : undefined}
                    >
                        {(inv.payments?.length ?? 0) === 0 ? (
                            <Card className="px-4 py-5 text-center type-body-m text-on-surface-variant">No payments recorded yet.</Card>
                        ) : (
                            <ListGroup>
                                {inv.payments!.map((p) => (
                                    <ListItem
                                        key={p.id}
                                        leading={<span className="flex size-10 items-center justify-center rounded-full bg-success-container text-on-success-container"><Icon name="payments" size={20} /></span>}
                                        headline={formatINR(p.amount, { paise: true })}
                                        supporting={[formatDate(p.date), p.method, p.reference].filter(Boolean).join(" · ") || p.note}
                                        trailing={<IconButton icon="undo" label="Remove this payment" size="sm" onClick={() => setUndoPay(p.id)} />}
                                    />
                                ))}
                            </ListGroup>
                        )}
                    </Section>
                ) : null}
            </div>

            {/* M3 Expressive floating toolbar */}
            <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] expanded:pl-[calc(var(--nav-rail-w)+16px)]">
                <div className="flex items-center gap-1 rounded-full bg-surface-container-high p-2 shadow-3" style={{ animation: "fade-up 420ms var(--ease-spring) both" }}>
                    <IconButton icon="visibility" label="Preview PDF" onClick={() => setPreviewOpen(true)} />
                    <IconButton icon="download" label="Download PDF" onClick={download} />
                    <IconButton icon="share" label="Share PDF" onClick={share} />
                    {inv.status === "draft" ? (
                        <Button className="ml-1" size="sm" icon="send" onClick={() => run("issue", () => setInvoiceStatus(inv.id, "sent"), "Invoice issued")} loading={busy === "issue"}>
                            Issue
                        </Button>
                    ) : v.isReceivable ? (
                        <Button className="ml-1" size="sm" icon="payments" onClick={() => setPayOpen(true)}>
                            Record payment
                        </Button>
                    ) : (
                        <Button className="ml-1" size="sm" variant="tonal" icon="edit" href={inv.status === "cancelled" ? undefined : `/invoices/edit/${inv.id}`} disabled={inv.status === "cancelled"}>
                            Edit
                        </Button>
                    )}
                </div>
            </div>

            <BottomSheet
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                title={inv.invoice_number}
                footer={
                    <>
                        <Button variant="tonal" icon="download" className="flex-1" onClick={download}>Download</Button>
                        <Button icon="share" className="flex-1" onClick={share}>Share</Button>
                    </>
                }
            >
                <div className="-mx-3 overflow-hidden rounded-lg">
                    <PdfPreview file={pdf} maxPages={10} />
                </div>
            </BottomSheet>

            <PaymentSheet open={payOpen} onClose={() => setPayOpen(false)} invoiceId={inv.id} balance={v.balance} />

            <ConfirmDialog
                open={!!undoPay}
                onClose={() => setUndoPay(null)}
                title="Remove payment?"
                message="The invoice will show the amount as due again."
                confirmLabel="Remove"
                destructive
                loading={busy === "undo"}
                onConfirm={() => run("undo", async () => { await deletePayment(undoPay!); setUndoPay(null); }, "Payment removed")}
            />
            <Dialog
                open={cancelOpen}
                onClose={() => setCancelOpen(false)}
                title="Cancel this invoice?"
                icon="block"
                busy={busy === "cancel"}
                actions={
                    <>
                        <Button variant="text" onClick={() => setCancelOpen(false)} disabled={busy === "cancel"}>Keep</Button>
                        <Button variant="danger" loading={busy === "cancel"} onClick={() => run("cancel", async () => { await cancelInvoice(inv.id, reason.trim() || null); setCancelOpen(false); }, "Invoice cancelled")}>
                            Cancel invoice
                        </Button>
                    </>
                }
            >
                <p>{inv.invoice_number} keeps its number (no gap in your series) but stops counting as revenue, money owed and GST. You can restore it later.</p>
                <TextField containerClassName="mt-4" label="Reason" optional value={reason} onChange={(e) => setReason(e.target.value)} />
            </Dialog>
            <ConfirmDialog
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title="Delete this draft?"
                message="The draft and its items are removed permanently."
                confirmLabel="Delete"
                destructive
                loading={busy === "delete"}
                onConfirm={() => run("delete", async () => { await deleteDraftInvoice(inv.id); router.replace("/invoices"); }, "Draft deleted")}
            />
        </div>
    );
}

async function buildPdf(inv: Invoice, settings: import("@/types").Settings | null): Promise<File> {
    // Business details come from the invoice's snapshot; the *look* always follows current settings.
    const base = (inv.settings_snapshot ?? settings)!;
    const branding = settings
        ? { logo_url: settings.logo_url, signature_url: settings.signature_url, show_stamps: settings.show_stamps }
        : {};
    const doc = await generateInvoicePDF(inv, { ...base, ...branding }, resolveStyle(settings?.invoice_style));
    return new File([doc.output("blob")], `${inv.invoice_number.replace(/[\\/:*?"<>|]/g, "-")}.pdf`, { type: "application/pdf" });
}

function Meta({ label, value, hint, danger }: { label: string; value: string; hint?: string; danger?: boolean }) {
    return (
        <div className="min-w-0">
            <p className="type-label-m text-on-surface-variant">{label}</p>
            <p className="truncate type-body-l">{value}</p>
            {hint && <p className={danger ? "type-body-s text-error" : "type-body-s text-on-surface-variant"}>{hint}</p>}
        </div>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between text-on-surface-variant">
            <span>{label}</span>
            <span className="tnum text-on-surface">{value}</span>
        </div>
    );
}

