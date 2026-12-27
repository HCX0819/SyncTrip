import { haversineMeters, type LngLat } from "./travel";
import type { ItineraryItem } from "./types";

// Two-opt on flexible stretches only. Keep endpoints, timed stops and stops
// without coordinates fixed so the proposal can be reviewed before saving.
export function shorterRoute(items: ItineraryItem[], points: (LngLat | null)[]) {
  if (items.length < 4 || items.length > 100 || items.length !== points.length) return null;
  const order = items.map((_, i) => i);
  const distance = (a: number, b: number) => haversineMeters(points[order[a]]!, points[order[b]]!);
  let saved = 0;
  for (let pass = 0; pass < 10; pass++) {
    let changed = false;
    for (let i = 1; i < order.length - 2; i++) {
      if (!points[order[i - 1]]) continue;
      for (let j = i; j < order.length - 1; j++) {
        const item = items[order[j]];
        if (item.start_time || item.end_time || !points[order[j]] || !points[order[j + 1]]) break;
        if (j === i) continue;
        const gain = distance(i - 1, i) + distance(j, j + 1) - distance(i - 1, j) - distance(i, j + 1);
        if (gain > 10) {
          saved += gain;
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
          changed = true;
          break;
        }
      }
    }
    if (!changed) break;
  }
  return saved > 0 ? { meters: Math.round(saved), items: order.map((i) => items[i]) } : null;
}
