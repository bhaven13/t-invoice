/**
 * Invoice PDF look — chosen in Settings → Invoice design, stored as one JSON
 * value (settings.invoice_style) so new options never need a database change.
 */

export type TemplateId = "expressive" | "minimal" | "classic";
export type AccentId = "graphite" | "blue" | "green" | "teal" | "purple" | "maroon";

export interface InvoiceStyle {
    template: TemplateId;
    accent: AccentId;
}

export const DEFAULT_STYLE: InvoiceStyle = { template: "expressive", accent: "blue" };

export const TEMPLATES: { id: TemplateId; name: string; description: string }[] = [
    { id: "expressive", name: "Expressive", description: "Tinted header card, rounded table, bold total" },
    { id: "minimal", name: "Minimal", description: "White page, thin lines, colour only on key figures" },
    { id: "classic", name: "Classic", description: "Solid colour header band and table header" },
];

export interface Palette {
    /** Strong accent: chips, total, rules. */
    primary: string;
    onPrimary: string;
    /** Soft tint for cards / table header. */
    container: string;
    onContainer: string;
    /** Barely-there wash. */
    wash: string;
}

export const ACCENTS: Record<AccentId, { name: string } & Palette> = {
    graphite: { name: "Graphite", primary: "#1f1f1f", onPrimary: "#ffffff", container: "#ececee", onContainer: "#1f1f1f", wash: "#f6f6f7" },
    blue: { name: "Blue", primary: "#0b57d0", onPrimary: "#ffffff", container: "#d3e3fd", onContainer: "#041e49", wash: "#f0f5fe" },
    green: { name: "Green", primary: "#146c2e", onPrimary: "#ffffff", container: "#d3f0dc", onContainer: "#072711", wash: "#f1f9f3" },
    teal: { name: "Teal", primary: "#00677d", onPrimary: "#ffffff", container: "#cfeef5", onContainer: "#001f26", wash: "#eff8fa" },
    purple: { name: "Purple", primary: "#6750a4", onPrimary: "#ffffff", container: "#e9ddff", onContainer: "#22005d", wash: "#f6f2fd" },
    maroon: { name: "Maroon", primary: "#8c1d18", onPrimary: "#ffffff", container: "#f9dedc", onContainer: "#410e0b", wash: "#fcf2f1" },
};

/** Read a stored style safely (unknown / missing values fall back to defaults). */
export function resolveStyle(raw: unknown): InvoiceStyle {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<InvoiceStyle>;
    return {
        template: TEMPLATES.some((t) => t.id === r.template) ? (r.template as TemplateId) : DEFAULT_STYLE.template,
        accent: r.accent && r.accent in ACCENTS ? r.accent : DEFAULT_STYLE.accent,
    };
}
