import { createClient } from "@supabase/supabase-js";
import { getSupabaseUrl } from "./supabaseUrl";

// NEXT_PUBLIC_ values are baked into the bundle at BUILD time, so they must be
// set before `next build` (in .env.local locally, or in your host's env settings).
const url = getSupabaseUrl();
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. " +
      "Copy .env.example to .env.local and fill in your Supabase values, then rebuild."
  );
}

export const supabase = createClient(url, anonKey);
