import { describe, expect, it } from "vitest";
import { gstr1Files, salesSummary, type ReportInvoice } from "../../reports";

const inv = (o: Partial<ReportInvoice>): ReportInvoice => ({
    id: Math.random().toString(), invoice_number: "INV-1", date: "2026-11-10", due_date: null, status: "sent",
    subtotal: 1000, gst_total: 180, grand_total: 1180, amount_paid: 0, gst_type: "cgst_sgst", gst_rate: 18,
    client: { name: "A", gst_number: null, state_code: "08" }, ...o,
});

describe("GSTR-1 export", () => {
    const rows = [
        inv({ invoice_number: "INV-26-27/001", client: { name: "Reg", gst_number: "27AAACR5055K1Z7", state_code: "27" }, gst_type: "igst" }),
        inv({ invoice_number: "INV-26-27/002" }),
        inv({ invoice_number: "INV-26-27/003", status: "cancelled" }),
        inv({ invoice_number: "INV-26-27/004", status: "draft" }),
        inv({ invoice_number: "INV-26-27/005", client: { name: "Big", gst_number: null, state_code: "07" }, subtotal: 200000, gst_total: 36000, grand_total: 236000, gst_type: "igst" }),
    ];
    it("splits B2B / B2CL / B2CS and skips drafts + cancelled", async () => {
        const files = gstr1Files(rows, "08", "998314");
        const names = files.map((f) => f.name);
        expect(names).toEqual(["b2b.csv", "b2cl.csv", "b2cs.csv", "hsn.csv", "docs.csv"]);
        const b2b = await files[0].text();
        expect(b2b.startsWith("GSTIN/UIN of Recipient")).toBe(true); // no BOM
        expect(b2b).toContain("27AAACR5055K1Z7");
        expect(b2b).toContain("27-Maharashtra");
        expect(await files[1].text()).toContain("07-Delhi");
        expect(await files[2].text()).toContain("08-Rajasthan");
        const docs = await files[4].text();
        expect(docs).toContain("INV-26-27/001,INV-26-27/005,4,1");
    });
    it("summary excludes drafts and cancelled", () => {
        const s = salesSummary(rows);
        expect(s.count).toBe(3);
        expect(s.cancelled).toBe(1);
        expect(s.drafts).toBe(1);
        expect(s.igst).toBe(36180);
    });
});
