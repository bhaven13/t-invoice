"use client";

import { Card, Section, TextField } from "@/components/m3";
import { ImageUpload, SettingsPage, useSettingsForm } from "./settings-form";

const KEYS = ["bank_name", "account_name", "account_number", "ifsc", "branch_name", "upi_id", "upi_qr_url"] as const;

export function BankScreen() {
    const f = useSettingsForm(KEYS);
    const v = f.values;
    const ifscError = v.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.ifsc.trim().toUpperCase()) ? "IFSC should look like HDFC0001234" : undefined;

    return (
        <SettingsPage
            title="Bank & UPI"
            form={f}
            onSave={() => (ifscError ? Promise.resolve(false) : f.save((x) => ({ ...x, ifsc: x.ifsc?.trim().toUpperCase() || null })))}
        >
            <Section title="Bank account">
                <Card className="space-y-5 p-4 pt-6">
                    <TextField label="Account name" value={v.account_name ?? ""} onChange={(e) => f.set("account_name", e.target.value)} />
                    <TextField label="Account number" inputMode="numeric" autoComplete="off" value={v.account_number ?? ""} onChange={(e) => f.set("account_number", e.target.value)} />
                    <div className="grid grid-cols-2 gap-3">
                        <TextField label="IFSC" autoCapitalize="characters" maxLength={11} value={v.ifsc ?? ""} error={ifscError} onChange={(e) => f.set("ifsc", e.target.value)} />
                        <TextField label="Bank" value={v.bank_name ?? ""} onChange={(e) => f.set("bank_name", e.target.value)} />
                    </div>
                    <TextField label="Branch" optional value={v.branch_name ?? ""} onChange={(e) => f.set("branch_name", e.target.value)} />
                </Card>
            </Section>
            <Section title="UPI">
                <Card className="space-y-5 p-4 pt-6">
                    <TextField label="UPI ID" autoCapitalize="off" placeholder="name@okhdfcbank" value={v.upi_id ?? ""} onChange={(e) => f.set("upi_id", e.target.value)} />
                    <ImageUpload kind="upi-qr" label="UPI QR code" hint="Printed next to bank details" value={v.upi_qr_url} onChange={(u) => f.set("upi_qr_url", u)} />
                </Card>
            </Section>
        </SettingsPage>
    );
}
