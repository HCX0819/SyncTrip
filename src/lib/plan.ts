import type { Trip, SavedPlace, ItineraryItem } from "./types";
import { tripDayDate } from "./dates";
import { tripTotalDays } from "./itinerary";
import { estimateLeg, parseTimeOfDay } from "./travel";
export const yes = (p: SavedPlace) => p.votes?.filter((v) => v.value === "yaay").length ?? 0;
const clock = (mins: number) =>
  String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
export function suggest(
  trip: Trip,
  places: SavedPlace[],
  items: ItineraryItem[],
  pace: "relaxed" | "balanced" | "busy" = "balanced",
) {
  const [limit, visitMinutes] = { relaxed: [4, 120], balanced: [6, 90], busy: [8, 60] }[pace];
  const days = Array.from({ length: tripTotalDays(trip) }, (_, i) => {
    const current = items.filter((x) => x.day_index === i + 1).sort((a, b) => a.sort_order - b.sort_order);
    const free = current.reduce(
      (end, x) => Math.max(end, parseTimeOfDay(x.end_time) ?? (parseTimeOfDay(x.start_time) ?? end) + 75),
      540,
    );
    return {
      free,
      day: i + 1,
      date: tripDayDate(trip.start_date, i + 1),
      last: places.find((p) => p.id === current.at(-1)?.place_id),
      order: current.at(-1)?.sort_order ?? 0,
      count: current.length,
      food: current.filter((x) => places.some((p) => p.id === x.place_id && p.category === "eat")).length,
    };
  });
  const score = (p: SavedPlace) => 2 * yes(p) - (p.votes?.length ?? 0) + (p.booking_status === "booked" ? 100 : 0);
  const pending = places
    .filter((p) => !items.some((x) => x.place_id === p.id) && score(p) >= 0)
    .sort((a, b) => score(b) - score(a));
  const rows = [];
  for (const place of pending) {
    // Reserve meal windows and allow for travel in the selected mode.
    const meal = place.category === "eat",
      duration = meal ? 60 : visitMinutes;
    const candidates = days.flatMap((d) => {
      if (d.count >= limit || (d.date && place.closed_days?.includes(d.date.getDay()))) return [];
      const a = d.last;
      const travel = !a
        ? 0
        : a.latitude != null && a.longitude != null && place.latitude != null && place.longitude != null
          ? Math.ceil(
              estimateLeg([a.longitude, a.latitude], [place.longitude, place.latitude], trip.travel_mode ?? "walk")
                .seconds / 300,
            ) * 5
          : 20;
      let start = d.free + travel;
      for (const lunch of [720, 1080]) {
        if (meal && start <= lunch + 60) {
          start = Math.max(start, lunch);
          break;
        }
        if (!meal && start < lunch + 60 && start + duration > lunch) start = lunch + 60;
      }
      const end = start + duration;
      return end > 1320 ? [] : [{ day: d, start, end, cost: d.count * 45 + travel + (meal ? d.food * 60 : 0) }];
    });
    const best = candidates.sort((a, b) => a.cost - b.cost)[0];
    if (!best) continue;
    const { day, start, end } = best;
    day.free = end;
    day.last = place;
    day.count++;
    if (place.category === "eat") day.food++;
    rows.push({
      start_time: clock(start),
      end_time: clock(end),
      trip_id: trip.id,
      place_id: place.id,
      day_index: day.day,
      sort_order: ++day.order,
    });
  }
  return rows.sort((a, b) => a.day_index - b.day_index);
}
