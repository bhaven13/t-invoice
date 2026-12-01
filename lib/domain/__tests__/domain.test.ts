import { describe, expect, it } from "vitest";
import { round2, parseAmount, formatINR } from "../money";
import { computeTotals, splitGst, resolveGstType, isValidGSTIN, isValidPAN, placeOfSupplyLabel, normaliseStateCode, partyState } from "../gst";
import { resolvePeriod, parseYmd, daysBetween, fyStartYear, addMonths } from "../dates";
import { dueDateFor, termDays } from "../terms";
import { invoiceView } from "../invoice";
import { formatInvoiceNumber, sequenceOf, seriesHead, skippedNumbers } from "../numbering";
import { dueRetainerDates, nextRetainerDate } from "../retainer";
import { toWords } from "../words";

const d = (s: string) => parseYmd(s)!;

describe("money", () => {
    it("rounds to paise without float drift", () => {
        expect(round2(1.005)).toBe(1.01);
        expect(round2(33333 * 0.18)).toBe(5999.94);
        expect(round2(0.1 + 0.2)).toBe(0.3);
    });
    it("parses amounts typed by humans", () => {
        expect(parseAmount("1,500.50")).toBe(1500.5);
        expect(parseAmount("12.")).toBe(12);
        expect(parseAmount("")).toBeNaN();
        expect(parseAmount("abc")).toBeNaN();
    });
    it("formats INR with Indian grouping", () => {
        expect(formatINR(123456)).toBe("₹1,23,456");
        expect(formatINR(1234.5, { paise: true })).toBe("₹1,234.50");
    });
});

describe("gst", () => {
    it("computes totals and splits CGST/SGST exactly", () => {
        const t = computeTotals([{ quantity: 1, rate: 33333 }], { gstEnabled: true, rate: 18, type: "cgst_sgst" });
        expect(t).toEqual({ subtotal: 33333, gst: 5999.94, cgst: 2999.97, sgst: 2999.97, igst: 0, total: 39332.94 });
        const odd = splitGst(10.01, "cgst_sgst");
        expect(round2(odd.cgst + odd.sgst)).toBe(10.01);
    });
    it("no GST when disabled", () => {
        const t = computeTotals([{ quantity: 2, rate: 500 }], { gstEnabled: false, rate: 18, type: "igst" });
        expect(t.total).toBe(1000);
        expect(t.gst).toBe(0);
    });
    it("picks IGST only for a known other state", () => {
        expect(resolveGstType("08", { gst_number: "27AAACR5055K1Z7" })).toBe("igst");
        expect(resolveGstType("08", { gst_number: "08AAACR5055K1Z7" })).toBe("cgst_sgst");
        expect(resolveGstType("08", { state_code: "07", gst_number: null })).toBe("igst");
        expect(resolveGstType("08", { gst_number: null })).toBe("cgst_sgst");
        expect(resolveGstType("", { state_code: "07" })).toBe("cgst_sgst");
    });
    it("validates GSTIN and PAN", () => {
        expect(isValidGSTIN("27aaacr5055k1z7")).toBe(true);
        expect(isValidGSTIN("99AAACR5055K1Z7")).toBe(false);
        expect(isValidGSTIN("27AAACR5055K1")).toBe(false);
        expect(isValidPAN("abcde1234f")).toBe(true);
        expect(isValidPAN("ABCD1234F")).toBe(false);
    });
    it("labels place of supply", () => {
        expect(placeOfSupplyLabel("8")).toBe("08-Rajasthan");
        expect(normaliseStateCode("08-Rajasthan")).toBe("08");
        expect(partyState({ gst_number: " 29abcde1234f1z5" })).toBe("29");
    });
});

describe("dates & periods", () => {
    it("parses calendar dates locally", () => {
        expect(d("2026-08-31").getDate()).toBe(31);
        expect(daysBetween(d("2026-08-31"), d("2026-09-02"))).toBe(2);
    });
    it("FY start year", () => {
        expect(fyStartYear(d("2026-03-31"))).toBe(2025);
        expect(fyStartYear(d("2026-04-01"))).toBe(2026);
    });
    it("addMonths clamps month ends", () => {
        expect(addMonths(d("2026-03-31"), -1).getDate()).toBe(28);
    });
    it("compares an in-progress FY with the same days of last FY", () => {
        const p = resolvePeriod("fy-2026", d("2026-12-01"));
        expect(p.inProgress).toBe(true);
        expect(p.prevStart).toEqual(d("2025-04-01"));
        expect(p.prevEnd).toEqual(d("2025-12-01"));
    });
    it("compares month-to-date with last month to the same day", () => {
        const p = resolvePeriod("month", d("2026-12-01"));
        expect(p.start).toEqual(d("2026-12-01"));
        expect(p.prevStart).toEqual(d("2026-11-01"));
        expect(p.prevEnd).toEqual(d("2026-11-01"));
    });
    it("compares a finished FY with the whole previous FY", () => {
        const p = resolvePeriod("fy-2025", d("2026-12-01"));
        expect(p.inProgress).toBe(false);
        expect(p.prevEnd).toEqual(d("2025-03-31"));
    });
});

