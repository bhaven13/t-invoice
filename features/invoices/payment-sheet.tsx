"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BottomSheet, Button, ChipRow, FilterChip, TextField } from "@/components/m3";
import { recordPayment } from "@/lib/data/mutations";
import { friendlyError } from "@/lib/data/errors";
import { PAYMENT_METHODS } from "@/lib/domain/invoice";
import { formatINR, parseAmount, round2 } from "@/lib/domain/money";
import { ymd, today } from "@/lib/domain/dates";

/** Record a full or partial payment against an invoice. */
export function PaymentSheet({ open, onClose, invoiceId, balance }: { open: boolean; onClose: () => void; invoiceId: string; balance: number }) {
    const [amount, setAmount] = useState("");
    const [date, setDate] = useState(ymd(today()));
    const [method, setMethod] = useState<string>("UPI");
    const [reference, setReference] = useState("");
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState<string | undefined>();

    // Start fresh each time the sheet opens.
    const [wasOpen, setWasOpen] = useState(false);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            setAmount(balance > 0 ? String(balance) : "");
            setDate(ymd(today()));
            setReference("");
            setErr(undefined);
        }
    }

    const value = parseAmount(amount);

    async function save() {
        if (!(value > 0)) return setErr("Enter the amount received");
        if (value > balance + 0.005) return setErr(`That's more than the balance of ${formatINR(balance, { paise: true })}`);
        setSaving(true);
        try {
            await recordPayment({ invoice_id: invoiceId, date, amount: round2(value), method, reference: reference.trim() || null });
            toast.success(round2(value) >= balance ? "Marked as paid" : `Payment of ${formatINR(value)} recorded`);
            onClose();
        } catch (e) {
            toast.error(friendlyError(e));
        } finally {
            setSaving(false);
        }
    }

    return (
        <BottomSheet
            open={open}
            onClose={onClose}
            title="Record payment"
            busy={saving}
            footer={
                <>
                    <Button variant="text" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button className="flex-1" onClick={save} loading={saving} icon="check">
                        {value >= balance - 0.005 ? "Mark as paid" : "Record payment"}
                    </Button>
                </>
            }
        >
            <div className="space-y-5 pt-2">
                <p className="type-body-m text-on-surface-variant">Balance due {formatINR(balance, { paise: true })}</p>
                <TextField
                    label="Amount received"
                    prefix="₹"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => { setAmount(e.target.value); setErr(undefined); }}
                    error={err}
                    supporting={value > 0 && value < balance ? `Part payment — ${formatINR(balance - value, { paise: true })} will remain due` : undefined}
                    data-autofocus
                />
                <TextField label="Date received" type="date" value={date} max={ymd(today())} onChange={(e) => setDate(e.target.value)} />
                <div>
                    <p className="mb-2 px-1 type-label-l text-on-surface-variant">Received via</p>
                    <ChipRow className="flex-wrap">
                        {PAYMENT_METHODS.map((m) => (
                            <FilterChip key={m} label={m} selected={method === m} onClick={() => setMethod(m)} />
                        ))}
                    </ChipRow>
                </div>
                <TextField label="Reference" optional placeholder="UTR / cheque no." value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
        </BottomSheet>
    );
}
