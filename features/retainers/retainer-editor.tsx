"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
    Banner, Button, Card, ConfirmDialog, EmptyState, IconButton, Menu, PageLoader, SelectField, Switch, TextField, TopAppBar,
} from "@/components/m3";
import { useClientOptions, useRetainer } from "@/lib/data/queries";
import { deleteRetainer, generateRetainerNow, saveRetainer } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { formatINR, parseAmount } from "@/lib/domain/money";
import { formatDate, formatMonthShort, monthKey, today, ymd } from "@/lib/domain/dates";
import { dueRetainerDates } from "@/lib/domain/retainer";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import { QuickClientSheet } from "@/features/clients/quick-client-sheet";
import { supabase } from "@/lib/supabase";
import type { Client } from "@/types";

const NEW_CLIENT = "__new__";
const ordinal = (n: number) => n + (["th", "st", "nd", "rd"][((n % 100) - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

const schema = z
    .object({
        client_id: z.string().min(1, "Choose a client"),
        name: z.string().trim().min(1, "Name the retainer, e.g. Monthly SEO"),
        amount: z.string().refine((v) => parseAmount(v) > 0, "Enter the monthly amount"),
        start_date: z.string().min(1, "Choose a start date"),
        end_date: z.string(),
        generation_day: z.string(),
        is_active: z.boolean(),
    })
    .refine((v) => !v.end_date || v.end_date >= v.start_date, { path: ["end_date"], message: "Ends before it starts" });
type FormValues = z.infer<typeof schema>;

export function RetainerEditor({ id }: { id?: string }) {
    const { data: retainer, isLoading } = useRetainer(id);
    const { data: clients, isLoading: cl } = useClientOptions();
    if ((id && isLoading) || cl) return <PageLoader />;
    if (id && !retainer) {
        return (
            <div className="animate-page">
                <TopAppBar title="Edit retainer" back="/retainers" backIcon="close" />
                <EmptyState icon="autorenew" title="Retainer not found" action={<Button href="/retainers">Back to retainers</Button>} />
            </div>
        );
    }
    return <Form id={id} retainer={retainer ?? null} clients={clients ?? []} />;
}

function Form({ id, retainer, clients: initial }: { id?: string; retainer: import("@/types").Retainer | null; clients: Client[] }) {
    const router = useRouter();
    const [clients, setClients] = useState(initial);
    const [quickOpen, setQuickOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [confirmBackfill, setConfirmBackfill] = useState<FormValues | null>(null);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [existingMonths, setExistingMonths] = useState<Set<string>>(new Set());

    const form = useForm<FormValues>({
        resolver: zodResolver(schema),
        defaultValues: retainer
            ? {
                  client_id: retainer.client_id,
                  name: retainer.name,
                  amount: String(retainer.amount),
                  start_date: retainer.start_date,
                  end_date: retainer.end_date ?? "",
                  generation_day: String(retainer.generation_day ?? 1),
                  is_active: retainer.is_active,
              }
            : { client_id: "", name: "", amount: "", start_date: ymd(today()), end_date: "", generation_day: String(Math.min(today().getDate(), 28)), is_active: true },
    });
    const { register, setValue, control, formState: { errors, isDirty } } = form;
    const w = useWatch({ control });
    const guard = useUnsavedGuard(isDirty && !saving);

    // Months already invoiced for this retainer (edit mode) — they're never re-created.
    useEffect(() => {
        if (!id) return;
        supabase.from("invoices").select("date").eq("retainer_id", id).then(({ data }) => {
            setExistingMonths(new Set((data ?? []).map((r: { date: string }) => r.date.slice(0, 7))));
        });
    }, [id]);

    const pending = useMemo(() => {
        if (!w.start_date || !w.is_active) return [];
        return dueRetainerDates({ start_date: w.start_date, end_date: w.end_date || null, generation_day: Number(w.generation_day) || 1 }, today()).filter(
            (d) => !existingMonths.has(monthKey(d))
        );
    }, [w.start_date, w.end_date, w.generation_day, w.is_active, existingMonths]);

    async function persist(v: FormValues) {
        setSaving(true);
        try {
            const savedId = await saveRetainer(id ?? null, {
                client_id: v.client_id,
                name: v.name,
                amount: parseAmount(v.amount),
                start_date: v.start_date,
                end_date: v.end_date || null,
                generation_day: Number(v.generation_day) || 1,
                is_active: v.is_active,
            });
            let created = 0;
            if (v.is_active) {
                try {
                    created = await generateRetainerNow(savedId);
                } catch {
                    /* the daily job will catch up */
                }
            }
            toast.success(created ? `Saved — ${created} invoice${created === 1 ? "" : "s"} created` : "Retainer saved");
            router.replace("/retainers");
        } catch (e) {
            toast.error(friendlyError(e));
            setSaving(false);
        }
    }

    const submit = form.handleSubmit(
        (v) => (past.length > 0 ? setConfirmBackfill(v) : persist(v)),
        () => toast.error("Check the highlighted fields")
    );

    const thisMonth = monthKey(today());
    const past = pending.filter((d) => monthKey(d) !== thisMonth);
    const dueNow = pending.length - past.length; // 0 or 1 — this month's invoice
    const range =
        past.length === 0 ? "" : past.length === 1 ? formatMonthShort(past[0]) : `${formatMonthShort(past[0])} – ${formatMonthShort(past[past.length - 1])}`;
    const amount = parseAmount(w.amount ?? "");

    return (
        <div className="animate-page">
            <TopAppBar
                title={id ? "Edit retainer" : "New retainer"}
                back={() => guard.leave("/retainers")}
                backIcon="close"
                backLabel="Close"
                actions={
                    <>
                        <Button onClick={submit} loading={saving}>Save</Button>
                        {id && (
                            <Menu
                                trigger={(p) => <IconButton icon="more_vert" label="More actions" {...p} />}
                                items={[{ label: "Delete retainer", icon: "delete", destructive: true, onClick: () => setDeleteOpen(true) }]}
                            />
                        )}
                    </>
                }
            />

            <form onSubmit={submit} noValidate className="space-y-5 pt-2">
                <Card className="space-y-5 p-4 pt-6">
                    <SelectField
                        label="Client"
                        leadingIcon="person"
                        value={w.client_id ?? ""}
                        error={errors.client_id?.message}
                        onChange={(e) => (e.target.value === NEW_CLIENT ? setQuickOpen(true) : setValue("client_id", e.target.value, { shouldDirty: true, shouldValidate: true }))}
                    >
                        <option value="">Choose a client…</option>
                        {clients.filter((c) => !c.archived || c.id === w.client_id).map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                        <option value={NEW_CLIENT}>＋ New client…</option>
                    </SelectField>
                    <TextField label="What's included" placeholder="Monthly SEO & social media" error={errors.name?.message} supporting="Shown as the line item on each invoice" {...register("name")} />
                    <TextField label="Monthly amount" prefix="₹" inputMode="decimal" error={errors.amount?.message} supporting="Before GST" {...register("amount")} />
                </Card>

                <Card className="space-y-5 p-4 pt-6">
                    <div className="grid grid-cols-2 gap-3">
                        <TextField label="Starts" type="date" error={errors.start_date?.message} {...register("start_date")} />
                        <TextField label="Ends" type="date" optional error={errors.end_date?.message} {...register("end_date")} />
                    </div>
                    <SelectField label="Invoice on" {...register("generation_day")}>
                        {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                            <option key={d} value={d}>
                                The {ordinal(d)} of every month
                            </option>
                        ))}
                    </SelectField>
                    {id && (
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="type-body-l">Active</p>
                                <p className="type-body-s text-on-surface-variant">Paused retainers don&rsquo;t create invoices</p>
                            </div>
                            <Switch checked={!!w.is_active} onChange={(v) => setValue("is_active", v, { shouldDirty: true })} label="Active" />
                        </div>
                    )}
                </Card>

                {past.length > 0 ? (
                    <Banner tone="warning" icon="history" title={`${past.length} past invoice${past.length === 1 ? "" : "s"} will be created`}>
                        Starting from {formatDate(w.start_date ?? "")} means {range} {past.length === 1 ? "is" : "are"} already due
                        {amount > 0 ? ` (${formatINR(amount * past.length)} before GST)` : ""}
                        {dueNow ? ", plus this month's invoice" : ""}. Pick a later start date if you&rsquo;ve already billed those months.
                    </Banner>
                ) : dueNow > 0 ? (
                    <Banner tone="info" icon="receipt_long" title="This month's invoice will be created right away">
                        After that, a new invoice is created automatically on the chosen day every month.
                    </Banner>
                ) : null}

                <Button type="submit" size="md" fullWidth icon="check" loading={saving}>
                    {id ? "Save changes" : "Create retainer"}
                </Button>
            </form>

            <QuickClientSheet
                open={quickOpen}
                onClose={() => setQuickOpen(false)}
                onCreated={(c) => {
                    setClients((p) => [...p, c].sort((a, b) => a.name.localeCompare(b.name)));
                    setValue("client_id", c.id, { shouldDirty: true, shouldValidate: true });
                }}
            />
            <ConfirmDialog
                open={!!confirmBackfill}
                onClose={() => setConfirmBackfill(null)}
                onConfirm={() => { const v = confirmBackfill!; setConfirmBackfill(null); void persist(v); }}
                icon="history"
                title={`Create ${past.length} past invoice${past.length === 1 ? "" : "s"}?`}
                message={`Invoices for ${range} will be created now and marked unpaid.`}
                confirmLabel="Create them"
            />
            <ConfirmDialog
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                onConfirm={async () => {
                    try {
                        await deleteRetainer(id!);
                        toast.success("Retainer deleted");
                        router.replace("/retainers");
                    } catch (e) {
                        toast.error(friendlyError(e));
                    }
                }}
                icon="delete"
                title="Delete retainer?"
                message="No more invoices will be created. Invoices it already created are kept."
                confirmLabel="Delete"
                destructive
            />
            <ConfirmDialog open={guard.confirmOpen} onClose={guard.cancel} onConfirm={guard.discard} title="Discard changes?" message="Your changes haven't been saved." confirmLabel="Discard" destructive />
        </div>
    );
}
