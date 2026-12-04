import { normalizeHandle, type ParticipantInput } from "./participant";
import { supabase } from "./supabase";

export interface Spot {
  id: number;
  team_name: string;
  spot_number: number;
  is_taken: boolean;
  /** Admin froze it: nobody can pick it until the admin releases it. */
  is_frozen: boolean;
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

// One random id per browser tab. It identifies this tab's hold and is never
// shown to other users, so nobody else can confirm or release it. Kept in
// sessionStorage so a refresh keeps the hold; closing the tab forgets it (the
// seat then frees itself when its 5 minutes run out).
const SESSION_KEY = "auction-session-id";
let sessionId: string | null = null;

function readStoredSession(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null; // storage blocked (e.g. strict privacy mode)
  }
}

function storeSession(id: string): void {
  try {
    sessionStorage.setItem(SESSION_KEY, id);
  } catch {
    // fine: the hold just won't survive a refresh
  }
}

export function getSessionId(): string {
  if (!sessionId) sessionId = readStoredSession();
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
    storeSession(sessionId);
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

// After a refresh: is this tab still holding a seat? Returns the original
// expiry, so refreshing never buys extra time.
export async function getMyHold(): Promise<{ spot: Spot; until: number } | null> {
  const { data, error } = await supabase.rpc("my_hold", { p_session: getSessionId() });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) return null;
  const until = new Date(row.expires_at as string).getTime();
  return {
    spot: {
      id: Number(row.spot_id),
      team_name: row.team_name,
      spot_number: row.spot_number,
      is_taken: false,
      is_frozen: false,
      held_until: row.expires_at,
    },
    until,
  };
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
