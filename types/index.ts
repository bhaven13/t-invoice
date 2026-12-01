/** Database row shapes (public schema). Keep in sync with supabase/migrations. */

export interface Client {
    id: string;
    created_at: string;
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    gst_number: string | null;
    pan_number: string | null;
    website: string | null;
    state_code: string | null;
    archived: boolean;
}

export interface Service {
    id: string;
    created_at: string;
    name: string;
    description: string | null;
    rate: number;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "cancelled";

export interface Invoice {
    id: string;
    created_at: string;
    invoice_number: string;
    date: string;
    due_date: string | null;
    client_id: string;
    subtotal: number;
    gst_total: number;
    grand_total: number;
    amount_paid: number;
    paid_at: string | null;
    status: InvoiceStatus;
    type: "one-time" | "retainer";
    payment_terms?: string | null;
    gst_type?: "cgst_sgst" | "igst";
    gst_rate?: number | null;
    retainer_id?: string | null;
    cancelled_at?: string | null;
    cancel_reason?: string | null;
    settings_snapshot?: Settings | null;
    client?: Client;
    items?: InvoiceItem[];
    payments?: Payment[];
}

export interface InvoiceItem {
    id: string;
    invoice_id: string;
    service_name: string;
    quantity: number;
    rate: number;
    amount: number;
}

export interface Payment {
    id: string;
    created_at: string;
    invoice_id: string;
    date: string;
    amount: number;
    method: string | null;
    reference: string | null;
    note: string | null;
}

export interface Retainer {
    id: string;
    created_at: string;
    client_id: string;
    name: string;
    amount: number;
    start_date: string;
    end_date: string | null;
    is_active: boolean;
    next_invoice_date: string | null;
    generation_day: number | null;
    client?: Client;
}

export interface Settings {
    id: string;
    company_name: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    website: string | null;
    address: string | null;
    bank_name: string | null;
    account_name: string | null;
    account_number: string | null;
    ifsc: string | null;
    branch_name: string | null;
    upi_id: string | null;
    upi_qr_url: string | null;
    logo_url: string | null;
    /** Seal / signature image shown above "Authorised Signatory". */
    signature_url: string | null;
    gst_enabled: boolean;
    gst_rate: number | null;
    state_code: string | null;
    gst_number: string | null;
    pan_number: string | null;
    hsn_code: string | null;
    terms_conditions: string | null;
    show_stamps?: boolean | null;
    default_payment_terms?: string | null;
    /** Invoice PDF look — see lib/domain/invoice-style.ts */
    invoice_style?: { template?: string; accent?: string } | null;
    invoice_prefix?: string | null;
    invoice_include_fy?: boolean | null;
    invoice_number_padding?: number | null;
    invoice_next_number?: number | null;
}

export const EXPENSE_CATEGORIES = ["Software", "Hosting", "Freelancers", "Salary", "Office", "Marketing", "Hardware", "Other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
    id: string;
    created_at: string;
    date: string;
    category: ExpenseCategory;
    description: string | null;
    amount: number;
    payment_method: string | null;
}
