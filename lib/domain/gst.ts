import { round2 } from "./money";

/** GST state / UT codes (as used in GSTINs and place of supply). */
export const STATES: { code: string; name: string }[] = [
    { code: "01", name: "Jammu and Kashmir" },
    { code: "02", name: "Himachal Pradesh" },
    { code: "03", name: "Punjab" },
    { code: "04", name: "Chandigarh" },
    { code: "05", name: "Uttarakhand" },
    { code: "06", name: "Haryana" },
    { code: "07", name: "Delhi" },
    { code: "08", name: "Rajasthan" },
    { code: "09", name: "Uttar Pradesh" },
    { code: "10", name: "Bihar" },
    { code: "11", name: "Sikkim" },
    { code: "12", name: "Arunachal Pradesh" },
    { code: "13", name: "Nagaland" },
    { code: "14", name: "Manipur" },
    { code: "15", name: "Mizoram" },
    { code: "16", name: "Tripura" },
    { code: "17", name: "Meghalaya" },
    { code: "18", name: "Assam" },
    { code: "19", name: "West Bengal" },
    { code: "20", name: "Jharkhand" },
    { code: "21", name: "Odisha" },
    { code: "22", name: "Chhattisgarh" },
    { code: "23", name: "Madhya Pradesh" },
    { code: "24", name: "Gujarat" },
    { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
    { code: "27", name: "Maharashtra" },
    { code: "29", name: "Karnataka" },
    { code: "30", name: "Goa" },
    { code: "31", name: "Lakshadweep" },
    { code: "32", name: "Kerala" },
    { code: "33", name: "Tamil Nadu" },
    { code: "34", name: "Puducherry" },
    { code: "35", name: "Andaman and Nicobar Islands" },
    { code: "36", name: "Telangana" },
    { code: "37", name: "Andhra Pradesh" },
    { code: "38", name: "Ladakh" },
    { code: "97", name: "Other Territory" },
];

const BY_CODE = new Map(STATES.map((s) => [s.code, s.name]));

/** Normalise "8", " 08 ", "08-Rajasthan" -> "08". Returns "" when unknown. */
export function normaliseStateCode(input: string | null | undefined): string {
    const m = /^\s*(\d{1,2})/.exec(input ?? "");
    if (!m) return "";
    const code = m[1].padStart(2, "0");
    return BY_CODE.has(code) ? code : "";
}

export function stateName(code: string | null | undefined): string {
    return BY_CODE.get(normaliseStateCode(code)) ?? "";
}

/** "08-Rajasthan" — the format GST documents and returns expect. */
export function placeOfSupplyLabel(code: string | null | undefined): string {
    const c = normaliseStateCode(code);
    return c ? `${c}-${BY_CODE.get(c)}` : "";
}

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export const cleanId = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, "").toUpperCase();
export const isValidGSTIN = (v: string) => GSTIN_RE.test(cleanId(v)) && BY_CODE.has(cleanId(v).slice(0, 2));
export const isValidPAN = (v: string) => PAN_RE.test(cleanId(v));

/** State of a party: explicit state code wins, else the GSTIN prefix. */
export function partyState(party: { state_code?: string | null; gst_number?: string | null } | null | undefined): string {
    if (!party) return "";
    return normaliseStateCode(party.state_code) || normaliseStateCode(cleanId(party.gst_number).slice(0, 2));
}

export type GstType = "cgst_sgst" | "igst";

/**
 * Intra-state -> CGST+SGST, inter-state -> IGST.
 * Unknown client state -> treat as intra-state (place of supply = supplier's state).
 */
export function resolveGstType(companyState: string | null | undefined, client: Parameters<typeof partyState>[0]): GstType {
    const ours = normaliseStateCode(companyState);
    const theirs = partyState(client);
    return ours && theirs && ours !== theirs ? "igst" : "cgst_sgst";
}

export interface LineInput {
    quantity: number;
    rate: number;
}

export interface Totals {
    subtotal: number;
    gst: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
}

export const lineAmount = (l: LineInput) => round2((Number(l.quantity) || 0) * (Number(l.rate) || 0));

/** One place that computes invoice money — UI, PDF, retainers and reports all agree. */
export function computeTotals(lines: LineInput[], opts: { gstEnabled: boolean; rate: number; type: GstType }): Totals {
    const subtotal = round2(lines.reduce((s, l) => s + lineAmount(l), 0));
    const gst = opts.gstEnabled ? round2((subtotal * (Number(opts.rate) || 0)) / 100) : 0;
    return { subtotal, gst, ...splitGst(gst, opts.type), total: round2(subtotal + gst) };
}

/** Split a GST amount so CGST + SGST always add back to the exact total. */
export function splitGst(gst: number, type: GstType | null | undefined): { cgst: number; sgst: number; igst: number } {
    const g = round2(gst);
    if (type === "igst") return { cgst: 0, sgst: 0, igst: g };
    const cgst = round2(g / 2);
    return { cgst, sgst: round2(g - cgst), igst: 0 };
}
