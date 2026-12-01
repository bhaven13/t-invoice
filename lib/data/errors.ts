/** Turn Supabase / Postgres / network errors into sentences a person can act on. */
export function friendlyError(e: unknown, fallback = "Something went wrong. Please try again."): string {
    if (!e) return fallback;
    const err = e as { code?: string; message?: string; details?: string };
    const msg = err?.message ?? (typeof e === "string" ? e : "");
    if (typeof navigator !== "undefined" && !navigator.onLine) return "You're offline — reconnect and try again.";
    switch (err?.code) {
        case "23505":
            if (/invoice_number/i.test(msg + (err.details ?? ""))) return "That invoice number is already used.";
            return "That already exists.";
        case "23503":
            return "This is still used elsewhere (for example by invoices), so it can't be removed.";
        case "23514":
            return "One of the values isn't allowed.";
        case "PGRST116":
            return "Not found — it may have been deleted.";
        case "42501":
            return "Not allowed. Lock and unlock the app to sign in again.";
    }
    if (/JWT|token|not authenticated/i.test(msg)) return "Your session expired. Lock and unlock the app to sign in again.";
    if (/Failed to fetch|NetworkError|network/i.test(msg)) return "Couldn't reach the server. Check your connection.";
    return msg && msg.length < 160 ? msg : fallback;
}
