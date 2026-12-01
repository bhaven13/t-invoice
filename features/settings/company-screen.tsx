"use client";

import { Card, Section, SelectField, Switch, TextArea, TextField } from "@/components/m3";
import { STATES, cleanId, isValidGSTIN, isValidPAN } from "@/lib/domain/gst";
import { PAYMENT_TERMS } from "@/lib/domain/terms";
import { ImageUpload, SettingsPage, useSettingsForm } from "./settings-form";

const KEYS = [
    "company_name", "address", "contact_email", "contact_phone", "website",
    "gst_enabled", "gst_number", "pan_number", "state_code", "gst_rate", "hsn_code",
    "default_payment_terms", "terms_conditions", "show_stamps", "logo_url", "signature_url",
] as const;

export function CompanyScreen() {
    const f = useSettingsForm(KEYS);
    const v = f.values;
    const gstin = cleanId(v.gst_number);
    const gstinError = gstin && !isValidGSTIN(gstin) ? "GSTIN should look like 08ABCDE1234F1Z5" : undefined;
    const panError = v.pan_number && !isValidPAN(v.pan_number) ? "PAN should look like ABCDE1234F" : undefined;

    return (
        <SettingsPage
            title="Company profile"
            form={f}
            onSave={() =>
                gstinError || panError
                    ? Promise.resolve(false)
                    : f.save((x) => ({
                          ...x,
                          gst_number: cleanId(x.gst_number) || null,
                          pan_number: cleanId(x.pan_number) || null,
                          gst_rate: Number(x.gst_rate) || 18,
                      }))
            }
        >
            <Section title="Business">
                <Card className="space-y-5 p-4 pt-6">
                    <TextField label="Company name" value={v.company_name ?? ""} onChange={(e) => f.set("company_name", e.target.value)} />
                    <TextArea label="Address" rows={3} value={v.address ?? ""} onChange={(e) => f.set("address", e.target.value)} />
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <TextField label="Email" type="email" inputMode="email" autoCapitalize="off" value={v.contact_email ?? ""} onChange={(e) => f.set("contact_email", e.target.value)} />
                        <TextField label="Phone" type="tel" inputMode="tel" value={v.contact_phone ?? ""} onChange={(e) => f.set("contact_phone", e.target.value)} />
                    </div>
                    <TextField label="Website" inputMode="url" autoCapitalize="off" value={v.website ?? ""} onChange={(e) => f.set("website", e.target.value)} />
                </Card>
            </Section>

            <Section title="Branding on invoices">
                <Card className="space-y-5 p-4">
                    <ImageUpload kind="logo" label="Logo" hint="Shown at the top of every invoice" value={v.logo_url} onChange={(u) => f.set("logo_url", u)} />
                    <ImageUpload kind="seal" label="Seal / signature" hint="Shown above “Authorised Signatory”" value={v.signature_url} onChange={(u) => f.set("signature_url", u)} />
                    <div className="flex items-center justify-between gap-3 border-t border-outline-variant/60 pt-4">
                        <div>
                            <p className="type-body-l">Show seal &amp; “PAID” stamp</p>
                            <p className="type-body-s text-on-surface-variant">On the PDF</p>
                        </div>
                        <Switch checked={v.show_stamps ?? true} onChange={(x) => f.set("show_stamps", x)} label="Show seal and paid stamp" />
                    </div>
                </Card>
            </Section>

            <Section title="GST">
                <Card className="space-y-5 p-4 pt-5">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="type-body-l">GST registered</p>
                            <p className="type-body-s text-on-surface-variant">New invoices charge GST by default</p>
                        </div>
                        <Switch checked={v.gst_enabled ?? true} onChange={(x) => f.set("gst_enabled", x)} label="GST registered" />
                    </div>
                    <TextField
                        label="GSTIN"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={15}
                        value={v.gst_number ?? ""}
                        error={gstinError}
                        onChange={(e) => {
                            const g = cleanId(e.target.value);
                            f.set("gst_number", e.target.value);
                            if (isValidGSTIN(g)) {
                                if (!v.state_code) f.set("state_code", g.slice(0, 2));
                                if (!v.pan_number) f.set("pan_number", g.slice(2, 12));
                            }
                        }}
                    />
                    <SelectField label="Your state" value={v.state_code ?? ""} onChange={(e) => f.set("state_code", e.target.value)} supporting="Decides CGST + SGST vs IGST">
                        <option value="">Not set</option>
                        {STATES.map((s) => (
                            <option key={s.code} value={s.code}>{s.code} — {s.name}</option>
                        ))}
                    </SelectField>
                    <div className="grid grid-cols-2 gap-3">
                        <SelectField label="GST rate" value={String(v.gst_rate ?? 18)} onChange={(e) => f.set("gst_rate", Number(e.target.value))}>
                            {[5, 12, 18, 28].map((r) => (
                                <option key={r} value={r}>{r}%</option>
                            ))}
                        </SelectField>
                        <TextField label="SAC / HSN" inputMode="numeric" placeholder="998361" value={v.hsn_code ?? ""} onChange={(e) => f.set("hsn_code", e.target.value)} />
                    </div>
                    <TextField label="PAN" autoCapitalize="characters" maxLength={10} value={v.pan_number ?? ""} error={panError} onChange={(e) => f.set("pan_number", e.target.value)} />
                </Card>
            </Section>

            <Section title="Invoice defaults">
                <Card className="space-y-5 p-4 pt-6">
                    <SelectField label="Default payment terms" value={v.default_payment_terms ?? ""} onChange={(e) => f.set("default_payment_terms", e.target.value || null)} supporting="Pre-filled on new invoices and used for retainer invoices">
                        <option value="">None</option>
                        {PAYMENT_TERMS.map((t) => (
                            <option key={t.value} value={t.value}>{t.value}</option>
                        ))}
                    </SelectField>
                    <TextArea label="Terms & conditions" rows={4} value={v.terms_conditions ?? ""} onChange={(e) => f.set("terms_conditions", e.target.value)} supporting="Printed at the bottom of the PDF" />
                </Card>
            </Section>
        </SettingsPage>
    );
}
