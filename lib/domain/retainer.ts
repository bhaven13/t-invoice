/** Pure retainer scheduling rules — shared by the server generator and the UI. */
import { parseYmd, ymd } from "./dates";

/** Clamp a day-of-month to the given month (day 31 in Feb -> 28/29). */
export function clampDay(year: number, monthIndex: number, day: number) {
    const last = new Date(year, monthIndex + 1, 0).getDate();
    return Math.min(Math.max(day, 1), last);
}

export { ymd };

/** The next date a retainer generates an invoice (today counts if it's the day). */
export function nextRetainerDate(generationDay: number, from: Date = new Date()): Date {
    const day = generationDay || 1;
    const y = from.getFullYear();
    const m = from.getMonth();
    const thisMonth = new Date(y, m, clampDay(y, m, day));
    if (thisMonth >= new Date(y, m, from.getDate())) return thisMonth;
    return new Date(y, m + 1, clampDay(y, m + 1, day));
}

/**
 * Invoice dates a retainer should have produced up to `until` (inclusive):
 * one per month on its generation day, from the start month, stopping at end_date.
 */
export function dueRetainerDates(
    r: { start_date: string; end_date?: string | null; generation_day?: number | null },
    until: Date
): Date[] {
    const start = parseYmd(r.start_date);
    if (!start) return [];
    const end = parseYmd(r.end_date ?? null);
    const day = r.generation_day || 1;
    const out: Date[] = [];
    let y = start.getFullYear();
    let m = start.getMonth();
    for (let guard = 0; guard < 600; guard++) {
        const d = new Date(y, m, clampDay(y, m, day));
        if (d > until) break;
        if (end && d > end) break;
        if (d >= new Date(start.getFullYear(), start.getMonth(), 1)) out.push(d);
        m++;
        if (m > 11) { m = 0; y++; }
    }
    return out;
}
