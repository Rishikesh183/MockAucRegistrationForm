"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

/**
 * Re-renders the admin page whenever a seat changes (hold, release, booking),
 * using the same public Realtime feed the registration form uses. Participant
 * details are then re-read on the server, never sent over Realtime.
 * Also refreshes every 30s so expired holds drop off the "on hold" list.
 */
export function LiveRefresh() {
  const router = useRouter();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const refresh = () => {
      // Several seats can change at once (e.g. reset) — refresh once.
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(() => router.refresh(), 300);
    };

    const channel = supabase
      .channel("admin_auction_spots")
      .on("postgres_changes", { event: "*", schema: "public", table: "auction_spots" }, refresh)
      .subscribe();
    const timer = setInterval(refresh, 30_000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(timer);
      if (pending.current) clearTimeout(pending.current);
    };
  }, [router]);

  return null;
}

/** Submit button that asks for confirmation before a destructive action. */
export function ConfirmButton({
  message,
  className,
  children,
}: {
  message: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
