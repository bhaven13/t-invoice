"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
    Button, Card, ConfirmDialog, EmptyState, ErrorState, IconButton, PageLoader, Section, SegmentedButton, SelectField, Switch,
    TextField, TopAppBar,
} from "@/components/m3";
import { useClientOptions, useInvoice, useSeriesStatus, useServices, useSettings } from "@/lib/data/queries";
import { createInvoice, updateInvoice, type InvoiceDraft } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { computeTotals, lineAmount, partyState, resolveGstType, type GstType } from "@/lib/domain/gst";
import { formatINR, parseAmount } from "@/lib/domain/money";
import { formatDate, today, ymd } from "@/lib/domain/dates";
import { PAYMENT_TERMS, dueDateFor } from "@/lib/domain/terms";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import { QuickClientSheet } from "@/features/clients/quick-client-sheet";
import type { Client, Invoice, Service } from "@/types";
import { cn } from "@/lib/utils";

const NEW_CLIENT = "__new__";
const CUSTOM = "__custom__";

const amountString = (msg: string) => z.string().refine((v) => parseAmount(v) > 0, msg);

const schema = z.object({
    client_id: z.string().min(1, "Choose a client"),
    date: z.string().min(1, "Choose a date"),
    terms: z.string(),
    custom_terms: z.string(),
    due_date: z.string(),
    custom_number: z.boolean(),
    invoice_number: z.string(),
    gst_enabled: z.boolean(),
    gst_type: z.enum(["cgst_sgst", "igst"]),
    items: z
        .array(
            z.object({
                service_name: z.string().trim().min(1, "Describe the work"),
                quantity: amountString("Qty?"),
                rate: amountString("Enter a rate"),
            })
        )
        .min(1),
});
type FormValues = z.infer<typeof schema>;

const blankItem = { service_name: "", quantity: "1", rate: "" };

export function InvoiceEditor({ id, presetClientId }: { id?: string; presetClientId?: string | null }) {
    const editing = !!id;
    const { data: invoice, isLoading: invLoading, error: invError } = useInvoice(id);
    const { data: clients, isLoading: cLoading, error: cError, mutate: reloadClients } = useClientOptions();
    const { data: services } = useServices();
    const { data: settings, isLoading: sLoading } = useSettings();

    if ((editing && invLoading) || cLoading || sLoading) return <PageLoader />;
    if (cError || invError) {
        return (
            <div className="animate-page">
                <TopAppBar title={editing ? "Edit invoice" : "New invoice"} back={editing ? `/invoices/${id}` : "/invoices"} backIcon="close" backLabel="Close" />
                <ErrorState error={cError || invError} onRetry={() => reloadClients()} />
            </div>
        );
    }
    if (editing && !invoice) {
        return (
            <div className="animate-page">
                <TopAppBar title="Edit invoice" back="/invoices" backIcon="close" backLabel="Close" />
                <EmptyState icon="receipt_long" title="Invoice not found" action={<Button href="/invoices">Back to invoices</Button>} />
            </div>
        );
    }
    if (editing && invoice?.status === "cancelled") {
        return (
            <div className="animate-page">
                <TopAppBar title="Edit invoice" back={`/invoices/${id}`} backIcon="close" backLabel="Close" />
                <EmptyState icon="block" title="Cancelled invoices can't be edited" message="Restore it first from the invoice's menu." action={<Button href={`/invoices/${id}`}>Open invoice</Button>} />
            </div>
        );
    }

    return (
        <EditorForm
            invoice={invoice ?? null}
            clients={clients ?? []}
            services={services ?? []}
            settings={{
                gstEnabled: settings?.gst_enabled ?? true,
                gstRate: Number(settings?.gst_rate ?? 18),
                stateCode: settings?.state_code ?? "",
                defaultTerms: settings?.default_payment_terms ?? "",
            }}
            presetClientId={presetClientId}
        />
    );
}

