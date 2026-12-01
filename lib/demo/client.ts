/**
 * Demo mode (NEXT_PUBLIC_DEMO_MODE=1): a tiny in-memory stand-in for the
 * Supabase client, with a fictional agency's data. Everything works — create
 * invoices, record payments, change settings — and resets on reload.
 * Only the query shapes this app uses are implemented.
 */
import { buildDemoData, type DemoDb } from "./data";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code?: string; message: string } | null; count?: number | null };
type Filter = (r: Row) => boolean;

let db: DemoDb | null = null;
const getDb = () => (db ??= buildDemoData());

const uuid = () =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const singular = (t: string) => t.replace(/s$/, "");

/* ------------------------------------------------------------ projection -- */

function splitTop(s: string): string[] {
    const out: string[] = [];
    let depth = 0, cur = "";
    for (const ch of s) {
        if (ch === "(") depth++;
        if (ch === ")") depth--;
        if (ch === "," && depth === 0) {
            out.push(cur.trim());
            cur = "";
        } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
}

function project(table: string, row: Row, cols: string): Row {
    const out: Row = {};
    for (const part of splitTop(cols || "*")) {
        if (part === "*") {
            Object.assign(out, row);
            continue;
        }
        const m = part.match(/^(?:(\w+):)?(\w+)\(([\s\S]*)\)$/);
        if (!m) {
            out[part] = row[part];
            continue;
        }
        const [, alias, embed, inner] = m;
        const fk = `${singular(embed)}_id`;
        const rows = getDb()[embed] ?? [];
        if (fk in row) {
            const hit = rows.find((r) => r.id === row[fk]);
            out[alias ?? embed] = hit ? project(embed, hit, inner) : null;
        } else {
            const back = `${singular(table)}_id`;
            out[alias ?? embed] = rows.filter((r) => r[back] === row.id).map((r) => project(embed, r, inner));
        }
    }
    return out;
}

/* ---------------------------------------------------------- "triggers" -- */

function deriveStatus(inv: Row) {
    inv.amount_paid = round2(Number(inv.amount_paid ?? 0));
    if (inv.status === "overdue") inv.status = "sent";
    if (inv.status === "draft") inv.paid_at = null;
    if (inv.status === "draft" || inv.status === "cancelled") return;
    const total = Number(inv.grand_total);
    if (total > 0 && Number(inv.amount_paid) >= total - 0.005) inv.status = "paid";
    else {
        inv.status = "sent";
        inv.paid_at = null;
    }
}

function syncPayments(invoiceId: unknown) {
    const inv = getDb().invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    const pays = getDb().payments.filter((p) => p.invoice_id === invoiceId);
    inv.amount_paid = round2(pays.reduce((s, p) => s + Number(p.amount), 0));
    inv.paid_at = pays.length ? pays.map((p) => String(p.date)).sort().at(-1) : null;
    deriveStatus(inv);
}

function afterWrite(table: string, rows: Row[]) {
    if (table === "invoices") rows.forEach(deriveStatus);
    if (table === "payments") new Set(rows.map((r) => r.invoice_id)).forEach(syncPayments);
}

/* ---------------------------------------------------------------- query -- */

class Query implements PromiseLike<Result> {
    private op: "select" | "insert" | "update" | "delete" = "select";
    private cols = "*";
    private returning: string | null = null;
    private filters: Filter[] = [];
    private orders: { col: string; asc: boolean }[] = [];
    private max: number | null = null;
    private mode: "many" | "single" | "maybe" = "many";
    private payload: Row | Row[] | null = null;
    private headCount = false;

    constructor(private table: string) {}

    select(cols = "*", opts?: { count?: string; head?: boolean }) {
        if (this.op === "select") {
            this.cols = cols;
            this.headCount = !!opts?.head;
        } else this.returning = cols;
        return this;
    }
    insert(v: Row | Row[]) { this.op = "insert"; this.payload = v; return this; }
    upsert(v: Row | Row[]) { return this.insert(v); }
    update(v: Row) { this.op = "update"; this.payload = v; return this; }
    delete() { this.op = "delete"; return this; }

    eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
    neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
    gt(c: string, v: unknown) { this.filters.push((r) => String(r[c]) > String(v)); return this; }
    gte(c: string, v: unknown) { this.filters.push((r) => String(r[c]) >= String(v)); return this; }
    lt(c: string, v: unknown) { this.filters.push((r) => String(r[c]) < String(v)); return this; }
    lte(c: string, v: unknown) { this.filters.push((r) => String(r[c]) <= String(v)); return this; }
    in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
    order(col: string, o?: { ascending?: boolean }) { this.orders.push({ col, asc: o?.ascending !== false }); return this; }
    limit(n: number) { this.max = n; return this; }
    single() { this.mode = "single"; return this; }
    maybeSingle() { this.mode = "maybe"; return this; }

    then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
        return Promise.resolve()
            .then(() => this.run())
            .then(ok, bad);
    }

    private match = (r: Row) => this.filters.every((f) => f(r));

    private run(): Result {
        const store = (getDb()[this.table] ??= []);
        let rows: Row[];

        if (this.op === "insert") {
            const list = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
            rows = list.map((v) => ({ id: uuid(), created_at: new Date().toISOString(), ...defaults(this.table), ...structuredClone(v) }));
            store.push(...rows);
            afterWrite(this.table, rows);
        } else if (this.op === "update") {
            rows = store.filter(this.match);
            rows.forEach((r) => Object.assign(r, structuredClone(this.payload)));
            afterWrite(this.table, rows);
        } else if (this.op === "delete") {
            rows = store.filter(this.match);
            const ids = new Set(rows.map((r) => r.id));
            getDb()[this.table] = store.filter((r) => !ids.has(r.id));
            if (this.table === "invoices") {
                getDb().invoice_items = getDb().invoice_items.filter((r) => !ids.has(r.invoice_id));
                getDb().payments = getDb().payments.filter((r) => !ids.has(r.invoice_id));
            }
            afterWrite(this.table, rows);
        } else {
            rows = store.filter(this.match);
        }

        if (this.op === "select") {
            for (const { col, asc } of [...this.orders].reverse()) {
                rows = [...rows].sort((a, b) => {
                    const x = a[col] as string | number, y = b[col] as string | number;
                    return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1);
                });
            }
            if (this.max !== null) rows = rows.slice(0, this.max);
            if (this.headCount) return { data: null, error: null, count: rows.length };
        } else if (this.returning === null) {
            return { data: null, error: null };
        }

        const cols = this.op === "select" ? this.cols : this.returning ?? "*";
        const data = rows.map((r) => structuredClone(project(this.table, r, cols)));
        if (this.mode === "single") {
            return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { code: "PGRST116", message: "Not found" } };
        }
        if (this.mode === "maybe") return { data: data[0] ?? null, error: null };
        return { data, error: null, count: data.length };
    }
}

