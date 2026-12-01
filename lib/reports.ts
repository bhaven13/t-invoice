/**
 * Report builders (pure). CSV layouts follow the GST Offline Tool's GSTR-1
 * templates (b2b, b2cl, b2cs, hsn, docs) — still have a CA review before filing.
 */
import { invoiceView } from "./domain/invoice";
import { partyState, placeOfSupplyLabel, splitGst, normaliseStateCode } from "./domain/gst";
import { parseYmd, daysBetween, today } from "./domain/dates";
import { round2 } from "./domain/money";

export interface ReportInvoice {
    id: string;
    invoice_number: string;
    date: string;
    due_date: string | null;
    status: string;
    subtotal: number;
    gst_total: number;
    grand_total: number;
    amount_paid: number;
    gst_type: "cgst_sgst" | "igst" | null;
    gst_rate: number | null;
    client: { name: string; gst_number: string | null; state_code: string | null; phone?: string | null; email?: string | null } | null;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const gstDate = (s: string) => {
    const d = parseYmd(s);
    return d ? `${String(d.getDate()).padStart(2, "0")}-${MON[d.getMonth()]}-${d.getFullYear()}` : s;
};
const n2 = (n: number) => round2(n).toFixed(2);

/** CSV text. `bom` helps Excel read ₹ / Indian names; the GST Offline Tool wants plain UTF-8 (no BOM). */
export function toCSVRaw(headers: string[], rows: (string | number | null | undefined)[][], opts: { bom?: boolean } = {}): string {
    const esc = (v: string | number | null | undefined) => {
        if (v === null || v === undefined) return "";
        const s = String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return (opts.bom === false ? "" : "\uFEFF") + [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
}

export const csvFile = (name: string, csv: string) => new File([csv], name, { type: "text/csv" });

/** Issued (non-draft, non-cancelled) invoices only. */
export const issued = (rows: ReportInvoice[]) => rows.filter((r) => invoiceView(r).isIssued);

export function rateOf(inv: ReportInvoice): number {
    if (inv.gst_total <= 0) return 0;
    if (inv.gst_rate && inv.gst_rate > 0) return Number(inv.gst_rate);
    return inv.subtotal > 0 ? Math.round((inv.gst_total / inv.subtotal) * 100) : 0;
}

export interface SalesSummary {
    count: number;
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
    cancelled: number;
    drafts: number;
}

export function salesSummary(all: ReportInvoice[]): SalesSummary {
    const s: SalesSummary = { count: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0, cancelled: 0, drafts: 0 };
    for (const inv of all) {
        if (inv.status === "cancelled") { s.cancelled++; continue; }
        if (inv.status === "draft") { s.drafts++; continue; }
        const g = splitGst(inv.gst_total, inv.gst_type);
        s.count++;
        s.taxable += inv.subtotal;
        s.cgst += g.cgst;
        s.sgst += g.sgst;
        s.igst += g.igst;
        s.total += inv.grand_total;
    }
    for (const k of ["taxable", "cgst", "sgst", "igst", "total"] as const) s[k] = round2(s[k]);
    return s;
}

export const toCSV = (h: string[], r: (string | number | null | undefined)[][]) => toCSVRaw(h, r);

/* ------------------------------------------------------------- GSTR-1 -- */

export function gstr1Files(all: ReportInvoice[], supplierState: string, sac: string): File[] {
    const rows = issued(all).filter((r) => r.gst_total > 0);
    const ours = normaliseStateCode(supplierState);
    const pos = (r: ReportInvoice) => placeOfSupplyLabel(partyState(r.client) || ours);

    const b2b = rows.filter((r) => r.client?.gst_number);
    const b2c = rows.filter((r) => !r.client?.gst_number);
    const interState = (r: ReportInvoice) => (partyState(r.client) || ours) !== ours;
    const b2cl = b2c.filter((r) => interState(r) && r.grand_total > 100000);
    const b2cs = b2c.filter((r) => !b2cl.includes(r));

    const files: File[] = [];
    const toCSV = (h: string[], r: (string | number | null | undefined)[][]) => toCSVRaw(h, r, { bom: false });

    files.push(
        csvFile(
            "b2b.csv",
            toCSV(
                ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"],
                b2b.map((r) => [r.client!.gst_number, r.client!.name, r.invoice_number, gstDate(r.date), n2(r.grand_total), pos(r), "N", "", "Regular B2B", "", rateOf(r), n2(r.subtotal), "0.00"])
            )
        )
    );

    if (b2cl.length) {
        files.push(
            csvFile(
                "b2cl.csv",
                toCSV(
                    ["Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
                    b2cl.map((r) => [r.invoice_number, gstDate(r.date), n2(r.grand_total), pos(r), "", rateOf(r), n2(r.subtotal), "0.00", ""])
                )
            )
        );
    }

    const agg = new Map<string, { pos: string; rate: number; taxable: number }>();
    for (const r of b2cs) {
        const key = `${pos(r)}|${rateOf(r)}`;
        const a = agg.get(key) ?? { pos: pos(r), rate: rateOf(r), taxable: 0 };
        a.taxable += r.subtotal;
        agg.set(key, a);
    }
    files.push(
        csvFile(
            "b2cs.csv",
            toCSV(["Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"], [...agg.values()].map((a) => ["OE", a.pos, "", a.rate, n2(a.taxable), "0.00", ""]))
        )
    );

    const hsn = new Map<number, { value: number; taxable: number; igst: number; cgst: number; sgst: number }>();
    for (const r of rows) {
        const g = splitGst(r.gst_total, r.gst_type);
        const h = hsn.get(rateOf(r)) ?? { value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 };
        h.value += r.grand_total;
        h.taxable += r.subtotal;
        h.igst += g.igst;
        h.cgst += g.cgst;
        h.sgst += g.sgst;
        hsn.set(rateOf(r), h);
    }
    files.push(
        csvFile(
            "hsn.csv",
            toCSV(
                ["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"],
                [...hsn.entries()].map(([rate, h]) => [sac || "", "Services", "NA", "0", n2(h.value), rate, n2(h.taxable), n2(h.igst), n2(h.cgst), n2(h.sgst), "0.00"])
            )
        )
    );

    const numbered = all.filter((r) => r.status !== "draft").map((r) => r.invoice_number).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    files.push(
        csvFile(
            "docs.csv",
            toCSV(
                ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"],
                numbered.length ? [["Invoices for outward supply", numbered[0], numbered[numbered.length - 1], numbered.length, all.filter((r) => r.status === "cancelled").length]] : []
            )
        )
    );
    return files;
}

/* ------------------------------------------------------- other exports -- */

export function salesRegister(all: ReportInvoice[]): File {
    return csvFile(
        "sales-register.csv",
        toCSV(
            ["Invoice date", "Invoice number", "Client", "Client GSTIN", "Place of supply", "Taxable value", "CGST", "SGST", "IGST", "Invoice value", "Received", "Balance", "Status"],
            all.map((r) => {
                const g = splitGst(r.gst_total, r.gst_type);
                const v = invoiceView(r);
                return [gstDate(r.date), r.invoice_number, r.client?.name ?? "", r.client?.gst_number ?? "", placeOfSupplyLabel(partyState(r.client)), n2(r.subtotal), n2(g.cgst), n2(g.sgst), n2(g.igst), n2(r.grand_total), n2(v.paid), n2(v.balance), v.label];
            })
        )
    );
}

export function receivablesAgeing(all: ReportInvoice[]): File {
    const now = today();
    const rows = all
        .map((r) => ({ r, v: invoiceView(r, now) }))
        .filter((x) => x.v.isReceivable)
        .map(({ r, v }) => {
            const age = daysBetween(parseYmd(r.due_date ?? r.date) ?? now, now);
            const bucket = age <= 0 ? "Not due" : age <= 30 ? "1–30 days" : age <= 60 ? "31–60 days" : age <= 90 ? "61–90 days" : "90+ days";
            return [r.client?.name ?? "", r.client?.phone ?? "", r.client?.email ?? "", r.invoice_number, gstDate(r.date), r.due_date ? gstDate(r.due_date) : "", n2(r.grand_total), n2(v.paid), n2(v.balance), Math.max(age, 0), bucket];
        });
    return csvFile("receivables-ageing.csv", toCSV(["Client", "Phone", "Email", "Invoice number", "Invoice date", "Due date", "Invoice value", "Received", "Balance", "Days overdue", "Bucket"], rows));
}