function EditorForm({
    invoice,
    clients: initialClients,
    services,
    settings,
    presetClientId,
}: {
    invoice: Invoice | null;
    clients: Client[];
    services: Service[];
    settings: { gstEnabled: boolean; gstRate: number; stateCode: string; defaultTerms: string };
    presetClientId?: string | null;
}) {
    const router = useRouter();
    const editing = !!invoice;
    const [clients, setClients] = useState(initialClients);
    const [quickOpen, setQuickOpen] = useState(false);
    const [saving, setSaving] = useState<"draft" | "issue" | "save" | null>(null);
    const [dueTouched, setDueTouched] = useState(!!invoice?.due_date);
    const gstTypeTouched = useRef(editing);

    const presetTerms = (t: string | null | undefined) => (PAYMENT_TERMS.some((p) => p.value === t) ? t! : t ? CUSTOM : "");
    const initialDate = invoice?.date ?? ymd(today());
    const initialTerms = invoice ? invoice.payment_terms ?? "" : settings.defaultTerms;
    const presetClient = clients.find((c) => c.id === presetClientId && !c.archived);

    const form = useForm<FormValues>({
        resolver: zodResolver(schema),
        defaultValues: {
            client_id: invoice?.client_id ?? presetClient?.id ?? "",
            date: initialDate,
            terms: presetTerms(initialTerms),
            custom_terms: presetTerms(initialTerms) === CUSTOM ? initialTerms ?? "" : "",
            due_date: invoice?.due_date ?? dueDateFor(initialDate, initialTerms) ?? "",
            custom_number: editing,
            invoice_number: invoice?.invoice_number ?? "",
            gst_enabled: invoice ? invoice.gst_total > 0 : settings.gstEnabled,
            gst_type: (invoice?.gst_type as GstType) ?? (presetClient ? resolveGstType(settings.stateCode, presetClient) : "cgst_sgst"),
            items: invoice?.items?.length
                ? invoice.items.map((i) => ({ service_name: i.service_name, quantity: String(Number(i.quantity)), rate: String(Number(i.rate)) }))
                : [blankItem],
        },
    });
    const { register, control, setValue, formState: { errors, isDirty } } = form;
    const items = useFieldArray({ control, name: "items" });
    const w = useWatch({ control });
    const guard = useUnsavedGuard(isDirty && !saving);

    const gstRate = invoice?.gst_rate && invoice.gst_rate > 0 ? Number(invoice.gst_rate) : settings.gstRate;
    const terms = w.terms === CUSTOM ? w.custom_terms ?? "" : w.terms ?? "";
    const totals = computeTotals(
        (w.items ?? []).map((i) => ({ quantity: parseAmount(i?.quantity ?? "") || 0, rate: parseAmount(i?.rate ?? "") || 0 })),
        { gstEnabled: !!w.gst_enabled, rate: gstRate, type: (w.gst_type as GstType) ?? "cgst_sgst" }
    );
    const series = useSeriesStatus(!editing ? (w.date || null) : null);
    const selectedClient = clients.find((c) => c.id === w.client_id);
    const autoType = selectedClient ? resolveGstType(settings.stateCode, selectedClient) : null;

    // Due date follows the terms until the user picks one by hand.
    useEffect(() => {
        if (dueTouched) return;
        setValue("due_date", (w.date && dueDateFor(w.date, terms)) || "", { shouldDirty: false });
    }, [w.date, terms, setValue, dueTouched]);

    function onClientChange(id: string) {
        if (id === NEW_CLIENT) {
            setQuickOpen(true);
            return;
        }
        setValue("client_id", id, { shouldDirty: true, shouldValidate: true });
        const c = clients.find((x) => x.id === id);
        if (c && !gstTypeTouched.current) setValue("gst_type", resolveGstType(settings.stateCode, c), { shouldDirty: true });
    }

    function toDraft(v: FormValues): InvoiceDraft {
        const t = v.terms === CUSTOM ? v.custom_terms.trim() : v.terms;
        return {
            client_id: v.client_id,
            date: v.date,
            due_date: v.due_date || null,
            payment_terms: t || null,
            invoice_number: v.custom_number ? v.invoice_number : "",
            gst_enabled: v.gst_enabled,
            gst_rate: gstRate,
            gst_type: v.gst_type,
            items: v.items.map((i) => ({ service_name: i.service_name, quantity: parseAmount(i.quantity), rate: parseAmount(i.rate) })),
        };
    }

    const submit = (mode: "draft" | "issue" | "save") =>
        form.handleSubmit(
            async (v) => {
                if (v.custom_number && !v.invoice_number.trim()) {
                    form.setError("invoice_number", { message: "Enter an invoice number" });
                    return;
                }
                setSaving(mode);
                try {
                    if (!invoice) {
                        const newId = await createInvoice(toDraft(v), mode === "draft" ? "draft" : "sent");
                        toast.success(mode === "draft" ? "Draft saved" : "Invoice created");
                        router.replace(`/invoices/${newId}`);
                    } else {
                        await updateInvoice(invoice.id, toDraft(v), { issue: mode === "issue" });
                        toast.success(mode === "issue" ? "Invoice issued" : "Changes saved");
                        router.replace(`/invoices/${invoice.id}`);
                    }
                } catch (e) {
                    toast.error(friendlyError(e));
                    setSaving(null);
                }
            },
            () => {
                toast.error("Check the highlighted fields");
                requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
            }
        )();

    const isDraft = !invoice || invoice.status === "draft";
    const close = invoice ? `/invoices/${invoice.id}` : "/invoices";

    return (
        <div className="animate-page">
            <TopAppBar
                title={invoice ? (isDraft ? "Edit draft" : "Edit invoice") : "New invoice"}
                back={() => guard.leave(close)}
                backIcon="close"
                backLabel="Close"
                actions={
                    isDraft ? (
                        <Button onClick={() => submit("issue")} loading={saving === "issue"} disabled={!!saving}>
                            {invoice ? "Issue" : "Create"}
                        </Button>
                    ) : (
                        <Button onClick={() => submit("save")} loading={saving === "save"} disabled={!!saving}>
                            Save
                        </Button>
                    )
                }
            />

            <div className="space-y-6 pt-2">
                {/* Client & dates */}
                <Card className="space-y-5 p-4 pt-5">
                    <SelectField
                        label="Client"
                        value={w.client_id ?? ""}
                        onChange={(e) => onClientChange(e.target.value)}
                        error={errors.client_id?.message}
                        leadingIcon="person"
                    >
                        <option value="">Choose a client…</option>
                        {clients
                            .filter((c) => !c.archived || c.id === w.client_id)
                            .map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        <option value={NEW_CLIENT}>＋ New client…</option>
                    </SelectField>

                    <div className="grid grid-cols-2 gap-3">
                        <TextField label="Invoice date" type="date" error={errors.date?.message} {...register("date")} />
                        <TextField
                            label="Due date"
                            type="date"
                            min={w.date}
                            {...register("due_date", { onChange: () => setDueTouched(true) })}
                        />
                    </div>

                    <SelectField label="Payment terms" {...register("terms", { onChange: () => setDueTouched(false) })}>
                        <option value="">None</option>
                        {PAYMENT_TERMS.map((t) => (
                            <option key={t.value} value={t.value}>
                                {t.value}
                            </option>
                        ))}
                        <option value={CUSTOM}>Custom…</option>
                    </SelectField>
                    {w.terms === CUSTOM && <TextField label="Custom terms" placeholder="e.g. 50% advance, rest on delivery" {...register("custom_terms")} />}

                    {/* Number */}
                    {editing || w.custom_number ? (
                        <TextField
                            label="Invoice number"
                            autoCapitalize="characters"
                            autoCorrect="off"
                            spellCheck={false}
                            error={errors.invoice_number?.message}
                            supporting={!editing ? "Custom number — won't use the automatic series" : undefined}
                            trailing={
                                !editing ? (
                                    <IconButton icon="close" label="Use automatic number" className="mr-1" onClick={() => setValue("custom_number", false)} />
                                ) : undefined
                            }
                            {...register("invoice_number")}
                        />
                    ) : (
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low px-4 py-3">
                            <div className="min-w-0">
                                <p className="type-label-m text-on-surface-variant">Invoice number</p>
                                <p className="truncate type-title-m tnum">{series.data?.next ?? (series.isLoading ? "…" : "Assigned on save")}</p>
                                {series.data?.last && <p className="type-body-s text-on-surface-variant">Last issued: {series.data.last}</p>}
                            </div>
                            <Button
                                variant="text"
                                onClick={() => {
                                    setValue("custom_number", true);
                                    setValue("invoice_number", series.data?.next ?? "", { shouldDirty: true });
                                }}
                            >
                                Change
                            </Button>
                        </div>
                    )}
                </Card>

                {/* Items */}
                <Section title="Items">
                    <div className="space-y-3">
                        {items.fields.map((field, i) => (
                            <ItemCard
                                key={field.id}
                                index={i}
                                form={form}
                                services={services}
                                canRemove={items.fields.length > 1}
                                onRemove={() => items.remove(i)}
                                amount={lineAmount({ quantity: parseAmount(w.items?.[i]?.quantity ?? "") || 0, rate: parseAmount(w.items?.[i]?.rate ?? "") || 0 })}
                            />
                        ))}
                        <Button variant="tonal" icon="add" fullWidth onClick={() => items.append(blankItem)}>
                            Add item
                        </Button>
                    </div>
                </Section>

                {/* Tax & totals */}
                <Section title="Tax & total">
                    <Card className="p-4">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="type-body-l">GST {gstRate}%</p>
                                <p className="type-body-s text-on-surface-variant">{w.gst_enabled ? "Tax invoice" : "No GST on this invoice"}</p>
                            </div>
                            <Switch checked={!!w.gst_enabled} onChange={(v) => setValue("gst_enabled", v, { shouldDirty: true })} label="Charge GST" />
                        </div>
                        {w.gst_enabled && (
                            <div className="mt-4">
                                <SegmentedButton<GstType>
                                    value={(w.gst_type as GstType) ?? "cgst_sgst"}
                                    onChange={(v) => {
                                        gstTypeTouched.current = true;
                                        setValue("gst_type", v, { shouldDirty: true });
                                    }}
                                    options={[
                                        { value: "cgst_sgst", label: "CGST + SGST" },
                                        { value: "igst", label: "IGST" },
                                    ]}
                                />
                                <p className="mt-2 px-1 type-body-s text-on-surface-variant">
                                    {!selectedClient
                                        ? "Picked automatically from the client's state"
                                        : !partyState(selectedClient)
                                        ? "Add this client's GSTIN or state to pick this automatically"
                                        : autoType
                                        ? autoType === w.gst_type
                                            ? autoType === "igst" ? "Out-of-state client → IGST" : "Same-state client → CGST + SGST"
                                            : `Client's state suggests ${autoType === "igst" ? "IGST" : "CGST + SGST"}`
                                        : "Add the client's GSTIN or state to pick this automatically"}
                                </p>
                            </div>
                        )}
                        <div className="mt-4 space-y-1.5 border-t border-outline-variant pt-3 type-body-m">
                            <TotalRow label="Subtotal" value={formatINR(totals.subtotal, { paise: true })} />
                            {w.gst_enabled && w.gst_type === "igst" && <TotalRow label={`IGST ${gstRate}%`} value={formatINR(totals.igst, { paise: true })} />}
                            {w.gst_enabled && w.gst_type !== "igst" && (
                                <>
                                    <TotalRow label={`CGST ${gstRate / 2}%`} value={formatINR(totals.cgst, { paise: true })} />
                                    <TotalRow label={`SGST ${gstRate / 2}%`} value={formatINR(totals.sgst, { paise: true })} />
                                </>
                            )}
                            <div className="flex items-baseline justify-between pt-2">
                                <span className="type-title-m">Total</span>
                                <span className="type-headline-s tnum font-[600]">{formatINR(totals.total, { paise: true })}</span>
                            </div>
                            {w.due_date && <p className="text-right type-body-s text-on-surface-variant">Due {formatDate(w.due_date)}</p>}
                        </div>
                    </Card>
                </Section>

                {/* Bottom actions too, for long forms */}
                <div className="flex gap-3 pb-4">
                    {isDraft ? (
                        <>
                            <Button variant="outlined" size="md" className="flex-1" onClick={() => submit("draft")} loading={saving === "draft"} disabled={!!saving}>
                                Save draft
                            </Button>
                            <Button size="md" className="flex-[1.4]" icon="send" onClick={() => submit("issue")} loading={saving === "issue"} disabled={!!saving}>
                                {invoice ? "Issue invoice" : "Create invoice"}
                            </Button>
                        </>
                    ) : (
                        <Button size="md" fullWidth icon="check" onClick={() => submit("save")} loading={saving === "save"} disabled={!!saving}>
                            Save changes
                        </Button>
                    )}
                </div>
            </div>

            <QuickClientSheet
                open={quickOpen}
                onClose={() => setQuickOpen(false)}
                onCreated={(c) => {
                    setClients((prev) => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)));
                    setValue("client_id", c.id, { shouldDirty: true, shouldValidate: true });
                    if (!gstTypeTouched.current) setValue("gst_type", resolveGstType(settings.stateCode, c), { shouldDirty: true });
                }}
            />
            <ConfirmDialog
                open={guard.confirmOpen}
                onClose={guard.cancel}
                onConfirm={guard.discard}
                title="Discard changes?"
                message="You have unsaved changes on this invoice."
                confirmLabel="Discard"
                destructive
            />
        </div>
    );
}

function TotalRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between text-on-surface-variant">
            <span>{label}</span>
            <span className="tnum text-on-surface">{value}</span>
        </div>
    );
}

/* ------------------------------------------------------------- line item -- */

function ItemCard({
    index,
    form,
    services,
    canRemove,
    onRemove,
    amount,
}: {
    index: number;
    form: ReturnType<typeof useForm<FormValues>>;
    services: Service[];
    canRemove: boolean;
    onRemove: () => void;
    amount: number;
}) {
    const { register, setValue, formState: { errors }, control } = form;
    const name = useWatch({ control, name: `items.${index}.service_name` }) ?? "";
    const [focused, setFocused] = useState(false);
    const e = errors.items?.[index];

    const suggestions = useMemo(() => {
        const q = name.trim().toLowerCase();
        return services.filter((s) => s.name.toLowerCase() !== q && (!q || s.name.toLowerCase().includes(q))).slice(0, 5);
    }, [name, services]);

    const nameReg = register(`items.${index}.service_name`);

    return (
        <Card className="p-4 pt-5">
            <div className="flex items-start gap-2">
                <div className="relative min-w-0 flex-1">
                    <TextField
                        label={canRemove ? `Item ${index + 1}` : "Description"}
                        placeholder="What did you do?"
                        autoComplete="off"
                        error={e?.service_name?.message}
                        {...nameReg}
                        onFocus={() => setFocused(true)}
                        onBlur={(ev) => {
                            void nameReg.onBlur(ev);
                            window.setTimeout(() => setFocused(false), 150);
                        }}
                    />
                    {focused && suggestions.length > 0 && (
                        <div role="listbox" className="absolute inset-x-0 top-[58px] z-20 overflow-hidden rounded-lg bg-surface-container p-1 shadow-2" style={{ animation: "menu-in 200ms var(--ease-spring) both" }}>
                            {suggestions.map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    role="option"
                                    aria-selected={false}
                                    onMouseDown={(ev) => ev.preventDefault()}
                                    onClick={() => {
                                        setValue(`items.${index}.service_name`, s.name, { shouldDirty: true, shouldValidate: true });
                                        setValue(`items.${index}.rate`, String(s.rate), { shouldDirty: true, shouldValidate: true });
                                        setFocused(false);
                                    }}
                                    className="state-layer flex w-full items-center justify-between gap-3 rounded-sm px-3 py-3 text-left"
                                >
                                    <span className="truncate type-body-l">{s.name}</span>
                                    <span className="shrink-0 type-body-m tnum text-on-surface-variant">{formatINR(s.rate)}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {canRemove && <IconButton icon="delete" label={`Remove item ${index + 1}`} className="mt-2" onClick={onRemove} />}
            </div>
            <div className="mt-4 grid grid-cols-[1fr_2fr] gap-3">
                <TextField label="Qty" inputMode="decimal" error={e?.quantity?.message} {...register(`items.${index}.quantity`)} />
                <TextField label="Rate" prefix="₹" inputMode="decimal" error={e?.rate?.message} {...register(`items.${index}.rate`)} />
            </div>
            <p className={cn("mt-3 text-right type-body-m text-on-surface-variant")}>
                Amount <span className="type-title-m tnum text-on-surface">{formatINR(amount, { paise: true })}</span>
            </p>
        </Card>
    );
}