function defaults(table: string): Row {
    if (table === "invoices") return { amount_paid: 0, paid_at: null, status: "draft", type: "one-time", retainer_id: null, cancelled_at: null, cancel_reason: null };
    if (table === "clients") return { archived: false, state_code: null };
    if (table === "retainers") return { is_active: true };
    return {};
}

/* ------------------------------------------------------------------ rpc -- */

function seriesHead(s: Row, date: string) {
    const prefix = (s.invoice_prefix as string) ?? "INV-";
    if (!s.invoice_include_fy) return prefix;
    const d = new Date(date);
    const fy = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    return `${prefix}${String(fy % 100).padStart(2, "0")}-${String((fy + 1) % 100).padStart(2, "0")}/`;
}

function seriesStatus(date: string) {
    const s = getDb().settings[0];
    const pad = Math.max(Number(s.invoice_number_padding ?? 3), 1);
    const head = seriesHead(s, date);
    const seqs = getDb()
        .invoices.map((i) => String(i.invoice_number))
        .filter((n) => n.startsWith(head) && /^\d+$/.test(n.slice(head.length)))
        .map((n) => ({ n, seq: Number(n.slice(head.length)) }));
    const last = seqs.sort((a, b) => b.seq - a.seq)[0];
    let n = Math.max(Number(s.invoice_next_number ?? 1), last ? last.seq + 1 : 1);
    const taken = new Set(getDb().invoices.map((i) => i.invoice_number));
    while (taken.has(head + String(n).padStart(pad, "0"))) n++;
    return { next: head + String(n).padStart(pad, "0"), next_seq: n, head, last: last?.n ?? null, last_seq: last?.seq ?? null, counter: s.invoice_next_number ?? 1, padding: pad };
}

async function rpc(name: string, args: Record<string, unknown>): Promise<Result> {
    if (name === "invoice_series_status") return { data: seriesStatus(String(args.p_date)), error: null };
    if (name === "create_invoice_with_items") {
        const inv = args.p_invoice as Row;
        const st = seriesStatus(String(inv.date));
        const number = (args.p_invoice_number as string)?.trim() || st.next;
        if (!args.p_invoice_number) getDb().settings[0].invoice_next_number = st.next_seq + 1;
        const { data } = await new Query("invoices").insert({ ...inv, invoice_number: number }).select("id").single();
        const id = (data as Row).id;
        const items = ((args.p_items as Row[]) ?? []).map((i) => ({ ...i, invoice_id: id }));
        if (items.length) await new Query("invoice_items").insert(items);
        return { data: id, error: null };
    }
    return { data: null, error: null };
}

/* -------------------------------------------------------------- the client -- */

const uploads = new Map<string, string>();
const session = { access_token: "demo", refresh_token: "demo", user: { id: "demo", email: "demo@example.com" } };

export function createDemoClient() {
    return {
        from: (table: string) => new Query(table),
        rpc,
        auth: {
            getSession: async () => ({ data: { session }, error: null }),
            onAuthStateChange: (cb: (e: string, s: typeof session) => void) => {
                setTimeout(() => cb("INITIAL_SESSION", session), 0);
                return { data: { subscription: { unsubscribe() {} } } };
            },
            signOut: async () => ({ error: null }),
            setSession: async () => ({ data: { session }, error: null }),
        },
        storage: {
            from: () => ({
                upload: async (path: string, file: Blob) => {
                    uploads.set(path, URL.createObjectURL(file));
                    return { data: { path }, error: null };
                },
                getPublicUrl: (path: string) => ({ data: { publicUrl: uploads.get(path) ?? "" } }),
            }),
        },
    };
}
