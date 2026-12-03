import { getSupabaseUrl } from "./supabaseUrl";
import { normalizeHandle, type ParticipantInput } from "./participant";
import { supabase } from "./supabase";

export interface Spot {
  id: number;
  team_name: string;
  spot_number: number;
  is_taken: boolean;
  held_until: string | null;
}

export type BookingError =
  | "SPOT_UNAVAILABLE"
  | "ALREADY_REGISTERED"
  | "INVALID_INPUT"
  | "UNKNOWN";

export const BOOKING_ERROR_MESSAGES: Record<BookingError, string> = {
  SPOT_UNAVAILABLE: "Someone else just grabbed this spot. Please pick another one.",
  ALREADY_REGISTERED: "This email or phone number is already registered.",
  INVALID_INPUT: "Please check your details (name, email, phone, platform and handle).",
  UNKNOWN: "Something went wrong. Please try again.",
};

function toBookingError(message: string | undefined): BookingError {
  for (const code of ["SPOT_UNAVAILABLE", "ALREADY_REGISTERED", "INVALID_INPUT"] as const) {
    if (message?.includes(code)) return code;
  }
  return "UNKNOWN";
}

// One random id per page load. It identifies this browser tab's hold and is
// never shown to other users, so nobody else can confirm or release it.
let sessionId: string | null = null;

export function getSessionId(): string {
  if (!sessionId) {
    if (typeof crypto.randomUUID === "function") {
      sessionId = crypto.randomUUID();
    } else {
      // crypto.randomUUID needs HTTPS; this fallback covers plain-HTTP LAN testing.
      const b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
      sessionId = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    }
  }
  return sessionId;
}

// Difference between the database clock and this device's clock, so a phone
// with a wrong clock still grays out / frees seats at the right moment.
let clockOffsetMs = 0;

export async function syncServerClock(): Promise<void> {
  const sent = Date.now();
  const { data, error } = await supabase.rpc("server_time");
  if (error || !data) return;
  const received = Date.now();
  clockOffsetMs = new Date(data as string).getTime() - (sent + received) / 2;
}

export function serverNow(): number {
  return Date.now() + clockOffsetMs;
}

export function isHeld(spot: Spot, now: number): boolean {
  return spot.held_until !== null && new Date(spot.held_until).getTime() > now;
}

export async function holdSpot(
  spotId: number
): Promise<{ ok: true; until: number } | { ok: false; code: BookingError }> {
  const { data, error } = await supabase.rpc("hold_spot", {
    p_spot_id: spotId,
    p_session: getSessionId(),
  });
  if (error || !data) return { ok: false, code: toBookingError(error?.message) };
  return { ok: true, until: new Date(data as string).getTime() };
}

export async function releaseHold(): Promise<void> {
  await supabase.rpc("release_spot", { p_session: getSessionId() });
}

// Used when the tab is closing: a keepalive request survives the page unloading,
// a normal supabase-js call would be cancelled. If it still fails, the hold
// simply expires after 5 minutes.
export function releaseHoldOnExit(): void {
  const url = getSupabaseUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  fetch(`${url}/rest/v1/rpc/release_spot`, {
    method: "POST",
    keepalive: true,
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ p_session: getSessionId() }),
  }).catch(() => {});
}

export async function confirmBooking(
  input: ParticipantInput & { spotId: number }
): Promise<{ ok: true } | { ok: false; code: BookingError }> {
  const { error } = await supabase.rpc("confirm_booking", {
    p_spot_id: input.spotId,
    p_session: getSessionId(),
    p_name: input.name,
    p_email: input.email,
    p_phone: input.phone,
    p_platform: input.platform,
    p_platform_other: input.platform === "Other" ? input.platformOther : null,
    p_handle: normalizeHandle(input.handle),
  });
  if (error) return { ok: false, code: toBookingError(error.message) };
  return { ok: true };
}
