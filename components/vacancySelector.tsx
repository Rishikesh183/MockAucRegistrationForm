"use client";
import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";

interface Spot {
  id: number;
  team_name: string;
  spot_number: number;
  is_taken: boolean;
}

interface Props {
  onSelect: (spot: Spot) => void;
}

export default function VacancySelector({ onSelect }: Props) {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from("auction_spots").select("*");
      if (data) setSpots(data);
    };

    load();
  }, []);

  return (
  <>
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="px-4 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 transition font-semibold"
    >
      Choose Team Spot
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
              Only available spots can be selected
            </p>
          </div>

          {/* Spots Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {spots.map((spot) => {
              const teamColor = {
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
              }[spot.team_name] || "bg-gray-100 border-gray-300";

              return (
                <button
                  key={spot.id}
                  disabled={spot.is_taken}
                  onClick={() => {
                    onSelect(spot);
                    setOpen(false);
                  }}
                  className={`
                    p-3 rounded-xl border text-sm font-medium transition shadow-sm
                    ${
                      spot.is_taken
                        ? "bg-gray-200 text-gray-500 cursor-not-allowed border-gray-300"
                        : `${teamColor} hover:shadow-md hover:scale-105`
                    }
                  `}
                >
                  <div className="text-center font-semibold">{spot.team_name}</div>
                  <div className="text-xs text-gray-700">Spot {spot.spot_number}</div>
                </button>
              );
            })}
          </div>

          {/* Close Button */}
          <button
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
