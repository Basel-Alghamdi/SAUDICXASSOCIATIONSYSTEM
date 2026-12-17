import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let client: SupabaseClient | undefined;

/** Service-role client. Server-only; bypasses RLS. Use after an explicit permission check. */
export function adminDb(): SupabaseClient {
  if (!client) {
    const url = env.supabaseUrl();
    const key = env.supabaseServiceRoleKey();
    if (!url || !key) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
