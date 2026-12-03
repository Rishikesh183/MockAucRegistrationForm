"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  checkPassword,
  endAdminSession,
  isAdminConfigured,
  requireAdmin,
  startAdminSession,
} from "@/lib/adminAuth";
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

function spotIdFrom(formData: FormData): number {
  const id = Number(formData.get("spotId"));
  if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid spot id");
  return id;
}

export async function cancelBooking(formData: FormData): Promise<void> {
  await requireAdmin();
  const { error } = await getSupabaseAdmin().rpc("admin_cancel_booking", {
    p_spot_id: spotIdFrom(formData),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function releaseHold(formData: FormData): Promise<void> {
  await requireAdmin();
  const { error } = await getSupabaseAdmin().rpc("admin_release_hold", {
    p_spot_id: spotIdFrom(formData),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export async function resetAll(): Promise<void> {
  await requireAdmin();
  const { error } = await getSupabaseAdmin().rpc("admin_reset_all");
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
}

export interface AddParticipantState {
  ok: boolean;
  error: string | null;
  // Echoed back so the form can refill itself: React resets a form after its action runs.
  values: { name: string; email: string; phone: string; spotId: string };
}

const ADD_ERRORS: Record<string, string> = {
  SPOT_UNAVAILABLE: "That seat was just booked. Pick another one.",
  SPOT_HELD:
    "Someone is holding that seat on the form right now. Release the hold first, or pick another seat.",
  ALREADY_REGISTERED: "This email or phone number is already registered.",
  INVALID_INPUT: "Please check the name, email and 10-digit phone number.",
};

export async function addParticipant(
  _prev: AddParticipantState,
  formData: FormData
): Promise<AddParticipantState> {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const rawSpotId = String(formData.get("spotId") ?? "");
  const spotId = Number(rawSpotId);
  const values = { name, email, phone, spotId: rawSpotId };

  if (!Number.isInteger(spotId) || spotId <= 0) {
    return { ok: false, error: "Pick a seat.", values };
  }
  if (!name || name.length > 100 || !/\S+@\S+\.\S+/.test(email) || !/^\d{10}$/.test(phone)) {
    return { ok: false, error: ADD_ERRORS.INVALID_INPUT, values };
  }

  const { error } = await getSupabaseAdmin().rpc("admin_add_participant", {
    p_spot_id: spotId,
    p_name: name,
    p_email: email,
    p_phone: phone,
  });
  if (error) {
    const code = Object.keys(ADD_ERRORS).find((c) => error.message.includes(c));
    return {
      ok: false,
      error: code ? ADD_ERRORS[code] : "Something went wrong. Please try again.",
      values,
    };
  }

  revalidatePath("/admin");
  return { ok: true, error: null, values };
}
