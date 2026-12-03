"use client";
import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { isHeld, serverNow, syncServerClock, type Spot } from "../lib/spots";

const TEAM_COLORS: Record<string, string> = {
  CSK: "bg-yellow-100 border-yellow-400",
  MI: "bg-blue-100 border-blue-400",
  RCB: "bg-red-100 border-red-500",
  SRH: "bg-orange-100 border-orange-400",
  KKR: "bg-purple-100 border-purple-400",
  PBKS: "bg-red-100 border-red-400",
  RR: "bg-pink-100 border-pink-400",
  DC: "bg-sky-100 border-sky-400",
  GT: "bg-indigo-100 border-indigo-400",
  LSG: "bg-teal-100 border-teal-400",
};

interface Props {
  selectedSpotId: number | null;
  /** Tries to hold the spot. Resolves to an error message, or null on success. */
  onSelect: (spot: Spot) => Promise<string | null>;
}

export default function VacancySelector({ selectedSpotId, onSelect }: Props) {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => serverNow());
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Initial load + live updates. Loading after SUBSCRIBED (and again after any
  // reconnect) means no change can slip through between the fetch and the stream.
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from("auction_spots").select("*").order("id");
      if (data) setSpots(data as Spot[]);
    };

    syncServerClock();

    const channel = supabase
      .channel("auction_spots_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "auction_spots" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const old = payload.old as Partial<Spot>;
            setSpots((prev) => prev.filter((s) => s.id !== old.id));
            return;
          }
          const row = payload.new as Spot;
          setSpots((prev) => {
            const i = prev.findIndex((s) => s.id === row.id);
            if (i === -1) return [...prev, row].sort((a, b) => a.id - b.id);
            const next = prev.slice();
            next[i] = row;
            return next;
          });
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") load();
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Holds expire on the clock, not on a database event, so re-render every
  // second while the picker is open to free seats whose 5 minutes are up.
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, [open]);

  const pick = async (spot: Spot) => {
    setPendingId(spot.id);
    setMessage(null);
    const error = await onSelect(spot);
    setPendingId(null);
    if (error) {
      setMessage(error);
    } else {
      setOpen(false);
    }
  };

  const availableCount = spots.filter(
    (s) => !s.is_taken && (s.id === selectedSpotId || !isHeld(s, now))
  ).length;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setNow(serverNow());
          setMessage(null);
          setOpen(true);
        }}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 transition font-semibold"
      >
        {selectedSpotId === null ? "Choose Team Spot" : "Change Team Spot"}
      </button>

      {open && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-start sm:items-center justify-center p-4 overflow-auto">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-[420px] max-h-[85vh] overflow-y-auto">
            {/* Header */}
            <div className="mb-4 pb-3 border-b">
              <h2 className="text-2xl font-bold text-gray-800 text-center">
                Select Your Auction Team Spot
              </h2>
              <p className="text-gray-500 text-center text-sm mt-1">
                {availableCount} of {spots.length} spots available · live
              </p>
              <p className="text-gray-400 text-center text-xs mt-1">
                Your pick is held for 5 minutes while you finish the form
              </p>
            </div>

            {/* Legend */}
            <div className="flex justify-center gap-4 text-xs text-gray-600 mb-4">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-green-100 border border-green-500" /> Your pick
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-gray-100 border border-dashed border-gray-400" /> On hold
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-gray-300 border border-gray-400" /> Booked
              </span>
            </div>

            {message && (
              <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2 text-center">
                {message}
              </p>
            )}

            {/* Spots Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {spots.map((spot) => {
                const mine = spot.id === selectedSpotId && !spot.is_taken;
                const booked = spot.is_taken;
                const held = !mine && isHeld(spot, now);
                const disabled = booked || held || pendingId !== null;

                let style = `${TEAM_COLORS[spot.team_name] ?? "bg-gray-100 border-gray-300"} hover:shadow-md hover:scale-105`;
                if (booked) style = "bg-gray-300 text-gray-500 cursor-not-allowed border-gray-400";
                else if (held) style = "bg-gray-100 text-gray-400 cursor-not-allowed border-dashed border-gray-400";
                else if (mine) style = "bg-green-100 border-green-500 ring-2 ring-green-500";

                return (
                  <button
                    key={spot.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => pick(spot)}
                    className={`p-3 rounded-xl border text-sm font-medium transition shadow-sm ${style}`}
                  >
                    <div className="text-center font-semibold">{spot.team_name}</div>
                    <div className="text-xs text-gray-700">
                      {pendingId === spot.id
                        ? "Holding…"
                        : booked
                          ? "Booked"
                          : held
                            ? "On hold"
                            : mine
                              ? "Your pick"
                              : `Spot ${spot.spot_number}`}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full mt-6 py-3 bg-red-500 text-white rounded-xl text-sm font-semibold hover:bg-red-600"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
