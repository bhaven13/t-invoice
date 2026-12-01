"use client";

import { Banner, Button, Card, Section, SelectField, Switch, TextField } from "@/components/m3";
import { useSeriesStatus } from "@/lib/data/queries";
import { formatInvoiceNumber, skippedNumbers } from "@/lib/domain/numbering";
import { today, ymd } from "@/lib/domain/dates";
import { SettingsPage, useSettingsForm } from "./settings-form";

const KEYS = ["invoice_prefix", "invoice_include_fy", "invoice_number_padding", "invoice_next_number"] as const;

export function NumberingScreen() {
    const f = useSettingsForm(KEYS);
    const v = f.values;
    const { data: series } = useSeriesStatus(ymd(today()));

    // Kept as text while typing so the field can be cleared and retyped normally.
    const nextText = v.invoice_next_number == null ? "" : String(v.invoice_next_number);
    const next = Number(nextText) || 1;
    const preview = formatInvoiceNumber(
        { prefix: v.invoice_prefix ?? "INV-", includeFy: v.invoice_include_fy, padding: v.invoice_number_padding },
        Math.max(next, series && series.last_seq != null && !f.dirty ? series.last_seq + 1 : next),
        today()
    );
    const skipping = series ? skippedNumbers({ counter: next, last_seq: series.last_seq }) : 0;
    const settingsChanged = f.dirty;

    return (
        <SettingsPage
            title="Invoice numbering"
            form={f}
            onSave={() => f.save((x) => ({ ...x, invoice_prefix: x.invoice_prefix ?? "", invoice_next_number: Math.max(Number(x.invoice_next_number) || 1, 1) }))}
        >
            <section className="rounded-xl-plus bg-secondary-container p-6 text-on-secondary-container">
                <p className="type-label-l opacity-80">Next invoice will be</p>
                <p className="mt-1 break-all type-headline-m tnum font-[600]">{settingsChanged ? preview : series?.next ?? preview}</p>
                <p className="mt-2 type-body-m opacity-80">
                    {series?.last ? `Last issued: ${series.last}` : "No invoices in this series yet"}
                </p>
            </section>

            {skipping > 0 && (
                <Banner
                    tone="warning"
                    icon="warning"
                    title={`This skips ${skipping} number${skipping === 1 ? "" : "s"}`}
                    action={
                        <Button variant="text" className="text-on-warning-container" onClick={() => f.set("invoice_next_number", (series!.last_seq ?? 0) + 1)}>
                            Continue from {(series!.last_seq ?? 0) + 1}
                        </Button>
                    }
                >
                    The last issued number is {series!.last}. Starting at {next} leaves a gap, which GST auditors flag.
                </Banner>
            )}

            <Section title="Format">
                <Card className="space-y-5 p-4 pt-6">
                    <TextField label="Prefix" placeholder="INV-" autoCapitalize="characters" value={v.invoice_prefix ?? ""} onChange={(e) => f.set("invoice_prefix", e.target.value)} supporting="Text before the number, e.g. INV- or TV/" />
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="type-body-l">Include financial year</p>
                            <p className="type-body-s text-on-surface-variant">Adds 26-27/ and restarts the count each April</p>
                        </div>
                        <Switch checked={!!v.invoice_include_fy} onChange={(x) => f.set("invoice_include_fy", x)} label="Include financial year" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <SelectField label="Digits" value={String(v.invoice_number_padding ?? 3)} onChange={(e) => f.set("invoice_number_padding", Number(e.target.value))}>
                            {[1, 2, 3, 4, 5, 6].map((d) => (
                                <option key={d} value={d}>
                                    {d} → {"7".padStart(d, "0")}
                                </option>
                            ))}
                        </SelectField>
                        <TextField
                            label="Next number"
                            inputMode="numeric"
                            value={nextText}
                            onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, "").slice(0, 7);
                                f.set("invoice_next_number", digits === "" ? null : Number(digits));
                            }}
                        />
                    </div>
                    <p className="type-body-s text-on-surface-variant">
                        Numbers never go backwards: if an invoice with a higher number already exists, the next one continues after it.
                    </p>
                </Card>
            </Section>
        </SettingsPage>
    );
}
