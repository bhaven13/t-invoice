"use client";

import { Avatar, ListItem, StatusChip } from "@/components/m3";
import { invoiceView } from "@/lib/domain/invoice";
import { formatDate } from "@/lib/domain/dates";
import { formatINR } from "@/lib/domain/money";
import type { InvoiceRow as Row } from "@/lib/data/queries";

/** One invoice in any list: client, number · date/due hint, amount, status. */
export function InvoiceRow({ inv, showClient = true }: { inv: Row; showClient?: boolean }) {
    const v = invoiceView(inv);
    const name = inv.client?.name ?? "Unknown client";
    const sub =
        (v.state === "overdue" || v.state === "unpaid" || v.state === "partial") && v.dueIn !== null
            ? `${inv.invoice_number} · ${v.hint}`
            : `${inv.invoice_number} · ${formatDate(inv.date)}`;
    return (
        <ListItem
            href={`/invoices/${inv.id}`}
            leading={showClient ? <Avatar name={name} /> : undefined}
            headline={showClient ? name : inv.invoice_number}
            supporting={showClient ? sub : `${formatDate(inv.date)}${v.isReceivable && v.dueIn !== null ? ` · ${v.hint}` : ""}`}
            meta={<span className={v.state === "cancelled" ? "line-through opacity-60" : undefined}>{formatINR(v.state === "partial" ? v.balance : inv.grand_total)}</span>}
            trailing={<StatusChip state={v.state} label={v.state === "partial" ? "Balance" : v.label} />}
        />
    );
}