describe("payment terms", () => {
    it("reads terms", () => {
        expect(termDays("Net 15")).toBe(15);
        expect(termDays("due on receipt")).toBe(0);
        expect(termDays("30 days")).toBe(30);
        expect(termDays("whenever")).toBeNull();
    });
    it("derives due dates", () => {
        expect(dueDateFor("2026-11-20", "Net 15")).toBe("2026-12-05");
        expect(dueDateFor("2026-11-20", "")).toBeNull();
    });
});

describe("invoice view", () => {
    const now = d("2026-12-01");
    it("draft and cancelled are not receivable", () => {
        expect(invoiceView({ status: "draft", grand_total: 100 }, now).isReceivable).toBe(false);
        expect(invoiceView({ status: "cancelled", grand_total: 100 }, now).isIssued).toBe(false);
    });
    it("overdue is computed from the due date", () => {
        const v = invoiceView({ status: "sent", grand_total: 100, due_date: "2026-11-28" }, now);
        expect(v.state).toBe("overdue");
        expect(v.hint).toBe("Overdue by 3 days");
    });
    it("partial payments reduce the balance", () => {
        const v = invoiceView({ status: "sent", grand_total: 100, amount_paid: 40, due_date: "2026-12-10" }, now);
        expect(v.state).toBe("partial");
        expect(v.balance).toBe(60);
        expect(v.hint).toBe("Due in 9 days");
    });
    it("legacy 'overdue' status is treated as unpaid", () => {
        expect(invoiceView({ status: "overdue", grand_total: 100 }, now).isReceivable).toBe(true);
    });
});

describe("numbering", () => {
    const s = { prefix: "INV-", includeFy: true, padding: 3 };
    it("formats with FY of the invoice date", () => {
        expect(formatInvoiceNumber(s, 13, d("2026-12-01"))).toBe("INV-26-27/013");
        expect(formatInvoiceNumber(s, 13, d("2026-03-15"))).toBe("INV-25-26/013");
    });
    it("reads sequence numbers in a series", () => {
        const head = seriesHead(s, d("2026-12-01"));
        expect(sequenceOf("INV-26-27/012", head)).toBe(12);
        expect(sequenceOf("INV-DNGYRT", head)).toBeNull();
    });
    it("detects a counter that would skip numbers", () => {
        expect(skippedNumbers({ counter: 102, last_seq: 12 })).toBe(89);
        expect(skippedNumbers({ counter: 13, last_seq: 12 })).toBe(0);
    });
});

describe("retainers", () => {
    it("lists due invoice dates on the generation day", () => {
        const dates = dueRetainerDates({ start_date: "2026-09-01", generation_day: 15 }, d("2026-12-01"));
        expect(dates.map((x) => x.getDate())).toEqual([15, 15, 15]); // 15 Sep, 15 Oct, 15 Nov
    });
    it("includes the current month once the day has passed", () => {
        expect(dueRetainerDates({ start_date: "2026-09-01", generation_day: 1 }, d("2026-12-01"))).toHaveLength(4);
    });
    it("stops at the end date", () => {
        expect(dueRetainerDates({ start_date: "2026-09-01", end_date: "2026-10-31", generation_day: 1 }, d("2026-12-01"))).toHaveLength(2);
    });
    it("next date rolls to next month after the day", () => {
        expect(nextRetainerDate(15, d("2026-12-20")).getMonth()).toBe(0);
        expect(nextRetainerDate(31, d("2027-02-01")).getDate()).toBe(28);
    });
});

describe("amount in words", () => {
    it("uses lakh/crore", () => {
        expect(toWords(147200)).toBe("One Lakh Forty Seven Thousand Two Hundred Rupees Only");
        expect(toWords(1234.5)).toBe("One Thousand Two Hundred Thirty Four Rupees and Fifty Paise Only");
    });
});
