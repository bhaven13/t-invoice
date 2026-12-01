import { addDays, parseYmd, ymd } from "./dates";

/** Payment-term presets. Free text is still allowed ("Custom"). */
export const PAYMENT_TERMS = [
    { value: "Due on receipt", days: 0 },
    { value: "Net 7", days: 7 },
    { value: "Net 15", days: 15 },
    { value: "Net 30", days: 30 },
    { value: "Net 45", days: 45 },
    { value: "Net 60", days: 60 },
] as const;

/** Days until due for a terms string, or null when it can't be read. */
export function termDays(terms: string | null | undefined): number | null {
    const t = (terms ?? "").trim();
    if (!t) return null;
    if (/receipt|immediate/i.test(t)) return 0;
    const m = /net\s*(\d+)/i.exec(t) ?? /(\d+)\s*days?/i.exec(t);
    return m ? Number(m[1]) : null;
}

/** Due date (YYYY-MM-DD) from an invoice date + terms, or null. */
export function dueDateFor(invoiceDate: string, terms: string | null | undefined): string | null {
    const d = parseYmd(invoiceDate);
    const days = termDays(terms);
    if (!d || days === null) return null;
    return ymd(addDays(d, days));
}
