import { daysBetween, parseYmd, today as todayFn } from "./dates";
import { round2 } from "./money";

export type InvoiceDbStatus = "draft" | "sent" | "paid" | "overdue" | "cancelled";

/** What the user sees. "sent" in the database is "Unpaid" in the UI. */
export type InvoiceState = "draft" | "unpaid" | "partial" | "overdue" | "paid" | "cancelled";

export interface InvoiceLike {
    status: InvoiceDbStatus | string;
    grand_total: number;
    amount_paid?: number | null;
    due_date?: string | null;
}

export interface InvoiceView {
    state: InvoiceState;
    label: string;
    paid: number;
    balance: number;
    /** Days until due (negative when overdue), null when no due date. */
    dueIn: number | null;
    /** Short human hint: "Due in 5 days", "Overdue by 3 days", "Paid". */
    hint: string;
    /** Counts towards money owed to you. */
    isReceivable: boolean;
    /** Counts as revenue (issued and not cancelled). */
    isIssued: boolean;
}

export const STATE_LABEL: Record<InvoiceState, string> = {
    draft: "Draft",
    unpaid: "Unpaid",
    partial: "Part paid",
    overdue: "Overdue",
    paid: "Paid",
    cancelled: "Cancelled",
};

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function invoiceView(inv: InvoiceLike, now: Date = todayFn()): InvoiceView {
    const total = round2(Number(inv.grand_total) || 0);
    const paid = round2(Number(inv.amount_paid) || 0);
    const balance = Math.max(0, round2(total - paid));
    const due = parseYmd(inv.due_date ?? null);
    const dueIn = due ? daysBetween(now, due) : null;

    if (inv.status === "draft") {
        return { state: "draft", label: STATE_LABEL.draft, paid, balance: total, dueIn: null, hint: "Not issued yet", isReceivable: false, isIssued: false };
    }
    if (inv.status === "cancelled") {
        return { state: "cancelled", label: STATE_LABEL.cancelled, paid, balance: 0, dueIn: null, hint: "Cancelled", isReceivable: false, isIssued: false };
    }
    if (inv.status === "paid" || (total > 0 && balance <= 0)) {
        return { state: "paid", label: STATE_LABEL.paid, paid, balance: 0, dueIn, hint: "Paid in full", isReceivable: false, isIssued: true };
    }

    const overdue = dueIn !== null && dueIn < 0;
    const state: InvoiceState = overdue ? "overdue" : paid > 0 ? "partial" : "unpaid";
    let hint: string;
    if (dueIn === null) hint = paid > 0 ? "Part paid" : "No due date";
    else if (dueIn < 0) hint = `Overdue by ${plural(-dueIn, "day")}`;
    else if (dueIn === 0) hint = "Due today";
    else hint = `Due in ${plural(dueIn, "day")}`;

    return { state, label: STATE_LABEL[state], paid, balance, dueIn, hint, isReceivable: true, isIssued: true };
}

export const PAYMENT_METHODS = ["UPI", "Bank transfer", "Cash", "Cheque", "Card", "Other"] as const;
