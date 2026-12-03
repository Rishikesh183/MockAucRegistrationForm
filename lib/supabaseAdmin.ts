// SERVER ONLY. Uses the service_role key, which bypasses every security rule.
// Import this only from server components, server actions and route handlers
// (app/admin/**). The key has no NEXT_PUBLIC_ prefix, so Next.js never sends
// it to the browser.
import { createClient } from "@supabase/supabase-js";
import { getSupabaseUrl } from "./supabaseUrl";

export function getSupabaseAdmin() {
  const url = getSupabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (see .env.example)"
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface Participant {
  id: number | string;
  name: string;
  email: string;
  phone: string;
  spot_id: number | null;
  created_at?: string | null;
  platform?: string | null;
  platform_other?: string | null;
  handle?: string | null;
}
