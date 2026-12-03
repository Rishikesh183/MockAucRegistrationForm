// The Supabase "Project URL" is just https://<ref>.supabase.co. People often paste
// the REST endpoint instead (…/rest/v1/), which makes supabase-js call
// /rest/v1//rest/v1/... and every query fails with PGRST125. Strip it here.
// (process.env.NEXT_PUBLIC_SUPABASE_URL must stay written out literally so
// Next.js can inline it into the browser bundle.)
export function getSupabaseUrl(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw) return undefined;
  return raw.replace(/\/+$/, "").replace(/\/(rest|auth|realtime|storage)\/v\d+$/i, "");
}
