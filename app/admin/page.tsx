import type { Metadata } from "next";
import { isAdmin, isAdminConfigured } from "@/lib/adminAuth";
import { getSupabaseAdmin, type Participant } from "@/lib/supabaseAdmin";
import type { Spot } from "@/lib/spots";
import { handleUrl, platformLabel } from "@/lib/participant";
import { cancelBooking, login, logout, resetAll } from "./actions";
import { ConfirmButton, LiveRefresh } from "./AdminClient";
import { AddParticipantButton, SeatBoard, type BoardTeam } from "./SeatBoard";

export const metadata: Metadata = {
  title: "Admin · Mock Auction",
  robots: { index: false, follow: false },
};

// Always render per request: login state and seat data must never be cached.
export const dynamic = "force-dynamic";

const TIME_ZONE = "Asia/Kolkata";

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, "0")}`;
}

async function loadData() {
  const db = getSupabaseAdmin();
  const [spotsRes, participantsRes] = await Promise.all([
    db.from("auction_spots").select("*").order("id"),
    db.from("participants").select("*").order("created_at", { ascending: true }),
  ]);
  const failed = spotsRes.error ?? participantsRes.error;
  if (failed) {
    console.error("[admin] loading data failed:", failed);
    return { error: failed.message };
  }
  return {
    error: null,
    spots: (spotsRes.data ?? []) as Spot[],
    participants: (participantsRes.data ?? []) as Participant[],
    now: Date.now(),
  };
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  if (!isAdminConfigured()) {
    return (
      <Shell>
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md mx-auto">
          <h1 className="text-xl font-bold text-gray-800 mb-2">Admin not set up</h1>
          <p className="text-sm text-gray-600">
            Add <code className="bg-gray-100 px-1 rounded">SUPABASE_SERVICE_ROLE_KEY</code> and{" "}
            <code className="bg-gray-100 px-1 rounded">ADMIN_PASSWORD</code> to{" "}
            <code className="bg-gray-100 px-1 rounded">.env.local</code> (see .env.example), then
            restart the server.
          </p>
        </div>
      </Shell>
    );
  }

  if (!(await isAdmin())) {
    const { error } = await searchParams;
    return (
      <Shell>
        <form
          action={login}
          className="bg-white rounded-2xl shadow-xl overflow-hidden max-w-sm mx-auto"
        >
          <div className="bg-linear-to-r from-blue-600 to-indigo-600 px-8 py-6">
            <h1 className="text-2xl font-bold text-white text-center">Admin Login</h1>
          </div>
          <div className="p-8 space-y-4">
            <input
              type="password"
              name="password"
              required
              autoFocus
              autoComplete="current-password"
              placeholder="Admin password"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
            />
            {error && <p className="text-red-500 text-sm">Wrong password.</p>}
            <button
              type="submit"
              className="w-full bg-linear-to-r from-blue-600 to-indigo-600 text-white font-semibold py-3 rounded-lg hover:from-blue-700 hover:to-indigo-700"
            >
              Log in
            </button>
          </div>
        </form>
      </Shell>
    );
  }

  const { notice } = await searchParams;
  const data = await loadData();
  if (data.error !== null) {
    return (
      <Shell>
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <h1 className="text-xl font-bold text-red-700 mb-2">Couldn&apos;t load data</h1>
          <p className="text-sm text-gray-600 mb-3">Supabase returned:</p>
          <pre className="text-xs bg-gray-100 rounded p-3 whitespace-pre-wrap break-all mb-4">
            {data.error}
          </pre>
          <p className="text-sm text-gray-600 mb-4">
            Usually this means supabase/schema.sql hasn&apos;t been run (or re-run after an
            update), or SUPABASE_SERVICE_ROLE_KEY is wrong.
          </p>
          <div className="flex gap-2">
            <a href="/admin" className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold">
              Retry
            </a>
            <form action={logout}>
              <button type="submit" className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm font-semibold">
                Log out
              </button>
            </form>
          </div>
        </div>
      </Shell>
    );
  }
  const { spots, participants, now } = data;

  const participantBySpot = new Map<number, Participant>();
  for (const p of participants) if (p.spot_id != null) participantBySpot.set(p.spot_id, p);
  const spotById = new Map(spots.map((s) => [s.id, s]));

  const heldUntil = (s: Spot) => (s.held_until ? new Date(s.held_until).getTime() : 0);
  const isFrozen = (s: Spot) => !s.is_taken && !!s.is_frozen;
  const booked = spots.filter((s) => s.is_taken).length;
  const frozen = spots.filter(isFrozen).length;
  const held = spots.filter((s) => !s.is_taken && !isFrozen(s) && heldUntil(s) > now).length;
  const available = spots.length - booked - frozen - held;

  const teams: BoardTeam[] = [];
  for (const s of spots) {
    let group = teams.find((t) => t.team === s.team_name);
    if (!group) teams.push((group = { team: s.team_name, seats: [] }));
    const p = participantBySpot.get(s.id);
    const isHeld = !s.is_taken && !isFrozen(s) && heldUntil(s) > now;
    group.seats.push({
      id: s.id,
      team: s.team_name,
      number: s.spot_number,
      status: s.is_taken ? "booked" : isFrozen(s) ? "frozen" : isHeld ? "held" : "free",
      heldLeft: isHeld ? formatRemaining(heldUntil(s) - now) : null,
      participant: p
        ? {
            name: p.name,
            email: p.email,
            phone: p.phone,
            platform: platformLabel(p.platform ?? null, p.platform_other ?? null),
            handle: p.handle ?? null,
            handleUrl: handleUrl(p.platform ?? null, p.handle ?? null),
            registeredAt: formatTime(p.created_at),
          }
        : null,
    });
  }
  for (const t of teams) t.seats.sort((a, b) => a.number - b.number);

  return (
    <Shell wide>
      <LiveRefresh />

      {notice && (
        <div role="alert" className="mb-6 bg-red-50 border-l-4 border-red-400 p-4 rounded-r-lg text-sm text-red-800 flex justify-between gap-4">
          <span className="break-all">{notice}</span>
          <a href="/admin" className="font-semibold underline shrink-0">
            Dismiss
          </a>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Mock Auction · Admin</h1>
          <p className="text-sm text-gray-500">Updates live as people pick and book seats.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AddParticipantButton teams={teams} />
          <a
            href="/admin/export"
            className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Export CSV
          </a>
          <form action={logout}>
            <button
              type="submit"
              className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm font-semibold hover:bg-gray-900"
            >
              Log out
            </button>
          </form>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-8">
        <Stat label="Booked" value={booked} className="text-green-700" />
        <Stat label="On hold" value={held} className="text-amber-600" />
        <Stat label="Frozen" value={frozen} className="text-sky-700" />
        <Stat label="Available" value={available} className="text-blue-700" />
        <Stat label="Total seats" value={spots.length} className="text-gray-800" />
      </div>

      {/* Seat board */}
      <section className="bg-white rounded-2xl shadow-xl p-6 mb-8">
        <h2 className="text-lg font-bold text-gray-800 mb-1">Seats</h2>
        <p className="text-sm text-gray-500 mb-4">
          Click a booked seat for the participant&apos;s details. Free seats can be given to someone
          or frozen so nobody can pick them on the form until you release them.
        </p>
        <SeatBoard teams={teams} />
      </section>

      {/* Participants */}
      <section className="bg-white rounded-2xl shadow-xl p-6 mb-8">
        <h2 className="text-lg font-bold text-gray-800 mb-4">
          Registrations ({participants.length})
        </h2>
        {participants.length === 0 ? (
          <p className="text-sm text-gray-500">No registrations yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-4">#</th>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Phone</th>
                  <th className="py-2 pr-4">Came from</th>
                  <th className="py-2 pr-4">Handle</th>
                  <th className="py-2 pr-4">Team / Spot</th>
                  <th className="py-2 pr-4">Registered</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {participants.map((p, i) => {
                  const s = p.spot_id != null ? spotById.get(p.spot_id) : undefined;
                  return (
                    <tr key={String(p.id)} className="border-b last:border-0">
                      <td className="py-2 pr-4 text-gray-400">{i + 1}</td>
                      <td className="py-2 pr-4 font-medium text-gray-800">{p.name}</td>
                      <td className="py-2 pr-4 text-gray-600">{p.email}</td>
                      <td className="py-2 pr-4 text-gray-600">{p.phone}</td>
                      <td className="py-2 pr-4 text-gray-600">
                        {platformLabel(p.platform ?? null, p.platform_other ?? null)}
                      </td>
                      <td className="py-2 pr-4 text-gray-600">
                        {p.handle ? (
                          handleUrl(p.platform ?? null, p.handle) ? (
                            <a
                              href={handleUrl(p.platform ?? null, p.handle)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-700 underline"
                            >
                              @{p.handle}
                            </a>
                          ) : (
                            `@${p.handle}`
                          )
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2 pr-4 text-gray-600">
                        {s ? `${s.team_name} · Spot ${s.spot_number}` : "—"}
                      </td>
                      <td className="py-2 pr-4 text-gray-500">{formatTime(p.created_at)}</td>
                      <td className="py-2 text-right">
                        {p.spot_id != null && (
                          <form action={cancelBooking}>
                            <input type="hidden" name="spotId" value={p.spot_id} />
                            <ConfirmButton
                              message={`Cancel ${p.name}'s booking${s ? ` (${s.team_name} spot ${s.spot_number})` : ""}? The seat becomes free again.`}
                              className="text-red-600 hover:text-red-800 text-xs font-semibold"
                            >
                              Cancel
                            </ConfirmButton>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Seats marked taken with nobody attached (left over from the old, non-atomic code). */}
        {spots.some((s) => s.is_taken && !participantBySpot.has(s.id)) && (
          <div className="mt-6 border-t pt-4">
            <h3 className="text-sm font-bold text-gray-700 mb-2">
              Booked seats without a registration
            </h3>
            <div className="flex flex-wrap gap-2">
              {spots
                .filter((s) => s.is_taken && !participantBySpot.has(s.id))
                .map((s) => (
                  <form
                    key={s.id}
                    action={cancelBooking}
                    className="flex items-center gap-2 text-xs bg-gray-100 rounded-lg px-3 py-1"
                  >
                    <input type="hidden" name="spotId" value={s.id} />
                    {s.team_name} · Spot {s.spot_number}
                    <ConfirmButton
                      message={`Free ${s.team_name} spot ${s.spot_number}?`}
                      className="text-red-600 font-semibold"
                    >
                      Free
                    </ConfirmButton>
                  </form>
                ))}
            </div>
          </div>
        )}
      </section>

      {/* Danger zone */}
      <section className="bg-white rounded-2xl shadow-xl p-6 border border-red-200">
        <h2 className="text-lg font-bold text-red-700 mb-1">Danger zone</h2>
        <p className="text-sm text-gray-600 mb-4">
          Deletes every registration and frees all seats (frozen seats are released too). Export
          the CSV first.
        </p>
        <form action={resetAll}>
          <ConfirmButton
            message="Delete ALL registrations and free every seat, including frozen ones? This cannot be undone."
            className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700"
          >
            Reset everything
          </ConfirmButton>
        </form>
      </section>
    </Shell>
  );
}

function Shell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 text-gray-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className={wide ? "max-w-6xl mx-auto" : "max-w-md mx-auto"}>{children}</div>
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className="bg-white rounded-2xl shadow p-4">
      <div className="text-xs uppercase tracking-wide text-gray-500">{label}</div>
      <div className={`text-3xl font-bold ${className}`}>{value}</div>
    </div>
  );
}
