/**
 * Invoice PDF — Material 3 Expressive, print-safe.
 *
 * Layout: brand row · tonal hero card (number, dates, amount due, status chip)
 * · billed-to / supply cards · items table with a rounded tonal header ·
 * totals with a primary "Total" pill · amount in words · payment + signatory
 * cards · terms. Everything GST needs is kept (heading, GSTINs, place of
 * supply, HSN/SAC, tax split, words, signatory).
 */
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { Invoice, Settings } from "@/types";
import { ACCENTS, resolveStyle, type InvoiceStyle } from "./domain/invoice-style";
import { toWords } from "./domain/words";
import { splitGst, partyState, placeOfSupplyLabel } from "./domain/gst";
import { formatDate } from "./domain/dates";
import { dueDateFor } from "./domain/terms";

/* ---------------------------------------------------------------- assets -- */

/* Noto Sans (subset, ~28 KB each) — has the ₹ glyph, unlike jsPDF's built-in Helvetica. */
let fontCache: { regular: string; bold: string } | null = null;
async function loadFonts(): Promise<{ regular: string; bold: string } | null> {
    if (fontCache) return fontCache;
    try {
        const b64 = async (url: string) => {
            const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            return btoa(bin);
        };
        const [regular, bold] = await Promise.all([b64("/fonts/NotoSans-Regular.ttf"), b64("/fonts/NotoSans-Bold.ttf")]);
        fontCache = { regular, bold };
        return fontCache;
    } catch {
        return null;
    }
}

/** Rasterise an image URL to an opaque data URL (jsPDF is happiest with these). */
function imageToDataUrl(url: string, type: "image/jpeg" | "image/png" = "image/png"): Promise<{ data: string; w: number; h: number }> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext("2d");
            if (!ctx) return reject(new Error("no ctx"));
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            resolve({ data: canvas.toDataURL(type, type === "image/jpeg" ? 0.92 : undefined), w: img.naturalWidth, h: img.naturalHeight });
        };
        img.onerror = reject;
        img.src = url;
    });
}

/* ---------------------------------------------------------------- tokens -- */

/** M3 colour roles (same as app/globals.css), tuned for print. */
const C = {
    primary: "#0b57d0",
    onPrimary: "#ffffff",
    primaryContainer: "#d3e3fd",
    onPrimaryContainer: "#041e49",
    surface: "#ffffff",
    surfaceLow: "#f2f5f9",
    surfaceContainer: "#edf1f6",
    surfaceHigh: "#e7ebf1",
    onSurface: "#1f1f1f",
    onSurfaceVariant: "#444746",
    outline: "#747775",
    outlineVariant: "#c4c7c5",
    success: "#146c2e",
    successContainer: "#c4eed0",
    onSuccessContainer: "#072711",
    error: "#b3261e",
    errorContainer: "#f9dedc",
    onErrorContainer: "#410e0b",
    warningContainer: "#ffdcbe",
    onWarningContainer: "#2e1500",
    secondaryContainer: "#c2e7ff",
    onSecondaryContainer: "#001d35",
};

const rgb = (hex: string): [number, number, number] => {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0];
};

/* ------------------------------------------------------------- generator -- */

/**
 * @param style Look to use (template + colour). Defaults to the style saved in
 *   settings — pass the *current* settings' style, not an invoice's snapshot,
 *   so a design change applies to every invoice.
 */
