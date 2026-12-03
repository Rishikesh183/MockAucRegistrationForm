// SERVER ONLY. Password login for /admin, kept in a signed, httpOnly cookie.
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "admin_session";
const SESSION_SECONDS = 60 * 60 * 12; // 12 hours

// The signing key mixes the service_role key (long and random) with the admin
// password, so a leaked cookie can't be used to guess the password, and
// changing ADMIN_PASSWORD logs every admin out.
function signingKey(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!password || !serviceKey) return null;
  return `${serviceKey}:${password}`;
}

function sign(value: string, key: string): string {
  return createHmac("sha256", key).update(value).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  // Hash first so both buffers have the same length (timingSafeEqual requires it).
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function isAdminConfigured(): boolean {
  return signingKey() !== null && !!process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function checkPassword(input: string): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  return safeEqual(input, password);
}

export async function startAdminSession(): Promise<void> {
  const key = signingKey();
  if (!key) throw new Error("Admin is not configured");
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  const store = await cookies();
  store.set(COOKIE_NAME, `${expires}.${sign(expires, key)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: SESSION_SECONDS,
  });
}

export async function endAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete({ name: COOKIE_NAME, path: "/admin" });
}

export async function isAdmin(): Promise<boolean> {
  const key = signingKey();
  if (!key) return false;
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return false;
  const [expires, signature] = token.split(".");
  if (!expires || !signature) return false;
  if (!safeEqual(signature, sign(expires, key))) return false;
  return Number(expires) > Date.now() / 1000;
}

/** Throws unless the request comes from a logged-in admin. Use in every server action. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}
