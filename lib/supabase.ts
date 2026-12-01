import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createDemoClient } from "@/lib/demo/client";

/** Demo mode: fictional data in memory, no Supabase project needed. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

export const supabase: SupabaseClient = DEMO
    ? (createDemoClient() as unknown as SupabaseClient)
    : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      });
