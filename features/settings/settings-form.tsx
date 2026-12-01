"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, ConfirmDialog, ErrorState, Icon, PageLoader, Spinner, TopAppBar } from "@/components/m3";
import { useSettings } from "@/lib/data/queries";
import { saveSettings, uploadBranding } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";
import type { Settings } from "@/types";

type Fields = Partial<Omit<Settings, "id">>;

/**
 * Shared shell for settings screens: loads the settings row, edits a local
 * copy of ONLY the listed fields, and saves just those fields.
 */
export function useSettingsForm<K extends keyof Fields>(keys: readonly K[]) {
    const { data, isLoading, error, mutate } = useSettings();
    const [values, setValues] = useState<Pick<Fields, K>>({} as Pick<Fields, K>);
    const [initial, setInitial] = useState<string>("");
    const [saving, setSaving] = useState(false);
    const [loaded, setLoaded] = useState(false);

    // Take a local copy once the settings row has loaded.
    if (!loaded && !isLoading) {
        const v = Object.fromEntries(keys.map((k) => [k, data?.[k as keyof Settings] ?? null])) as Pick<Fields, K>;
        setValues(v);
        setInitial(JSON.stringify(v));
        setLoaded(true);
    }

    const dirty = loaded && JSON.stringify(values) !== initial;
    const set = <F extends K>(k: F, v: Fields[F]) => setValues((p) => ({ ...p, [k]: v }));

    async function save(transform?: (v: Pick<Fields, K>) => Fields) {
        setSaving(true);
        try {
            const patch = transform ? transform(values) : values;
            await saveSettings(patch);
            setInitial(JSON.stringify(values));
            toast.success("Saved");
            return true;
        } catch (e) {
            toast.error(friendlyError(e));
            return false;
        } finally {
            setSaving(false);
        }
    }

    return { values, set, save, saving, dirty, ready: loaded, isLoading, error, retry: () => mutate() };
}

export function SettingsPage({
    title,
    form,
    onSave,
    children,
}: {
    title: string;
    form: { saving: boolean; dirty: boolean; ready: boolean; isLoading: boolean; error: unknown; retry: () => void };
    onSave: () => Promise<boolean | void>;
    children: React.ReactNode;
}) {
    const router = useRouter();
    const guard = useUnsavedGuard(form.dirty && !form.saving);
    if (form.isLoading && !form.ready) return <PageLoader />;
    if (form.error && !form.ready) {
        return (
            <div className="animate-page">
                <TopAppBar title={title} back="/settings" />
                <ErrorState error={form.error} onRetry={form.retry} />
            </div>
        );
    }
    const save = async () => {
        const ok = await onSave();
        if (ok !== false) router.replace("/settings");
    };
    return (
        <div className="animate-page">
            <TopAppBar
                title={title}
                back={() => guard.leave("/settings")}
                actions={<Button onClick={save} loading={form.saving} disabled={!form.dirty}>Save</Button>}
            />
            <form
                className="space-y-5 pt-2"
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                }}
            >
                {children}
                <Button type="submit" size="md" fullWidth icon="check" loading={form.saving} disabled={!form.dirty}>
                    Save changes
                </Button>
            </form>
            <ConfirmDialog open={guard.confirmOpen} onClose={guard.cancel} onConfirm={guard.discard} title="Discard changes?" message="Your changes haven't been saved." confirmLabel="Discard" destructive />
        </div>
    );
}

/** Image picker that uploads to the branding bucket and returns the URL. */
export function ImageUpload({
    label,
    hint,
    kind,
    value,
    fallback,
    onChange,
}: {
    label: string;
    hint: string;
    kind: "logo" | "seal" | "upi-qr";
    value: string | null | undefined;
    fallback?: string;
    onChange: (url: string | null) => void;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const src = value || fallback;

    async function pick(file: File | undefined) {
        if (!file) return;
        setBusy(true);
        try {
            onChange(await uploadBranding(kind, file));
        } catch (e) {
            toast.error(friendlyError(e, "Upload failed. Has the latest database update been run?"));
        } finally {
            setBusy(false);
            if (input.current) input.current.value = "";
        }
    }

    return (
        <div className="flex items-center gap-4">
            <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-outline-variant bg-surface-container-low">
                {busy ? (
                    <Spinner />
                ) : src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" className="max-h-full max-w-full object-contain p-1.5" />
                ) : (
                    <Icon name="image" className="text-on-surface-variant" />
                )}
            </span>
            <div className="min-w-0 flex-1">
                <p className="type-body-l">{label}</p>
                <p className="type-body-s text-on-surface-variant">{value ? hint : fallback ? "Using the built-in image" : hint}</p>
                <div className="mt-2 flex gap-2">
                    <Button variant="tonal" icon="upload" onClick={() => input.current?.click()} disabled={busy}>
                        {value ? "Replace" : "Upload"}
                    </Button>
                    {value && (
                        <Button variant="text" onClick={() => onChange(null)} disabled={busy}>
                            Remove
                        </Button>
                    )}
                </div>
            </div>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
        </div>
    );
}
