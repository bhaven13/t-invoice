"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button, Card, Icon, IconTile, ListGroup, ListItem, LoadingIndicator, PageLoader, Section, TopAppBar } from "@/components/m3";
import { saveFile, isIOS } from "@/lib/platform";
import { useInvoices, useSettings } from "@/lib/data/queries";
import { saveSettings } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { supabase } from "@/lib/supabase";
import { generateInvoicePDF } from "@/lib/pdf-generator";
import { ACCENTS, TEMPLATES, resolveStyle, type AccentId, type InvoiceStyle, type Palette, type TemplateId } from "@/lib/domain/invoice-style";
import { cn } from "@/lib/utils";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import { PdfPreview } from "@/components/app/pdf-preview";
import { ConfirmDialog } from "@/components/m3";
import type { Invoice } from "@/types";

/** Settings → Invoice design: pick a template and a colour, see the real PDF update live. */
export function DesignScreen() {
    const { data: settings, isLoading } = useSettings();
    const { data: invoices } = useInvoices();
    const saved = resolveStyle(settings?.invoice_style);
    const [style, setStyle] = useState<InvoiceStyle | null>(null);
    const [saving, setSaving] = useState(false);
    const current = style ?? saved;
    const dirty = !!style && (style.template !== saved.template || style.accent !== saved.accent);
    const guard = useUnsavedGuard(dirty && !saving);

    // Live preview: render your latest invoice with the chosen look.
    const [preview, setPreview] = useState<string | null>(null);
    const [previewFile, setPreviewFile] = useState<File | null>(null);
    const [rendering, setRendering] = useState(false);
    const sample = invoices?.find((i) => i.status !== "draft" && i.status !== "cancelled") ?? invoices?.[0];
    const urlRef = useRef<string | null>(null);
    useEffect(() => {
        if (!settings || !sample) return;
        let alive = true;
        const t = window.setTimeout(async () => {
            setRendering(true);
            try {
                const { data } = await supabase.from("invoices").select("*, client:clients(*), items:invoice_items(*)").eq("id", sample.id).single();
                const inv = data as Invoice;
                const doc = await generateInvoicePDF(inv, { ...(inv.settings_snapshot ?? settings), logo_url: settings.logo_url, signature_url: settings.signature_url }, current);
                if (!alive) return;
                if (urlRef.current) URL.revokeObjectURL(urlRef.current);
                const blob = doc.output("blob");
                urlRef.current = URL.createObjectURL(blob);
                setPreview(urlRef.current);
                setPreviewFile(new File([blob], `Preview-${inv.invoice_number.replace(/[\\/:*?"<>|]/g, "-")}.pdf`, { type: "application/pdf" }));
            } catch {
                if (alive) setPreview(null);
            } finally {
                if (alive) setRendering(false);
            }
        }, 250);
        return () => {
            alive = false;
            window.clearTimeout(t);
        };
    }, [settings, sample?.id, current.template, current.accent]); // eslint-disable-line react-hooks/exhaustive-deps

    function openFull() {
        if (!previewFile || !preview) return;
        // iPhone: the share sheet shows a full PDF preview (Quick Look); elsewhere, a new tab.
        if (isIOS()) void saveFile(previewFile, { preferShare: true });
        else window.open(preview, "_blank", "noopener");
    }

    async function save() {
        setSaving(true);
        try {
            await saveSettings({ invoice_style: current });
            setStyle(null);
            toast.success("Invoice design saved — all PDFs use it now");
        } catch (e) {
            const msg = friendlyError(e);
            toast.error(/invoice_style/.test(msg) ? "Run the 2026_12_invoice_style.sql migration in Supabase first." : msg);
        } finally {
            setSaving(false);
        }
    }

    if (isLoading && !settings) return <PageLoader />;

    return (
        <div className="animate-page">
            <TopAppBar
                title="Invoice design"
                back={() => guard.leave("/settings")}
                actions={
                    <Button onClick={save} loading={saving} disabled={!dirty}>
                        Save
                    </Button>
                }
            />

            <div className="space-y-6 pt-2 pb-24">
                <Section title="Template">
                    <div role="radiogroup" aria-label="Template" className="grid grid-cols-3 gap-2.5">
                        {TEMPLATES.map((t) => {
                            const on = current.template === t.id;
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={on}
                                    onClick={() => setStyle((s) => ({ ...(s ?? saved), template: t.id }))}
                                    className={cn(
                                        "state-layer press-scale relative rounded-xl p-1.5 pb-2 text-center transition-colors",
                                        on ? "bg-secondary-container ring-2 ring-primary" : "bg-surface-container-lowest"
                                    )}
                                >
                                    <MiniInvoice template={t.id} palette={ACCENTS[current.accent]} />
                                    {on && (
                                        <span className="absolute right-0.5 top-0.5 flex size-6 items-center justify-center rounded-full bg-primary text-on-primary shadow-1">
                                            <Icon name="check" size={16} />
                                        </span>
                                    )}
                                    <span className={cn("mt-2 block truncate type-label-l", on ? "text-on-secondary-container" : "text-on-surface")}>{t.name}</span>
                                </button>
                            );
                        })}
                    </div>
                    <p className="px-4 type-body-s text-on-surface-variant">{TEMPLATES.find((t) => t.id === current.template)?.description}</p>
                </Section>

                <Section title="Colour">
                    <Card className="p-4">
                        <div role="radiogroup" aria-label="Colour" className="grid grid-cols-3 gap-y-4">
                            {(Object.keys(ACCENTS) as AccentId[]).map((id) => {
                                const a = ACCENTS[id];
                                const on = current.accent === id;
                                return (
                                    <button
                                        key={id}
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        aria-label={a.name}
                                        onClick={() => setStyle((s) => ({ ...(s ?? saved), accent: id }))}
                                        className="flex flex-col items-center gap-1.5"
                                    >
                                        <span
                                            className={cn(
                                                "flex size-12 items-center justify-center transition-[border-radius,box-shadow] duration-300 [transition-timing-function:var(--ease-spring-fast)]",
                                                on ? "rounded-lg ring-2 ring-offset-2 ring-offset-surface-container-lowest" : "rounded-full"
                                            )}
                                            style={{ backgroundColor: a.primary, ["--tw-ring-color" as string]: a.primary }}
                                        >
                                            {on && <Icon name="check" size={22} style={{ color: a.onPrimary }} />}
                                        </span>
                                        <span className={cn("type-label-m", on ? "text-on-surface" : "text-on-surface-variant")}>{a.name}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </Card>
                </Section>

                <Section
                    title="Preview"
                    action={
                        rendering ? (
                            <LoadingIndicator size={24} />
                        ) : previewFile ? (
                            <Button variant="text" icon="open_in_new" onClick={openFull}>Full size</Button>
                        ) : undefined
                    }
                >
                    <Card className="overflow-hidden p-0">
                        {sample ? (
                            <PdfPreview file={previewFile} />
                        ) : (
                            <p className="p-6 text-center type-body-m text-on-surface-variant">Create an invoice to see a preview.</p>
                        )}
                    </Card>
                    {sample && <p className="px-4 type-body-s text-on-surface-variant">Showing {sample.invoice_number}. Saving applies the design to every invoice PDF, old and new.</p>}
                </Section>

                <Section title="Also on your invoices">
                    <ListGroup>
                        <ListItem href="/settings/company" leading={<IconTile icon="image" tone="neutral" />} headline="Logo, seal & stamps" supporting="Company profile" chevron />
                        <ListItem href="/settings/bank" leading={<IconTile icon="account_balance" tone="neutral" />} headline="Bank details & UPI QR" supporting="Bank & UPI" chevron />
                        <ListItem href="/settings/company" leading={<IconTile icon="description" tone="neutral" />} headline="Terms & due dates" supporting="Company profile" chevron />
                    </ListGroup>
                </Section>
            </div>

            {dirty && (
                <div className="fixed inset-x-0 bottom-[calc(var(--nav-bar-h)+env(safe-area-inset-bottom)+12px)] z-30 flex justify-center px-4 expanded:bottom-8 expanded:pl-[calc(var(--nav-rail-w)+16px)]">
                    <div className="flex w-full max-w-[560px] items-center gap-2 rounded-full bg-inverse-surface py-2 pl-5 pr-2 text-inverse-on-surface shadow-3" style={{ animation: "fade-up 320ms var(--ease-spring) both" }}>
                        <span className="flex-1 type-body-m">Unsaved design</span>
                        <Button variant="text" className="text-inverse-on-surface/80" onClick={() => setStyle(null)} disabled={saving}>Reset</Button>
                        <Button onClick={save} loading={saving} className="bg-inverse-primary text-on-primary-container">Save</Button>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={guard.confirmOpen}
                onClose={guard.cancel}
                onConfirm={guard.discard}
                title="Discard design changes?"
                message="Your template and colour choice hasn't been saved."
                confirmLabel="Discard"
                destructive
            />
        </div>
    );
}

/** Tiny schematic of each template, drawn in the chosen colour. */
function MiniInvoice({ template, palette: p }: { template: TemplateId; palette: Palette }) {
    const line = (w: string, c = "#dadce0") => <span className="block h-1 rounded-full" style={{ width: w, backgroundColor: c }} />;
    const hero =
        template === "classic" ? { background: p.primary } : template === "minimal" ? { background: "#fff", border: "1px solid #dadce0", borderLeft: `3px solid ${p.primary}` } : { background: p.container };
    const heroLine = template === "classic" ? "rgba(255,255,255,.85)" : p.onContainer;
    return (
        <span className="block aspect-[3/4] rounded-md bg-white p-2 shadow-soft">
            <span className="mb-1.5 block">{line("40%", "#3c4043")}</span>
            <span className="mb-1.5 block space-y-1 rounded-sm p-1.5" style={hero}>
                {line("45%", template === "minimal" ? p.primary : heroLine)}
                {line("70%", template === "minimal" ? "#9aa0a6" : heroLine)}
            </span>
            <span
                className="mb-1 block h-1.5 rounded-sm"
                style={template === "classic" ? { background: p.primary } : template === "expressive" ? { background: p.wash } : { borderBottom: `1.5px solid ${p.primary}` }}
            />
            <span className="block space-y-1">
                {line("90%")}
                {line("90%")}
                {line("90%")}
            </span>
            <span
                className="ml-auto mt-1.5 block h-2 w-1/2 rounded-full"
                style={template === "minimal" ? { borderTop: `1.5px solid ${p.primary}`, borderRadius: 0 } : { background: p.primary }}
            />
        </span>
    );
}
