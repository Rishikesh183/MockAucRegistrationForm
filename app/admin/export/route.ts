import { isAdmin } from "@/lib/adminAuth";
import { getSupabaseAdmin, type Participant } from "@/lib/supabaseAdmin";
import { platformLabel } from "@/lib/participant";
import type { Spot } from "@/lib/spots";

// Quote every cell; prefix cells that start with = + - @ so Excel/Sheets
// don't run them as formulas (someone could register with the name "=HYPERLINK(...)").
function csvCell(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET() {
  if (!(await isAdmin())) {
    return new Response("Unauthorized", { status: 401 });
  }

  const db = getSupabaseAdmin();
  const [spotsRes, participantsRes] = await Promise.all([
    db.from("auction_spots").select("*"),
    db.from("participants").select("*").order("created_at", { ascending: true }),
  ]);
  if (spotsRes.error || participantsRes.error) {
    return new Response("Failed to load data", { status: 500 });
  }

  const spots = new Map((spotsRes.data as Spot[]).map((s) => [s.id, s]));
  const rows = (participantsRes.data as Participant[]).map((p) => {
    const s = p.spot_id != null ? spots.get(p.spot_id) : undefined;
    return [
      p.name,
      p.email,
      p.phone,
      platformLabel(p.platform ?? null, p.platform_other ?? null),
      p.handle ?? "",
      s?.team_name ?? "",
      s?.spot_number ?? "",
      p.created_at ?? "",
    ];
  });

  const csv = [["Name", "Email", "Phone", "Came from", "Handle", "Team", "Spot", "Registered at (UTC)"], ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");

  const date = new Date().toISOString().slice(0, 10);
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="auction-registrations-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
