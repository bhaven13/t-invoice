"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { BottomSheet, Button } from "@/components/m3";
import { createClient } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import type { Client } from "@/types";
import { ClientFields } from "./client-fields";
import { clientSchema, emptyClient, formToClient, type ClientForm } from "./client-schema";

/** Add a client without leaving the invoice / retainer form. */
export function QuickClientSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (c: Client) => void }) {
    const form = useForm<ClientForm>({ resolver: zodResolver(clientSchema), defaultValues: emptyClient });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open) form.reset(emptyClient);
    }, [open, form]);

    const submit = form.handleSubmit(async (values) => {
        setSaving(true);
        try {
            const c = await createClient(formToClient(values));
            toast.success(`${c.name} added`);
            onCreated(c);
            onClose();
        } catch (e) {
            toast.error(friendlyError(e));
        } finally {
            setSaving(false);
        }
    });

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            title="New client"
            busy={saving}
            footer={
                <>
                    <Button variant="text" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button className="flex-1" icon="person_add" onClick={submit} loading={saving}>Add client</Button>
                </>
            }
        >
            <form onSubmit={(e) => { e.stopPropagation(); void submit(e); }} className="pt-2">
                <ClientFields form={form} compact />
                <p className="mt-4 type-body-s text-on-surface-variant">You can add PAN, address and more later from the client&rsquo;s page.</p>
                <button type="submit" hidden />
            </form>
        </BottomSheet>
    );
}
