/**
 * Demo data: a fictional design & tech studio and its clients.
 * All names, numbers and IDs are made up. Dates are relative to today so
 * the demo always looks current.
 */
type Row = Record<string, unknown>;
export type DemoDb = Record<string, Row[]> & {
    clients: Row[];
    services: Row[];
    invoices: Row[];
    invoice_items: Row[];
    payments: Row[];
    retainers: Row[];
    expenses: Row[];
    settings: Row[];
};

const HOME_STATE = "29"; // Karnataka
const GST = 18;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - n);
    return d;
};
const addDays = (d: Date, n: number) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
};
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function buildDemoData(): DemoDb {
    let seq = 0;
    // Valid-looking, stable UUIDs (the label is just for readability here).
    const id = (label: string) => `${String(++seq).padStart(8, "0")}-0000-4000-8000-${label.length.toString().padStart(12, "0")}`;

    const settings: Row = {
        id: "00000000-0000-4000-8000-000000000001",
        company_name: "Pixel & Pine Studio",
        contact_email: "hello@pixelandpine.example",
        contact_phone: "+91 80000 00000",
        website: "pixelandpine.example",
        address: "2nd Floor, 14 Lavelle Road\nBengaluru, Karnataka 560001",
        bank_name: "Example Bank",
        account_name: "Pixel & Pine Studio",
        account_number: "000000000000",
        ifsc: "EXMP0000001",
        branch_name: "MG Road",
        upi_id: "pixelandpine@exampleupi",
        upi_qr_url: null,
        logo_url: "/demo/logo.svg",
        signature_url: null,
        gst_enabled: true,
        gst_rate: GST,
        state_code: HOME_STATE,
        gst_number: "29AAAAA0000A1Z5",
        pan_number: "AAAAA0000A",
        hsn_code: "998314",
        terms_conditions: "Payment due within 15 days of the invoice date.\nPlease quote the invoice number with your payment.",
        show_stamps: false,
        default_payment_terms: "Net 15",
        invoice_style: { template: "expressive", accent: "blue" },
        invoice_prefix: "PP-",
        invoice_include_fy: true,
        invoice_number_padding: 3,
        invoice_next_number: 1,
    };

    const client = (name: string, state: string, gst: string | null, contact: string, email: string): Row => ({
        id: id("c0000001"),
        created_at: daysAgo(200).toISOString(),
        name,
        contact_person: contact,
        phone: "+91 90000 00000",
        email,
        address: null,
        gst_number: gst,
        pan_number: gst ? gst.slice(2, 12) : null,
        website: null,
        state_code: state,
        archived: false,
    });
    const clients = [
        client("Bluefin Foods Pvt Ltd", "27", "27AABCB1234C1Z1", "Ananya Rao", "accounts@bluefin.example"),
        client("Kavya Organics", "29", "29AACCK5678D1Z2", "Kavya Menon", "kavya@kavyaorganics.example"),
        client("Monsoon Travel Co.", "32", "32AADCM9012E1Z3", "Joseph Mathew", "finance@monsoontravel.example"),
        client("Orbit Fintech LLP", "07", "07AAFFO3456F1Z4", "Rohan Gupta", "ap@orbitfintech.example"),
        client("Saffron Homes", "24", "24AAGCS7890G1Z5", "Meera Shah", "meera@saffronhomes.example"),
        client("Tidewater Clinics", "29", null, "Dr. Arjun Iyer", "admin@tidewater.example"),
    ];
    const [bluefin, kavya, monsoon, orbit, saffron, tidewater] = clients;

    const services = [
        ["Website design & development", 85000],
        ["UI/UX design sprint", 60000],
        ["Brand identity system", 45000],
        ["Social media management (monthly)", 30000],
        ["SEO retainer (monthly)", 25000],
        ["Product photography (per day)", 18000],
        ["Landing page", 22000],
        ["Maintenance & hosting (monthly)", 8000],
    ].map(([name, rate]) => ({ id: id("s0000001"), created_at: daysAgo(300).toISOString(), name, description: null, rate }));

    const retainers: Row[] = [
        { id: id("r0000001"), created_at: daysAgo(180).toISOString(), client_id: kavya.id, name: "Social media management", amount: 30000, start_date: ymd(daysAgo(180)), end_date: null, is_active: true, next_invoice_date: ymd(addDays(daysAgo(0), 12)), generation_day: 1 },
        { id: id("r0000001"), created_at: daysAgo(150).toISOString(), client_id: orbit.id, name: "SEO retainer", amount: 25000, start_date: ymd(daysAgo(150)), end_date: null, is_active: true, next_invoice_date: ymd(addDays(daysAgo(0), 12)), generation_day: 1 },
    ];

    const invoices: Row[] = [];
    const invoice_items: Row[] = [];
    const payments: Row[] = [];
    const counters = new Map<string, number>();

    const head = (d: Date) => {
        const fy = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
        return `PP-${String(fy % 100).padStart(2, "0")}-${String((fy + 1) % 100).padStart(2, "0")}/`;
    };

    function invoice(c: Row, ago: number, lines: [string, number, number][], opts: { paid?: number | "full"; paidAgo?: number; status?: "draft" | "cancelled"; retainer?: Row; terms?: number } = {}) {
        const date = daysAgo(ago);
        const h = head(date);
        const n = (counters.get(h) ?? 0) + 1;
        counters.set(h, n);
        const subtotal = round2(lines.reduce((s, [, q, r]) => s + q * r, 0));
        const gst = round2((subtotal * GST) / 100);
        const total = round2(subtotal + gst);
        const inv: Row = {
            id: id("i0000001"),
            created_at: date.toISOString(),
            invoice_number: opts.status === "draft" ? `DRAFT-${n}` : h + String(n).padStart(3, "0"),
            date: ymd(date),
            due_date: ymd(addDays(date, opts.terms ?? 15)),
            client_id: c.id,
            retainer_id: opts.retainer?.id ?? null,
            subtotal,
            gst_total: gst,
            grand_total: total,
            amount_paid: 0,
            paid_at: null,
            status: opts.status ?? "sent",
            type: opts.retainer ? "retainer" : "one-time",
            payment_terms: `Net ${opts.terms ?? 15}`,
            gst_type: c.state_code === HOME_STATE ? "cgst_sgst" : "igst",
            gst_rate: GST,
            settings_snapshot: null,
            cancelled_at: opts.status === "cancelled" ? date.toISOString() : null,
            cancel_reason: opts.status === "cancelled" ? "Scope changed — re-issued" : null,
        };
        invoices.push(inv);
        for (const [service_name, quantity, rate] of lines) {
            invoice_items.push({ id: id("l0000001"), invoice_id: inv.id, service_name, quantity, rate, amount: round2(quantity * rate) });
        }
        if (opts.paid) {
            const amount = opts.paid === "full" ? total : opts.paid;
            const pd = ymd(daysAgo(opts.paidAgo ?? Math.max(ago - 8, 0)));
            payments.push({ id: id("p0000001"), created_at: new Date().toISOString(), invoice_id: inv.id, date: pd, amount, method: amount === total ? "Bank transfer" : "UPI", reference: `UTR${String(100000 + seq)}`, note: null });
            inv.amount_paid = amount;
            if (amount >= total) {
                inv.status = "paid";
                inv.paid_at = pd;
            }
        }
        return inv;
    }

    // Older, settled work
    invoice(bluefin, 170, [["Website design & development", 1, 85000], ["Product photography (per day)", 2, 18000]], { paid: "full" });
    invoice(saffron, 150, [["Brand identity system", 1, 45000]], { paid: "full" });
    for (const ago of [150, 120, 90, 60, 30]) {
        invoice(kavya, ago, [["Social media management (monthly)", 1, 30000]], { paid: "full", retainer: retainers[0] });
        if (ago <= 120) invoice(orbit, ago - 1, [["SEO retainer (monthly)", 1, 25000]], { paid: "full", retainer: retainers[1] });
    }
    invoice(monsoon, 110, [["UI/UX design sprint", 1, 60000], ["Landing page", 2, 22000]], { paid: "full" });
    invoice(tidewater, 95, [["Website design & development", 1, 85000]], { paid: "full" });
    invoice(bluefin, 80, [["Landing page", 1, 22000]], { status: "cancelled" });
    invoice(bluefin, 78, [["Landing page", 1, 24000], ["Maintenance & hosting (monthly)", 3, 8000]], { paid: "full" });

    // Recent: a mix that needs attention
    invoice(saffron, 52, [["UI/UX design sprint", 1, 60000]], { paid: 30000, paidAgo: 40 });        // part-paid, overdue
    invoice(monsoon, 38, [["Social media management (monthly)", 1, 30000], ["Product photography (per day)", 1, 18000]]); // overdue
    invoice(tidewater, 21, [["Maintenance & hosting (monthly)", 6, 8000]], { paid: "full", paidAgo: 9 });
    invoice(bluefin, 10, [["Website design & development", 1, 95000]]);                              // due soon
    invoice(kavya, 0, [["Social media management (monthly)", 1, 30000]], { retainer: retainers[0] }); // just issued
    invoice(orbit, 4, [["SEO retainer (monthly)", 1, 25000], ["Landing page", 1, 22000]]);
    invoice(saffron, 2, [["Brand identity system", 1, 45000], ["Product photography (per day)", 1, 18000]], { status: "draft" });

    const seqNow = Math.max(...[...counters.values()]);
    settings.invoice_next_number = seqNow + 1;

    const expense = (ago: number, category: string, description: string, amount: number, payment_method = "Card") => ({
        id: id("e0000001"),
        created_at: daysAgo(ago).toISOString(),
        date: ymd(daysAgo(ago)),
        category,
        description,
        amount,
        payment_method,
    });
    const expenses: Row[] = [];
    // Keep this month's expenses inside this month, whatever today's date is.
    const inMonth = (ago: number) => Math.min(ago, new Date().getDate() - 1);
    for (const m of [0, 30, 60, 90, 120]) {
        const at = (d: number) => (m === 0 ? inMonth(d) : m + d);
        expenses.push(
            expense(at(1), "Software", "Design & collaboration tools", 6400),
            expense(at(3), "Hosting", "Cloud hosting", 3200),
            expense(at(5), "Office", "Co-working desks", 18000, "Bank transfer"),
            expense(at(9), "Freelancers", "Illustration contractor", 15000, "UPI")
        );
    }
    expenses.push(expense(inMonth(2), "Marketing", "Portfolio ads", 7500), expense(18, "Hardware", "Camera lens", 42000));

    return { clients, services, invoices, invoice_items, payments, retainers, expenses, settings: [settings] };
}
