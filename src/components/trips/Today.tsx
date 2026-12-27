"use client";
import { useState, useEffect } from "react";
import type { ItineraryItem, SavedPlace } from "@/lib/types";
import { parseTimeOfDay } from "@/lib/travel";
export default function Today({
  stops,
  day,
  onExpenses,
}: {
  stops: { item: ItineraryItem; place: SavedPlace }[];
  day: number;
  onExpenses: () => void;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    function refresh() {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes());
    }
    const initial = setTimeout(refresh, 0),
      timer = setInterval(refresh, 30000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, []);
  if (now === null) return null;
  const timed = stops
    .filter((x) => x.item.start_time)
    .sort((a, b) => a.item.start_time!.localeCompare(b.item.start_time!));
  const next =
    timed.find((x) => (parseTimeOfDay(x.item.end_time) ?? parseTimeOfDay(x.item.start_time)!) >= now) ??
    stops.find((x) => !x.item.start_time);
  const place = next?.place;
  const target =
    place && place.latitude != null && place.longitude != null
      ? place.latitude + "," + place.longitude
      : place?.address || place?.title;
  return (
    <section className="journey-panel">
      <div className="journey-line">
        <strong>Today · Day {day}</strong>
        <button onClick={onExpenses}>Expenses</button>
      </div>
      {next && place && target ? (
        <>
          <h2>
            {next.item.start_time?.slice(0, 5)} {place.title}
          </h2>
          {place.booking_ref && (
            <details>
              <summary>Booking reference</summary>
              {place.booking_ref}
            </details>
          )}
          <a
            href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(target)}
            target="_blank"
            rel="noreferrer"
          >
            Navigate ↗
          </a>
        </>
      ) : (
        <p>{stops.length ? "No more timed stops today." : "Your day is open."}</p>
      )}
    </section>
  );
}
