"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button, Card, ConfirmDialog, EmptyState, PageLoader, TopAppBar } from "@/components/m3";
import { useClient } from "@/lib/data/queries";
import { createClient, updateClient } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import { ClientFields } from "./client-fields";
import { clientSchema, clientToForm, emptyClient, formToClient, type ClientForm } from "./client-schema";

export function ClientEditor({ id }: { id?: string }) {
    const { data, isLoading } = useClient(id);
    if (id && isLoading && !data) return <PageLoader />;
    if (id && !data) {
        return (
            <div className="animate-page">
                <TopAppBar title="Edit client" back="/clients" backIcon="close" />
                <EmptyState icon="group" title="Client not found" action={<Button href="/clients">Back to clients</Button>} />
            </div>
        );
    }
    return <ClientFormScreen id={id} initial={data?.client ? clientToForm(data.client) : emptyClient} />;
}

function ClientFormScreen({ id, initial }: { id?: string; initial: ClientForm }) {
    const router = useRouter();
    const form = useForm<ClientForm>({ resolver: zodResolver(clientSchema), defaultValues: initial });
    const [saving, setSaving] = useState(false);
    const guard = useUnsavedGuard(form.formState.isDirty && !saving);

    const back = id ? `/clients/${id}` : "/clients";

    const submit = form.handleSubmit(
        async (values) => {
            setSaving(true);
            try {
                if (id) {
                    await updateClient(id, formToClient(values));
                    toast.success("Client saved");
                    router.replace(`/clients/${id}`);
                } else {
                    const c = await createClient(formToClient(values));
                    toast.success(`${c.name} added`);
                    router.replace(`/clients/${c.id}`);
                }
            } catch (e) {
                toast.error(friendlyError(e));
                setSaving(false);
            }
        },
        () => toast.error("Check the highlighted fields")
    );

    return (
        <div className="animate-page">
            <TopAppBar
                title={id ? "Edit client" : "New client"}
                back={() => guard.leave(back)}
                backIcon="close"
                backLabel="Close"
                actions={<Button onClick={submit} loading={saving}>Save</Button>}
            />
            <form onSubmit={submit} className="space-y-6 pt-2" noValidate>
                <Card className="p-4 pt-6">
                    <ClientFields form={form} />
                </Card>
                <Button type="submit" size="md" fullWidth icon="check" loading={saving}>
                    {id ? "Save changes" : "Add client"}
                </Button>
            </form>
            <ConfirmDialog
                open={guard.confirmOpen}
                onClose={guard.cancel}
                onConfirm={guard.discard}
                title="Discard changes?"
                message="Your changes to this client haven't been saved."
                confirmLabel="Discard"
                destructive
            />
        </div>
    );
}
