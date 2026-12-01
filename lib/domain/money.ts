/** Money helpers. All stored amounts are rupees with 2 decimals. */

/** Round to paise (2 dp), avoiding binary-float drift (1.005 -> 1.01). */
export function round2(n: number): number {
    if (!Number.isFinite(n)) return 0;
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function sum(values: number[]): number {
    return round2(values.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0));
}

const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0, minimumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });

/** ₹1,23,456 (lists) or ₹1,23,456.78 with `{ paise: true }` (documents). */
export function formatINR(amount: number, opts?: { paise?: boolean }): string {
    const v = Number.isFinite(amount) ? amount : 0;
    return (opts?.paise ? inr2 : inr0).format(v);
}

/** ₹1.2L, ₹3.4Cr — for tight stat tiles. */
export function formatINRCompact(amount: number): string {
    return inrCompact.format(Number.isFinite(amount) ? amount : 0);
}

/** Parse user input like "1,500.50" -> 1500.5 (NaN when empty/invalid). */
export function parseAmount(input: string | number | null | undefined): number {
    if (typeof input === "number") return input;
    if (!input) return NaN;
    const cleaned = String(input).replace(/[,₹\s]/g, "");
    if (!/^-?\d*\.?\d*$/.test(cleaned) || cleaned === "" || cleaned === ".") return NaN;
    return Number(cleaned);
}
