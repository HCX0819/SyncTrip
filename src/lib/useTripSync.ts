"use client";

import { createClient } from "./supabase/client";
import { useEffect, useRef, useState } from "react";

const POLL_INTERVAL_MS = 30_000;

// Live activity with polling for missed events and changes without a feed entry.
// Returns a counter that increments on every sync, for children that load
// their own data (pass it as a prop and reload when it changes).
export function useTripSync(tripId: string, sync: () => void, { paused = false }: { paused?: boolean } = {}) {
  const [tick, setTick] = useState(0);
  const syncRef = useRef(sync);
  const pausedRef = useRef(paused);

  useEffect(() => {
    syncRef.current = sync;
    pausedRef.current = paused;
  });

  useEffect(() => {
    let last = Date.now();

    let debounce: ReturnType<typeof setTimeout>;
    let disposed = false;
    function live() {
      if (disposed) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (pausedRef.current) {
          live();
          return;
        }
        last = 0;
        run();
      }, 500);
    }
    const db = createClient();
    const channel = db
      .channel("activity-" + tripId)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trip_activity", filter: "trip_id=eq." + tripId },
        live,
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "trip_dates", filter: "trip_id=eq." + tripId },
        live,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "date_responses", filter: "trip_id=eq." + tripId },
        live,
      )
      .subscribe();
    function run() {
      if (document.visibilityState !== "visible" || !navigator.onLine || pausedRef.current) return;
      // Focus and visibilitychange often fire together; don't sync twice.
      if (Date.now() - last < 2_000) return;
      last = Date.now();
      syncRef.current();
      setTick((t) => t + 1);
    }

    const interval = setInterval(run, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    return () => {
      disposed = true;
      clearTimeout(debounce);
      void db.removeChannel(channel);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("focus", run);
      window.removeEventListener("online", run);
    };
  }, [tripId]);

  return tick;
}
