import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Authenticated Supabase client for server-only code (cron routes,
 * retainer generation). RLS denies `anon`, so background jobs must
 * sign in too — they reuse the same server-only credentials as
 * /api/auth/login. No service-role key involved.
 *
 * The signed-in client is cached until shortly before its JWT expires.
 */
let cached: { client: SupabaseClient; expiresAt: number } | null = null;

export async function getServerSupabase(): Promise<SupabaseClient> {
    const now = Date.now();
    if (cached && cached.expiresAt > now + 60_000) {
        return cached.client;
    }

    const email = process.env.SUPABASE_AUTH_EMAIL;
    const password = process.env.SUPABASE_AUTH_PASSWORD;
    if (!email || !password) {
        throw new Error("SUPABASE_AUTH_EMAIL / SUPABASE_AUTH_PASSWORD are not set");
    }

    const client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } }
    );

    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
        throw new Error(`Server Supabase auth failed: ${error?.message ?? "no session"}`);
    }

    cached = {
        client,
        expiresAt: now + (data.session.expires_in ?? 3600) * 1000,
    };
    return client;
}
