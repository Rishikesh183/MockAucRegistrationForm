// Shared by the public form, the admin form and the admin server actions.
// The database (supabase/schema.sql → _check_participant) applies the same rules.

export const PLATFORMS = ["X", "Instagram", "WhatsApp", "Other"] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface ParticipantInput {
  name: string;
  email: string;
  phone: string;
  platform: string;
  platformOther: string;
  handle: string;
}

export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@+/, "");
}

export function handleRequired(platform: string): boolean {
  return platform !== "WhatsApp";
}

/** Field name → error message. Empty object means valid. */
export function validateParticipant(v: ParticipantInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = v.name.trim();
  const email = v.email.trim();
  const phone = v.phone.trim();
  const other = v.platformOther.trim();
  const handle = normalizeHandle(v.handle);

  if (!name) errors.name = "Name is required";
  else if (name.length > 100) errors.name = "Name is too long";

  if (!email) errors.email = "Email is required";
  else if (!/\S+@\S+\.\S+/.test(email) || email.length > 254) errors.email = "Email is invalid";

  if (!phone) errors.phone = "Phone number is required";
  else if (!/^\d{10}$/.test(phone)) errors.phone = "Phone number must be 10 digits";

  if (!(PLATFORMS as readonly string[]).includes(v.platform)) {
    errors.platform = "Tell us where you came from";
  } else if (v.platform === "Other" && !other) {
    errors.platformOther = "Please mention the platform";
  } else if (other.length > 50) {
    errors.platformOther = "Platform name is too long";
  }

  if (handleRequired(v.platform) && !handle) errors.handle = "Your handle is required";
  else if (handle.length > 100) errors.handle = "Handle is too long";

  return errors;
}

export function platformLabel(platform: string | null, other: string | null): string {
  if (!platform) return "—";
  if (platform === "Other") return other ? `Other (${other})` : "Other";
  return platform;
}

/** Profile link for X / Instagram handles; null when we can't build a safe one. */
export function handleUrl(platform: string | null, handle: string | null): string | null {
  if (!handle || !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
  if (platform === "X") return `https://x.com/${handle}`;
  if (platform === "Instagram") return `https://instagram.com/${handle}`;
  return null;
}
