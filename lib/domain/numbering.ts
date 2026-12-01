import { fyStartYear } from "./dates";

export interface SeriesSettings {
    prefix?: string | null;
    includeFy?: boolean | null;
    padding?: number | null;
    next?: number | null;
}

/** The FY segment for a date: "26-27/". */
export function fySegment(date: Date): string {
    const y = fyStartYear(date);
    return `${String(y % 100).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}/`;
}

/** Series head ("INV-26-27/") for a date — everything before the running number. */
export function seriesHead(s: SeriesSettings, date: Date): string {
    return `${s.prefix ?? "INV-"}${s.includeFy ? fySegment(date) : ""}`;
}

/** Format a running number in a series. Mirrors allocate_invoice_number() in SQL. */
export function formatInvoiceNumber(s: SeriesSettings, seq: number, date: Date): string {
    const pad = Math.min(Math.max(Number(s.padding) || 3, 1), 8);
    return `${seriesHead(s, date)}${String(Math.max(Math.floor(seq), 1)).padStart(pad, "0")}`;
}

/** Running number of an invoice in a series, or null when it isn't part of it. */
export function sequenceOf(invoiceNumber: string, head: string): number | null {
    if (!invoiceNumber.startsWith(head)) return null;
    const rest = invoiceNumber.slice(head.length);
    return /^\d+$/.test(rest) ? Number(rest) : null;
}

/** Status of the series as returned by the invoice_series_status() RPC. */
export interface SeriesStatus {
    next: string;
    next_seq: number;
    head: string;
    last: string | null;
    last_seq: number | null;
    counter: number;
    padding: number;
}

/** Numbers that would be skipped if the counter is ahead of the last issued invoice. */
export function skippedNumbers(status: Pick<SeriesStatus, "counter" | "last_seq">): number {
    if (status.last_seq == null) return 0;
    return Math.max(0, status.counter - (status.last_seq + 1));
}
