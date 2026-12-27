"use client";
import { useEffect, useRef, useState } from "react";
import type { SavedPlace } from "@/lib/types";
import { MAP_STYLES } from "./map/mapStyles";
import "maplibre-gl/dist/maplibre-gl.css";
export default function DayMap({ places }: { places: SavedPlace[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const pins = JSON.stringify(
    places
      .map((p, i) => ({ lat: p.latitude, lng: p.longitude, title: p.title, n: i + 1 }))
      .filter((p) => p.lat != null && p.lng != null),
  );
  useEffect(() => {
    if (pins === "[]") return;
    let disposed = false,
      cleanup = () => {};
    import("maplibre-gl")
      .then((lib) => {
        if (disposed || !ref.current) return;
        lib.setWorkerUrl("/maplibre/" + lib.getVersion() + "/maplibre-gl-worker.mjs");
        const map = new lib.Map({ container: ref.current, style: MAP_STYLES.light });
        const bounds = new lib.LngLatBounds();
        const observer = new ResizeObserver(() => map.resize());
        observer.observe(ref.current);
        cleanup = () => {
          observer.disconnect();
          map.remove();
        };
        for (const pin of JSON.parse(pins)) {
          const el = document.createElement("button");
          el.id = "pin-" + pin.n;
          el.className = "day-marker";
          el.textContent = String(pin.n);
          el.title = pin.title;
          el.onclick = () => document.getElementById("stop-" + pin.n)?.scrollIntoView({ block: "center" });
          new lib.Marker({ element: el }).setLngLat([pin.lng, pin.lat]).addTo(map);
          bounds.extend([pin.lng, pin.lat]);
        }
        map.fitBounds(bounds, { padding: { top: 35, bottom: 68, left: 32, right: 32 }, maxZoom: 15, duration: 0 });
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      cleanup();
    };
  }, [pins]);
  if (pins === "[]") return null;
  return (
    <aside className="day-map" ref={ref}>
      {failed && "Map unavailable"}
    </aside>
  );
}