export async function generateInvoicePDF(invoice: Invoice, settings: Settings, style?: InvoiceStyle) {
    const look = style ?? resolveStyle((settings as Settings & { invoice_style?: unknown }).invoice_style);
    const P = ACCENTS[look.accent];
    const T = look.template;
    const doc = new jsPDF({ format: "a4", unit: "mm", compress: true });

    const fonts = await loadFonts();
    let FONT = "helvetica";
    let RS = "Rs.";
    if (fonts) {
        doc.addFileToVFS("NotoSans-Regular.ttf", fonts.regular);
        doc.addFileToVFS("NotoSans-Bold.ttf", fonts.bold);
        doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
        doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
        FONT = "NotoSans";
        RS = "₹";
    }

    const money = (n: number, dp = 2) =>
        `${RS}${RS === "₹" ? "" : " "}${(Number.isFinite(n) ? n : 0).toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
    const txt = (h: string) => doc.setTextColor(...rgb(h));
    const fill = (h: string) => doc.setFillColor(...rgb(h));
    const draw = (h: string) => doc.setDrawColor(...rgb(h));
    const f = (style: "normal" | "bold", size: number) => {
        doc.setFont(FONT, style);
        doc.setFontSize(size);
    };
    const alpha = (o: number, fn: () => void) => {
        doc.saveGraphicsState();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        doc.setGState(new (doc as any).GState({ opacity: o }));
        fn();
        doc.restoreGraphicsState();
    };
    const card = (x: number, y: number, w: number, h: number, color: string, r = 4) => {
        fill(color);
        doc.roundedRect(x, y, w, h, r, r, "F");
    };
    /** Info container: tonal card (Expressive) or calm outlined card (Minimal / Classic). */
    const panel = (x: number, y: number, w: number, h: number, r = 4) => {
        if (T === "expressive") return card(x, y, w, h, C.surfaceLow, r);
        fill(C.surface);
        draw(C.outlineVariant);
        doc.setLineWidth(0.25);
        doc.roundedRect(x, y, w, h, r, r, "FD");
    };
    const label = (s: string, x: number, y: number, color = C.onSurfaceVariant, align: "left" | "right" | "center" = "left") => {
        f("bold", 6.6);
        txt(color);
        doc.setCharSpace(0.25);
        doc.text(s.toUpperCase(), x, y, { align });
        doc.setCharSpace(0);
    };
    /** Pill chip; returns its width. */
    const chip = (s: string, x: number, y: number, bg: string, fg: string, opts: { align?: "left" | "right"; size?: number } = {}) => {
        const size = opts.size ?? 7;
        f("bold", size);
        doc.setCharSpace(0.3);
        const w = doc.getTextWidth(s.toUpperCase()) + 7;
        const h = size * 0.62;
        const left = opts.align === "right" ? x - w : x;
        fill(bg);
        doc.roundedRect(left, y - h + 1.2, w, h + 1.6, (h + 1.6) / 2, (h + 1.6) / 2, "F");
        txt(fg);
        doc.text(s.toUpperCase(), left + w / 2, y + 0.55, { align: "center" });
        doc.setCharSpace(0);
        return w;
    };

    const W = 210;
    const H = 297;
    const M = 14;
    const CW = W - M * 2;
    const rX = W - M;

    const isTax = invoice.gst_total > 0;
    const showStamps = settings.show_stamps !== false;
    const company = settings.company_name || "Your Company";
    const client = invoice.client;
    const docTitle = isTax ? "Tax invoice" : "Invoice";
    const dueDate = invoice.due_date ?? dueDateFor(invoice.date, invoice.payment_terms);
    const pos = placeOfSupplyLabel(partyState(client) || settings.state_code);

    /* ============================================================
       1 · BRAND ROW — logo + company details · company tax IDs
       ============================================================ */
    let y = M;
    let brandBottom = y;
    try {
        if (!settings.logo_url) throw new Error("no logo");
        const logo = await imageToDataUrl(settings.logo_url, "image/jpeg");
        let lw = 38;
        let lh = (lw * logo.h) / logo.w;
        if (lh > 14) {
            lh = 14;
            lw = (lh * logo.w) / logo.h;
        }
        doc.addImage(logo.data, "JPEG", M, y, lw, lh);
        brandBottom = y + lh;
    } catch {
        f("bold", 14);
        txt(C.onSurface);
        doc.text(company, M, y + 6);
        brandBottom = y + 8;
    }

    // company contact (under the logo)
    let cy = brandBottom + 5;
    f("normal", 7.6);
    txt(C.onSurfaceVariant);
    if (settings.address) {
        const lines = doc.splitTextToSize(settings.address.replace(/\s*\n\s*/g, ", "), 95) as string[];
        doc.text(lines, M, cy);
        cy += lines.length * 3.6;
    }
    const contact = [settings.contact_phone, settings.contact_email, settings.website?.replace(/^https?:\/\//, "")].filter(Boolean).join("   ·   ");
    if (contact) {
        doc.text(contact, M, cy);
        cy += 3.6;
    }

    // tax IDs (right)
    let iy = y + 2;
    const idRow = (k: string, v: string) => {
        label(k, rX - 44, iy);
        f("bold", 8.2);
        txt(C.onSurface);
        doc.text(v, rX, iy, { align: "right" });
        iy += 5;
    };
    if (settings.gst_number) idRow("GSTIN", settings.gst_number);
    if (settings.pan_number) idRow("PAN", settings.pan_number);
    if (settings.state_code) idRow("State", placeOfSupplyLabel(settings.state_code) || settings.state_code);

    y = Math.max(cy, iy) + 4;

    /* ============================================================
       2 · HERO CARD — number, dates, amount due, status
       ============================================================ */
    const heroH = 42;
    const heroY = y;
    const heroFg = T === "classic" ? P.onPrimary : T === "minimal" ? C.onSurface : P.onContainer;
    if (T === "classic") {
        card(M, heroY, CW, heroH, P.primary, 6);
    } else if (T === "minimal") {
        panel(M, heroY, CW, heroH, 6);
        fill(P.primary);
        doc.roundedRect(M, heroY + 7, 1.6, heroH - 14, 0.8, 0.8, "F");
    } else {
        card(M, heroY, CW, heroH, P.container, 6);
        // Expressive accent shapes, clipped to the card's rounded outline.
        doc.saveGraphicsState();
        doc.roundedRect(M, heroY, CW, heroH, 6, 6, null);
        doc.clip();
        doc.discardPath();
        alpha(0.13, () => {
            fill(P.primary);
            doc.circle(rX - 14, heroY + 4, 24, "F");
        });
        alpha(0.07, () => {
            fill(P.primary);
            doc.circle(rX - 52, heroY + heroH + 6, 16, "F");
        });
        doc.restoreGraphicsState();
    }

    const hx = M + 7;
    const titleW = chip(isTax ? "Tax invoice" : "Invoice", hx, heroY + 9, T === "classic" ? P.onPrimary : P.primary, T === "classic" ? P.primary : P.onPrimary, { size: 6.6 });
    if (isTax) {
        f("normal", 6.6);
        txt(heroFg);
        doc.text("Original for recipient", hx + titleW + 3, heroY + 9.4);
    }
    f("bold", invoice.invoice_number.length > 16 ? 15 : 19);
    txt(heroFg);
    doc.text(invoice.invoice_number, hx, heroY + 21);

    const metaY = heroY + 31;
    const meta = (k: string, v: string, x: number) => {
        label(k, x, metaY, heroFg);
        f("bold", 8.6);
        txt(heroFg);
        doc.text(v, x, metaY + 5);
    };
    meta("Invoice date", formatDate(invoice.date), hx);
    let mx = hx + 34;
    if (dueDate || invoice.payment_terms) {
        meta("Due date", dueDate ? formatDate(dueDate) : invoice.payment_terms!, mx);
        mx += 34;
    }
    if (invoice.payment_terms && dueDate) meta("Terms", invoice.payment_terms, mx);

    // right: amount + status
    const amount = invoice.grand_total;
    const amountLabel = "Invoice total";
    label(amountLabel, rX - 7, heroY + 17.5, heroFg, "right");
    f("bold", 21);
    txt(T === "minimal" ? P.primary : heroFg);
    doc.text(money(amount), rX - 7, heroY + 27, { align: "right" });


    y = heroY + heroH + 5;

    /* ============================================================
       3 · BILLED TO + SUPPLY DETAILS
       ============================================================ */
    const gap = 5;
    const colW = (CW - gap) / 2;
    const leftX = M;
    const rightX = M + colW + gap;
    const pad = 6;

    type Line = { text: string; bold?: boolean; size?: number; color?: string; gap?: number };
    const billLines: Line[] = [];
    f("bold", 10.5);
    (doc.splitTextToSize(client?.name || "Client", colW - pad * 2) as string[]).forEach((l) => billLines.push({ text: l, bold: true, size: 10.5, color: C.onSurface, gap: 5 }));
    if (client?.contact_person) billLines.push({ text: `Attn: ${client.contact_person}`, size: 8, color: C.onSurfaceVariant, gap: 4.2 });
    if (client?.address) {
        f("normal", 8);
        (doc.splitTextToSize(client.address, colW - pad * 2) as string[]).forEach((l) => billLines.push({ text: l, size: 8, color: C.onSurfaceVariant, gap: 3.9 }));
    }
    if (client?.phone || client?.email) billLines.push({ text: [client?.phone, client?.email].filter(Boolean).join("  ·  "), size: 8, color: C.onSurfaceVariant, gap: 4.2 });

    const idLines: [string, string][] = [];
    if (client?.gst_number) idLines.push(["GSTIN", client.gst_number]);
    if (client?.pan_number) idLines.push(["PAN", client.pan_number]);

    const supply: [string, string][] = [];
    if (isTax && pos) supply.push(["Place of supply", pos]);
    if (isTax) supply.push(["Reverse charge", "No"]);
    if (isTax) supply.push(["Tax type", invoice.gst_type === "igst" ? "IGST (inter-state)" : "CGST + SGST (intra-state)"]);
    if (!isTax) supply.push(["Tax", "Not applicable"]);
    if (settings.hsn_code) supply.push(["HSN / SAC", settings.hsn_code]);

    const billH = 11 + billLines.reduce((s, l) => s + (l.gap ?? 4), 0) + (idLines.length ? 3 + idLines.length * 4.6 : 0) + 3;
    const supH = 11 + supply.length * 6.2 + 2;
    const boxH = Math.max(billH, supH, 30);

    panel(leftX, y, colW, boxH);
    panel(rightX, y, colW, boxH);

    label("Billed to", leftX + pad, y + 7);
    let by = y + 13;
    billLines.forEach((l) => {
        f(l.bold ? "bold" : "normal", l.size ?? 8);
        txt(l.color ?? C.onSurfaceVariant);
        doc.text(l.text, leftX + pad, by);
        by += l.gap ?? 4;
    });
    if (idLines.length) {
        by += 1.5;
        idLines.forEach(([k, v]) => {
            label(k, leftX + pad, by);
            f("bold", 8);
            txt(C.onSurface);
            doc.text(v, leftX + pad + 13, by);
            by += 4.6;
        });
    }

    label("Supply details", rightX + pad, y + 7);
    let sy = y + 13.5;
    supply.forEach(([k, v]) => {
        f("normal", 7.8);
        txt(C.onSurfaceVariant);
        doc.text(k, rightX + pad, sy);
        f("bold", 8.2);
        txt(C.onSurface);
        doc.text(v, rightX + colW - pad, sy, { align: "right" });
        sy += 6.2;
    });

    y += boxH + 7;

    /* ============================================================
       4 · ITEMS TABLE — rounded tonal header, airy rows
       ============================================================ */
    const hsn = settings.hsn_code || "";
    const items = invoice.items || [];
    const continuationHeader = () => {
        card(M, M - 4, CW, 11, C.surfaceContainer, 5.5);
        f("bold", 8.2);
        txt(C.onSurface);
        doc.text(`${docTitle} ${invoice.invoice_number}`, M + 6, M + 2.8);
        f("normal", 7.6);
        txt(C.onSurfaceVariant);
        doc.text(`${company}  ·  continued`, rX - 6, M + 2.8, { align: "right" });
    };

    autoTable(doc, {
        startY: y,
        margin: { left: M, right: M, top: M + 12, bottom: 20 },
        didDrawPage: (data) => {
            if (data.pageNumber > 1) continuationHeader();
        },
        // Rounded header: draw one pill behind the whole header row, cells stay transparent.
        willDrawCell: (data) => {
            if (data.section === "head" && data.column.index === 0) {
                if (T === "classic") card(M, data.cell.y, CW, data.cell.height, P.primary, 3.2);
                else if (T === "expressive") card(M, data.cell.y, CW, data.cell.height, P.wash, 3.2);
                else {
                    draw(P.primary);
                    doc.setLineWidth(0.4);
                    doc.line(M, data.cell.y + data.cell.height, rX, data.cell.y + data.cell.height);
                }
            }
        },
        head: [["#", "Description", ...(hsn ? ["HSN/SAC"] : []), "Qty", "Rate", "Amount"]],
        body: items.map((it, i) => [
            String(i + 1),
            it.service_name,
            ...(hsn ? [hsn] : []),
            Number(it.quantity) % 1 === 0 ? String(Number(it.quantity)) : Number(it.quantity).toFixed(2),
            money(it.rate),
            money(it.amount),
        ]),
        theme: "plain",
        styles: {
            font: FONT,
            fontSize: 8.6,
            textColor: rgb(C.onSurfaceVariant),
            cellPadding: { top: 4.2, bottom: 4.2, left: 4.5, right: 4.5 },
            valign: "middle",
            lineColor: rgb(C.outlineVariant),
        },
        headStyles: {
            font: FONT,
            fontStyle: "bold",
            fontSize: 7,
            textColor: rgb(T === "classic" ? P.onPrimary : T === "expressive" ? P.onContainer : C.onSurfaceVariant),
            fillColor: false as unknown as [number, number, number],
            cellPadding: { top: 3.4, bottom: 3.4, left: 4.5, right: 4.5 },
        },
        bodyStyles: { lineWidth: { bottom: 0.15 }, minCellHeight: 10 },
        columnStyles: hsn
            ? {
                  0: { cellWidth: 10, halign: "center", cellPadding: { top: 4.2, bottom: 4.2, left: 1.5, right: 1.5 } },
                  1: { cellWidth: "auto", fontStyle: "bold", textColor: rgb(C.onSurface) },
                  2: { cellWidth: 22, halign: "center" },
                  3: { cellWidth: 15, halign: "right" },
                  4: { cellWidth: 30, halign: "right" },
                  5: { cellWidth: 32, halign: "right", fontStyle: "bold", textColor: rgb(C.onSurface) },
              }
            : {
                  0: { cellWidth: 10, halign: "center", cellPadding: { top: 4.2, bottom: 4.2, left: 1.5, right: 1.5 } },
                  1: { cellWidth: "auto", fontStyle: "bold", textColor: rgb(C.onSurface) },
                  2: { cellWidth: 16, halign: "right" },
                  3: { cellWidth: 34, halign: "right" },
                  4: { cellWidth: 36, halign: "right", fontStyle: "bold", textColor: rgb(C.onSurface) },
              },
        didParseCell: (data) => {
            if (data.section === "head" && data.column.index > 1 && !(hsn && data.column.index === 2)) data.cell.styles.halign = "right";
            if (data.section === "head" && hsn && data.column.index === 2) data.cell.styles.halign = "center";
            if (data.column.index === 0) {
                data.cell.styles.halign = "center";
                data.cell.styles.cellPadding = data.section === "head" ? { top: 3.4, bottom: 3.4, left: 1.5, right: 1.5 } : { top: 4.2, bottom: 4.2, left: 1.5, right: 1.5 };
            }
        },
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let tableEnd: number = (doc as any).lastAutoTable.finalY;
    if (tableEnd > H - 112) {
        doc.addPage();
        continuationHeader();
        tableEnd = M + 12;
    }

    /* ============================================================
       5 · TOTALS (right) + AMOUNT IN WORDS (left)
       ============================================================ */
    const totW = 80;
    const totX = rX - totW;
    let tY = tableEnd + 9;
    const totRow = (k: string, v: string, strong = false) => {
        f(strong ? "bold" : "normal", strong ? 8.8 : 8.4);
        txt(strong ? C.onSurface : C.onSurfaceVariant);
        doc.text(k, totX + 4, tY);
        f(strong ? "bold" : "normal", strong ? 8.8 : 8.4);
        txt(C.onSurface);
        doc.text(v, rX - 4, tY, { align: "right" });
        tY += 6.2;
    };
    if (isTax && invoice.subtotal > 0) {
        totRow("Taxable value", money(invoice.subtotal));
        const pct = invoice.gst_rate != null && invoice.gst_rate > 0 ? Number(invoice.gst_rate) : Math.round((invoice.gst_total / invoice.subtotal) * 100);
        const g = splitGst(invoice.gst_total, invoice.gst_type);
        if (invoice.gst_type === "igst") totRow(`IGST @ ${pct}%`, money(g.igst));
        else {
            totRow(`CGST @ ${pct / 2}%`, money(g.cgst));
            totRow(`SGST @ ${pct / 2}%`, money(g.sgst));
        }
    } else {
        totRow("Subtotal", money(invoice.subtotal));
    }

    // Total pill (primary)
    tY += 1;
    const pillH = 13;
    if (T === "minimal") {
        draw(P.primary);
        doc.setLineWidth(0.5);
        doc.line(totX, tY - 1, rX, tY - 1);
    } else {
        card(totX, tY - 1, totW, pillH, P.primary, pillH / 2);
    }
    f("bold", 7.4);
    txt(T === "minimal" ? P.primary : P.onPrimary);
    doc.setCharSpace(0.3);
    doc.text("TOTAL", totX + 6, tY + 6.6);
    doc.setCharSpace(0);
    f("bold", 12.5);
    doc.text(money(invoice.grand_total), rX - 6, tY + 7, { align: "right" });
    tY += pillH + 6;

    const totalsBottom = tY;

    // amount in words card (left)
    const wordsW = totX - M - 6;
    f("bold", 8.6);
    const words = doc.splitTextToSize(toWords(invoice.grand_total), wordsW - 12) as string[];
    const wordsH = 12 + words.length * 4.4;
    panel(M, tableEnd + 4, wordsW, wordsH);
    label("Amount in words", M + 6, tableEnd + 11);
    f("bold", 8.6);
    txt(C.onSurface);
    doc.text(words, M + 6, tableEnd + 16.5);

    /* ============================================================
       6 · PAYMENT DETAILS + SIGNATORY
       ============================================================ */
    let footY = Math.max(totalsBottom, tableEnd + 4 + wordsH) + 8;
    if (footY > H - 70) {
        doc.addPage();
        continuationHeader();
        footY = M + 14;
    }
    const payW = 112;
    const payH = 40;
    panel(M, footY, payW, payH, 5);
    label("Pay to", M + 6, footY + 7.5);
    let py = footY + 13.5;
    const bankRow = (k: string, v?: string | null) => {
        if (!v) return;
        f("normal", 7.8);
        txt(C.onSurfaceVariant);
        doc.text(k, M + 6, py);
        f("bold", 8);
        txt(C.onSurface);
        doc.text(v, M + 26, py);
        py += 4.8;
    };
    bankRow("Account", settings.account_name || company);
    bankRow("A/c no.", settings.account_number);
    bankRow("IFSC", settings.ifsc);
    bankRow("Bank", [settings.bank_name, settings.branch_name].filter(Boolean).join(", ") || null);
    bankRow("UPI", settings.upi_id);

    if (settings.upi_qr_url) {
        try {
            const qr = await imageToDataUrl(settings.upi_qr_url, "image/png");
            // ~19 mm: compact but still scans reliably from a phone or printout.
            const s = 19;
            const qx = M + payW - s - 7;
            const qy = footY + 7;
            card(qx - 1.2, qy - 1.2, s + 2.4, s + 2.4, C.surface, 2.5);
            doc.addImage(qr.data, "PNG", qx, qy, s, s);
            f("normal", 6);
            txt(C.onSurfaceVariant);
            doc.text("Scan to pay", qx + s / 2, qy + s + 4.2, { align: "center" });
        } catch {
            /* no qr */
        }
    }

    // signatory (right) — minimal: no card, just name, optional seal, line
    let seal: { data: string; w: number; h: number } | null = null;
    if (showStamps && settings.signature_url) {
        try {
            seal = await imageToDataUrl(settings.signature_url, "image/jpeg");
        } catch {
            seal = null;
        }
    }
    f("normal", 7.4);
    txt(C.onSurfaceVariant);
    doc.text(`For ${company}`, rX, footY + 5, { align: "right" });
    const lineY = footY + payH - 8;
    if (seal) {
        const sh = 14;
        const sw = sh * (seal.w / seal.h);
        doc.addImage(seal.data, "JPEG", rX - sw - 2, lineY - sh - 1.5, sw, sh);
    }
    draw(C.outlineVariant);
    doc.setLineWidth(0.25);
    doc.line(rX - 46, lineY, rX, lineY);
    f("normal", 6.8);
    txt(C.onSurfaceVariant);
    doc.text("Authorised signatory", rX, lineY + 3.8, { align: "right" });
    f("normal", 6.2);
    txt(C.outline);
    doc.text("Computer-generated invoice — no signature required", rX, lineY + 7.4, { align: "right" });

    let contentBottom = footY + payH;

    /* ---- terms ---- */
    if (settings.terms_conditions) {
        let ty = contentBottom + 8;
        label("Terms & conditions", M, ty);
        ty += 4.5;
        f("normal", 7.2);
        txt(C.onSurfaceVariant);
        (doc.splitTextToSize(settings.terms_conditions, CW) as string[]).forEach((l) => {
            if (ty > H - 22) return;
            doc.text(l.trim(), M, ty);
            ty += 3.6;
        });
        contentBottom = ty;
    }

    /* ============================================================
       7 · WATERMARK (draft / cancelled) + FOOTER on every page
       ============================================================ */
    if (invoice.status === "cancelled" || invoice.status === "draft") {
        const cancelled = invoice.status === "cancelled";
        doc.setPage(1);
        alpha(cancelled ? 0.13 : 0.1, () => {
            f("bold", cancelled ? 54 : 64);
            txt(cancelled ? C.error : C.outline);
            doc.text(cancelled ? "CANCELLED" : "DRAFT", W / 2, H / 2 + 10, { align: "center", angle: 22 });
        });
    }

    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        const fy = H - 10;
        draw(C.outlineVariant);
        doc.setLineWidth(0.2);
        doc.line(M, fy - 5, rX, fy - 5);
        f("bold", 7.4);
        txt(P.primary);
        doc.text("Thank you for your business", M, fy);
        f("normal", 6.6);
        txt(C.outline);
        doc.text(
            pages > 1 ? `Page ${p} of ${pages}` : "",
            rX,
            fy,
            { align: "right" }
        );
    }
    void contentBottom;

    return doc;
}
