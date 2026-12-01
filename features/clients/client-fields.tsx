"use client";

import type { UseFormReturn } from "react-hook-form";
import { SelectField, TextArea, TextField } from "@/components/m3";
import { STATES, cleanId, isValidGSTIN, normaliseStateCode } from "@/lib/domain/gst";
import type { ClientForm } from "./client-schema";

/** Client fields shared by the full editor and the quick-add sheet. */
export function ClientFields({ form, compact }: { form: UseFormReturn<ClientForm>; compact?: boolean }) {
    const { register, formState: { errors }, setValue, getValues } = form;

    const gst = register("gst_number", {
        onChange: (e) => {
            const v = cleanId(e.target.value);
            // GSTIN tells us the state and PAN — fill them in when they're empty.
            if (isValidGSTIN(v)) {
                if (!normaliseStateCode(getValues("state_code"))) setValue("state_code", v.slice(0, 2), { shouldDirty: true });
                if (!getValues("pan_number")) setValue("pan_number", v.slice(2, 12), { shouldDirty: true });
            }
        },
    });

    const nameField = <TextField label="Client / company name" autoComplete="organization" error={errors.name?.message} {...register("name")} data-autofocus />;
    const gstField = (
        <TextField
            label="GSTIN"
            optional
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={15}
            error={errors.gst_number?.message}
            supporting="Fills in the state and PAN for you"
            {...gst}
        />
    );
    const stateField = (
        <SelectField label="State (place of supply)" optional error={errors.state_code?.message} {...register("state_code")}>
            <option value="">Not set</option>
            {STATES.map((s) => (
                <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                </option>
            ))}
        </SelectField>
    );
    const phoneField = <TextField label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" error={errors.phone?.message} {...register("phone")} />;
    const emailField = <TextField label="Email" optional type="email" inputMode="email" autoComplete="email" autoCapitalize="off" error={errors.email?.message} {...register("email")} />;

    if (compact) {
        return (
            <div className="space-y-5">
                {nameField}
                {gstField}
                {stateField}
                {phoneField}
                {emailField}
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <Group title="Business">
                {nameField}
                <TextField label="Contact person" optional autoComplete="name" {...register("contact_person")} />
            </Group>
            <Group title="Tax">
                {gstField}
                {stateField}
                <TextField label="PAN" optional autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={10} error={errors.pan_number?.message} {...register("pan_number")} />
            </Group>
            <Group title="Contact">
                {phoneField}
                {emailField}
                <TextField label="Website" optional inputMode="url" autoCapitalize="off" placeholder="acme.com" {...register("website")} />
                <TextArea label="Billing address" optional rows={3} {...register("address")} />
            </Group>
        </div>
    );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="space-y-5">
            <h3 className="px-1 type-title-s text-primary">{title}</h3>
            {children}
        </section>
    );
}
