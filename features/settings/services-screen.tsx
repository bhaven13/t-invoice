"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
    BottomSheet, Button, Card, ConfirmDialog, EmptyState, ErrorState, Fab, IconButton, ListGroup, ListItem, ListSkeleton, Menu, TextField, TopAppBar,
} from "@/components/m3";
import { useServices } from "@/lib/data/queries";
import { addServices, deleteService, saveService } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { formatINR, parseAmount } from "@/lib/domain/money";
import { PREDEFINED_SERVICES } from "@/lib/data/default-services";
import type { Service } from "@/types";

export function ServicesScreen() {
    const { data, error, isLoading, mutate } = useServices();
    const [edit, setEdit] = useState<Service | "new" | null>(null);
    const [name, setName] = useState("");
    const [rate, setRate] = useState("");
    const [saving, setSaving] = useState(false);
    const [del, setDel] = useState<Service | null>(null);
    const [seedOpen, setSeedOpen] = useState(false);

    function open(s: Service | "new") {
        setEdit(s);
        setName(s === "new" ? "" : s.name);
        setRate(s === "new" ? "" : String(s.rate));
    }

    async function save() {
        if (!name.trim() || !(parseAmount(rate) >= 0)) return toast.error("Enter a name and rate");
        setSaving(true);
        try {
            await saveService(edit === "new" ? null : edit!.id, { name, rate: parseAmount(rate) || 0 });
            toast.success("Service saved");
            setEdit(null);
        } catch (e) {
            toast.error(friendlyError(e));
        } finally {
            setSaving(false);
        }
    }

    async function seed() {
        const have = new Set((data ?? []).map((s) => s.name.toLowerCase()));
        const add = PREDEFINED_SERVICES.filter((s) => !have.has(s.name.toLowerCase()));
        try {
            await addServices(add);
            toast.success(add.length ? `Added ${add.length} services` : "All defaults are already there");
        } catch (e) {
            toast.error(friendlyError(e));
        }
        setSeedOpen(false);
    }

    return (
        <div className="animate-page">
            <TopAppBar
                title="Services"
                back="/settings"
                actions={
                    <Menu
                        trigger={(p) => <IconButton icon="more_vert" label="More" {...p} />}
                        items={[{ label: "Add suggested services", icon: "add", onClick: () => setSeedOpen(true) }]}
                    />
                }
            />
            <p className="px-1 pb-3 type-body-m text-on-surface-variant">Pick these when adding invoice items — the rate fills in automatically.</p>

            {error && !data ? (
                <ErrorState error={error} onRetry={() => mutate()} />
            ) : isLoading && !data ? (
                <ListSkeleton rows={5} />
            ) : (data ?? []).length === 0 ? (
                <Card>
                    <EmptyState icon="inventory_2" title="No services yet" action={<Button icon="add" onClick={() => open("new")}>Add service</Button>} />
                </Card>
            ) : (
                <ListGroup>
                    {data!.map((s) => (
                        <ListItem key={s.id} onClick={() => open(s)} headline={s.name} meta={formatINR(s.rate)} chevron />
                    ))}
                </ListGroup>
            )}

            <Fab icon="add" label="Add service" extended onClick={() => open("new")} />

            <BottomSheet
                open={edit !== null}
                onClose={() => setEdit(null)}
                title={edit === "new" ? "New service" : "Edit service"}
                busy={saving}
                footer={
                    <>
                        {edit && edit !== "new" && <Button variant="text" className="text-error" onClick={() => { setDel(edit); setEdit(null); }}>Delete</Button>}
                        <Button className="ml-auto min-w-32" icon="check" onClick={save} loading={saving}>Save</Button>
                    </>
                }
            >
                <form onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void save(); }} className="space-y-5 pt-3">
                    <TextField label="Service name" value={name} onChange={(e) => setName(e.target.value)} data-autofocus />
                    <TextField label="Default rate" prefix="₹" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
                    <button type="submit" hidden />
                </form>
            </BottomSheet>
            <ConfirmDialog
                open={!!del}
                onClose={() => setDel(null)}
                onConfirm={async () => {
                    try {
                        await deleteService(del!.id);
                        toast.success("Service deleted");
                    } catch (e) {
                        toast.error(friendlyError(e));
                    }
                    setDel(null);
                }}
                title="Delete service?"
                message={`“${del?.name}” is removed from the catalogue. Existing invoices aren't affected.`}
                confirmLabel="Delete"
                destructive
            />
            <ConfirmDialog
                open={seedOpen}
                onClose={() => setSeedOpen(false)}
                onConfirm={seed}
                title="Add suggested services?"
                message="Adds common agency services (web, design, SEO, ads…) with typical rates. Ones you already have are skipped."
                confirmLabel="Add"
            />
        </div>
    );
}
