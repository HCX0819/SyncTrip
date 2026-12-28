import type { SavedPlace, ItineraryItem } from "./types";
import { yes } from "./plan";
import { haversineMeters } from "./travel";

// A content-based recommender. Learn a preference vector from up/down votes,
// with inverse document frequency to downweight common destination terms.
function features(p: SavedPlace) {
  const words = (p.title + " " + (p.note ?? "")).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return [...new Set(["category:" + p.category, ...words.slice(0, 50)])];
}
export const likelyIndoors = (p: SavedPlace) =>
  /\b(museum|gallery|indoor|aquarium|mall|cinema|muzium|galeri)\b|博物馆|美术馆|购物中心|水族馆/i.test(
    p.title + " " + (p.note ?? ""),
  );
export function recommendations(
  places: SavedPlace[],
  items: ItineraryItem[],
  day: number,
  weekday?: number,
  rainy = false,
) {
  const planned = new Set(items.map((x) => x.place_id));
  const today = new Set(items.filter((x) => x.day_index === day).map((x) => x.place_id));
  const targets = places.filter((p) => today.has(p.id) && p.latitude != null && p.longitude != null);
  const counts = new Map<string, number>(),
    weights = new Map<string, number>();
  for (const p of places) {
    const rating = 2 * yes(p) - (p.votes?.length ?? 0);
    for (const key of features(p)) {
      counts.set(key, 1 + (counts.get(key) ?? 0));
      weights.set(key, rating + (weights.get(key) ?? 0));
    }
  }
  return places
    .filter((p) => !planned.has(p.id) && !(weekday != null && p.closed_days?.includes(weekday)))
    .map((p) => {
      const votes = yes(p),
        net = 2 * votes - (p.votes?.length ?? 0);
      const keys = features(p);
      const affinity =
        keys.reduce((sum, key) => {
          const freq = counts.get(key) ?? 1;
          return sum + (((weights.get(key) ?? 0) - net) / freq) * Math.log(1 + places.length / freq);
        }, 0) / Math.sqrt(keys.length);
      const distance =
        p.latitude != null && p.longitude != null && targets.length
          ? Math.min(
              ...targets.map((q) => haversineMeters([p.longitude!, p.latitude!], [q.longitude!, q.latitude!])),
            )
          : null;
      const score =
        (rainy && likelyIndoors(p) ? 1.5 : 0) +
        net +
        Math.tanh(affinity) +
        (distance == null ? 0 : 1 / (1 + distance / 1000));
      return { place: p, votes, distance, score, affinity, net };
    })
    .filter((x) => x.net >= 0)
    .sort((a, b) => b.score - a.score || a.place.title.localeCompare(b.place.title))
    .slice(0, 3);
}
