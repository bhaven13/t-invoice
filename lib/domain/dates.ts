/**
 * Date helpers. Invoice dates are calendar dates ("2026-08-31"), never instants —
 * always parse them as LOCAL dates (new Date("2026-08-31") is UTC midnight and
 * shifts the day in negative-offset time zones).
 */

export const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function parseYmd(s: string | null | undefined): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? "");
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function today(): Date {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function addMonths(d: Date, n: number): Date {
    const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last));
}

/** Whole days from a to b (b - a), ignoring DST. */
export function daysBetween(a: Date, b: Date): number {
    const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86_400_000);
}

/** Indian financial year starting year: Apr 2026–Mar 2027 -> 2026. */
export const fyStartYear = (d: Date) => (d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1);

export function fyRange(startYear: number) {
    return { start: new Date(startYear, 3, 1), end: new Date(startYear + 1, 2, 31) };
}

export const fyLabel = (startYear: number) =>
    `FY ${String(startYear % 100).padStart(2, "0")}–${String((startYear + 1) % 100).padStart(2, "0")}`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** 31 Aug 2026 */
export function formatDate(d: Date | string | null | undefined, opts?: { year?: boolean }): string {
    const date = typeof d === "string" ? parseYmd(d) : d;
    if (!date) return "—";
    const base = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
    return opts?.year === false ? base : `${base} ${date.getFullYear()}`;
}

export const formatMonth = (d: Date) => `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
export const formatMonthShort = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const monthAbbr = (d: Date) => MONTHS[d.getMonth()];
export const formatWeekday = (d: Date) => `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;

/** "2026-08" month key */
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export function parseMonthKey(k: string | null | undefined): Date | null {
    const m = /^(\d{4})-(\d{2})$/.exec(k ?? "");
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : null;
}

export type PeriodId = "month" | "quarter" | "half" | `fy-${number}`;

export interface Period {
    id: PeriodId;
    label: string;
    start: Date;
    end: Date;
    /** Same-length window one period earlier, clipped to "to date" when the period is in progress. */
    prevStart: Date;
    prevEnd: Date;
    compareLabel: string;
    inProgress: boolean;
}

/**
 * Reporting periods with a like-for-like comparison window:
 * an in-progress period is compared with the same number of days of the previous one
 * (FY-to-date vs last FY to the same date; month-to-date vs last month to the same day).
 */
export function resolvePeriod(id: PeriodId, now: Date = today()): Period {
    let start: Date, end: Date, back: number, label: string, compareLabel: string;
    if (id === "month") {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        back = 1; label = "This month"; compareLabel = "vs last month";
    } else if (id === "quarter") {
        start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        back = 3; label = "Last 3 months"; compareLabel = "vs previous 3 months";
    } else if (id === "half") {
        start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        back = 6; label = "Last 6 months"; compareLabel = "vs previous 6 months";
    } else {
        const y = Number(id.slice(3));
        ({ start, end } = fyRange(y));
        back = 12; label = fyLabel(y); compareLabel = `vs ${fyLabel(y - 1)}`;
    }
    const inProgress = now >= start && now <= end;
    const effectiveEnd = inProgress ? now : end;
    const prevStart = addMonths(start, -back);
    const prevEnd = addMonths(effectiveEnd, -back);
    if (inProgress) compareLabel += " (same days)";
    return { id, label, start, end, prevStart, prevEnd, compareLabel, inProgress };
}
