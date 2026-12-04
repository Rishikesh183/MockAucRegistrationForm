"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  checkPassword,
  endAdminSession,
  isAdmin,
  isAdminConfigured,
  startAdminSession,
} from "@/lib/adminAuth";
import {
  normalizeHandle,
  validateParticipant,
  type ParticipantInput,
} from "@/lib/participant";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function login(formData: FormData): Promise<void> {
  if (!isAdminConfigured()) redirect("/admin");

  const password = String(formData.get("password") ?? "");
  if (!checkPassword(password)) {
    // Slow down password guessing.
    await new Promise((resolve) => setTimeout(resolve, 1000));
    redirect("/admin?error=1");
  }

  await startAdminSession();
  redirect("/admin");
}

export async function logout(): Promise<void> {
  await endAdminSession();
  redirect("/admin");
}

function spotIdFrom(formData: FormData): number | null {
  const id = Number(formData.get("spotId"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Runs an admin database function. Never throws: a thrown error in a server
// action shows up as a blank "Application error" page, so on failure we
// reload /admin with the real reason in a banner (and log it for Vercel).
async function runAdminRpc(fn: string, args?: Record<string, unknown>): Promise<void> {
  if (!(await isAdmin())) redirect("/admin");

  const { error } = await getSupabaseAdmin().rpc(fn, args);
  if (error) {
    console.error(`[admin] ${fn} failed:`, error);
    redirect(`/admin?notice=${encodeURIComponent(`${fn} failed: ${error.message}`)}`);
  }
  revalidatePath("/admin");
}

export async function cancelBooking(formData: FormData): Promise<void> {
  const spotId = spotIdFrom(formData);
  if (spotId) await runAdminRpc("admin_cancel_booking", { p_spot_id: spotId });
}

export async function releaseHold(formData: FormData): Promise<void> {
  const spotId = spotIdFrom(formData);
  if (spotId) await runAdminRpc("admin_release_hold", { p_spot_id: spotId });
}

export async function freezeSpot(formData: FormData): Promise<void> {
  const spotId = spotIdFrom(formData);
  if (spotId) await runAdminRpc("admin_set_frozen", { p_spot_id: spotId, p_frozen: true });
}

export async function unfreezeSpot(formData: FormData): Promise<void> {
  const spotId = spotIdFrom(formData);
  if (spotId) await runAdminRpc("admin_set_frozen", { p_spot_id: spotId, p_frozen: false });
}

export async function resetAll(): Promise<void> {
  await runAdminRpc("admin_reset_all");
}

type AddValues = ParticipantInput & { spotId: string };

export interface AddParticipantState {
  ok: boolean;
  error: string | null;
  // Echoed back so the form can refill itself: React resets a form after its action runs.
  values: AddValues;
}

const ADD_ERRORS: Record<string, string> = {
  SPOT_UNAVAILABLE: "That seat was just booked. Pick another one.",
  SPOT_HELD:
    "Someone is holding that seat on the form right now. Release the hold first, or pick another seat.",
  ALREADY_REGISTERED: "This email or phone number is already registered.",
  INVALID_INPUT: "Please check the details: name, email, 10-digit phone, platform and handle.",
};

export async function addParticipant(
  _prev: AddParticipantState,
  formData: FormData
): Promise<AddParticipantState> {
  const field = (key: string) => String(formData.get(key) ?? "").trim();
  const values: AddValues = {
    spotId: field("spotId"),
    name: field("name"),
    email: field("email"),
    phone: field("phone"),
    platform: field("platform"),
    platformOther: field("platformOther"),
    handle: field("handle"),
  };

  if (!(await isAdmin())) {
    return { ok: false, error: "Your admin session expired. Reload the page and log in again.", values };
  }

  const spotId = Number(values.spotId);
  if (!Number.isInteger(spotId) || spotId <= 0) {
    return { ok: false, error: "Pick a seat.", values };
  }
  const invalid = validateParticipant(values);
  if (Object.keys(invalid).length > 0) {
    return { ok: false, error: Object.values(invalid).join(". ") + ".", values };
  }

  const { error } = await getSupabaseAdmin().rpc("admin_add_participant", {
    p_spot_id: spotId,
    p_name: values.name,
    p_email: values.email,
    p_phone: values.phone,
    p_platform: values.platform,
    p_platform_other: values.platform === "Other" ? values.platformOther : null,
    p_handle: normalizeHandle(values.handle),
  });
  if (error) {
    const code = Object.keys(ADD_ERRORS).find((c) => error.message.includes(c));
    if (!code) console.error("[admin] admin_add_participant failed:", error);
    return {
      ok: false,
      // Admins are trusted: show the raw database error so problems can be fixed.
      error: code ? ADD_ERRORS[code] : `Database error: ${error.message}`,
      values,
    };
  }

  revalidatePath("/admin");
  return { ok: true, error: null, values };
}
