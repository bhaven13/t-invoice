"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button, Card, ChipRow, ConfirmDialog, EmptyState, FilterChip, IconButton, PageLoader, TextField, TopAppBar } from "@/components/m3";
import { useExpense } from "@/lib/data/queries";
import { deleteExpense, saveExpense } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { parseAmount } from "@/lib/domain/money";
import { ymd, today, monthKey, parseYmd, parseMonthKey } from "@/lib/domain/dates";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/types";

const METHODS = ["UPI", "Bank transfer", "Debit card", "Credit card", "Cash"];

const schema = z.object({
    date: z.string().min(1, "Choose a date"),
    amount: z.string().refine((v) => parseAmount(v) > 0, "Enter the amount"),
    category: z.string().min(1, "Pick a category"),
    payment_method: z.string(),
    description: z.string(),
});
type FormValues = z.infer<typeof schema>;

export function ExpenseEditor({ id, month }: { id?: string; month?: string | null }) {
    const { data, isLoading } = useExpense(id);
    if (id && isLoading && !data) return <PageLoader />;
    if (id && !data) {
        return (
            <div className="animate-page">
                <TopAppBar title="Expense" back="/expenses" backIcon="close" />
                <EmptyState icon="account_balance_wallet" title="Expense not found" action={<Button href="/expenses">Back to expenses</Button>} />
            </div>
        );
    }
    const monthStart = parseMonthKey(month);
    const defaultDate = monthStart && monthKey(monthStart) !== monthKey(today()) ? ymd(new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0)) : ymd(today());
    const initial: FormValues = data
        ? { date: data.date.slice(0, 10), amount: String(data.amount), category: data.category, payment_method: data.payment_method ?? "", description: data.description ?? "" }
        : { date: defaultDate, amount: "", category: "", payment_method: "UPI", description: "" };
    return <ExpenseForm id={id} initial={initial} />;
}

function ExpenseForm({ id, initial }: { id?: string; initial: FormValues }) {
    const router = useRouter();
    const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: initial });
    const [saving, setSaving] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const w = useWatch({ control: form.control });
    const guard = useUnsavedGuard(form.formState.isDirty && !saving);

    const listHref = (date?: string) => `/expenses?m=${monthKey(parseYmd(date ?? w.date ?? "") ?? today())}`;

    const submit = form.handleSubmit(
        async (v) => {
            setSaving(true);
            try {
                await saveExpense(id ?? null, {
                    date: v.date,
                    amount: parseAmount(v.amount),
                    category: v.category as ExpenseCategory,
                    payment_method: v.payment_method || null,
                    description: v.description || null,
                });
                toast.success(id ? "Expense saved" : "Expense added");
                router.replace(listHref(v.date)); // land on the month the expense belongs to
            } catch (e) {
                toast.error(friendlyError(e));
                setSaving(false);
            }
        },
        () => toast.error("Check the highlighted fields")
    );

    const { errors } = form.formState;

    return (
        <div className="animate-page">
            <TopAppBar
                title={id ? "Edit expense" : "New expense"}
                back={() => guard.leave(listHref())}
                backIcon="close"
                backLabel="Close"
                actions={
                    <>
                        {id && <IconButton icon="delete" label="Delete expense" onClick={() => setDeleteOpen(true)} />}
                        <Button onClick={submit} loading={saving}>Save</Button>
                    </>
                }
            />
            <form onSubmit={submit} noValidate className="space-y-5 pt-2">
                <Card className="space-y-5 p-4 pt-6">
                    <TextField label="Amount" prefix="₹" inputMode="decimal" error={errors.amount?.message} {...form.register("amount")} data-autofocus />
                    <TextField label="Date" type="date" max={ymd(today())} error={errors.date?.message} {...form.register("date")} />
                    <TextField label="What was it for?" optional placeholder="e.g. AWS hosting" {...form.register("description")} />
                </Card>
                <Card className="space-y-3 p-4">
                    <p className="px-1 type-label-l text-on-surface-variant">Category</p>
                    <ChipRow className="flex-wrap">
                        {EXPENSE_CATEGORIES.map((c) => (
                            <FilterChip key={c} label={c} selected={w.category === c} onClick={() => form.setValue("category", c, { shouldDirty: true, shouldValidate: true })} />
                        ))}
                    </ChipRow>
                    {errors.category && <p className="px-1 type-body-s text-error">{errors.category.message}</p>}
                    <p className="px-1 pt-2 type-label-l text-on-surface-variant">Paid with</p>
                    <ChipRow className="flex-wrap">
                        {METHODS.map((m) => (
                            <FilterChip key={m} label={m} selected={w.payment_method === m} onClick={() => form.setValue("payment_method", m, { shouldDirty: true })} />
                        ))}
                    </ChipRow>
                </Card>
                <Button type="submit" size="md" fullWidth icon="check" loading={saving}>
                    {id ? "Save changes" : "Add expense"}
                </Button>
            </form>

            <ConfirmDialog
                open={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                onConfirm={async () => {
                    try {
                        await deleteExpense(id!);
                        toast.success("Expense deleted");
                        router.replace(listHref());
                    } catch (e) {
                        toast.error(friendlyError(e));
                    }
                }}
                icon="delete"
                title="Delete expense?"
                message="This can't be undone."
                confirmLabel="Delete"
                destructive
            />
            <ConfirmDialog open={guard.confirmOpen} onClose={guard.cancel} onConfirm={guard.discard} title="Discard changes?" message="This expense hasn't been saved." confirmLabel="Discard" destructive />
        </div>
    );
}
