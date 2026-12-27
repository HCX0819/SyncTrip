import test from "node:test";
import assert from "node:assert/strict";
import { shorterRoute } from "../src/lib/shorterRoute";
import { suggest } from "../src/lib/plan";
import type { ItineraryItem, SavedPlace, Trip } from "../src/lib/types";
import type { LngLat } from "../src/lib/travel";

test("shorten an untimed route and preserve fixed stops", () => {
  const stops = ["a", "b", "c", "d"].map((id) => ({ id })) as ItineraryItem[];
  const pins: LngLat[] = [
    [0, 0],
    [2, 0],
    [1, 0],
    [3, 0],
  ];
  assert.deepEqual(
    shorterRoute(stops, pins)?.items.map((x) => x.id),
    ["a", "c", "b", "d"],
  );
  stops[1].start_time = "12:00";
  assert.equal(shorterRoute(stops, pins), null);
});
test("pace, closures and existing stops", () => {
  const trip = { id: "one", start_date: "2027-01-03", end_date: "2027-01-03" } as Trip;
  const places = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    category: "do",
    closed_days: i === 0 ? [0] : [],
  })) as SavedPlace[];
  const stops = [{ day_index: 1, sort_order: 2, place_id: "1" }] as ItineraryItem[];
  const plan = suggest(trip, places, stops, "relaxed");
  assert.equal(plan.length, 3);
  assert.ok(plan.every((x) => !["0", "1"].includes(x.place_id)));
  assert.equal(plan[0].sort_order, 3);
  assert.ok(suggest(trip, places, stops, "busy").length > plan.length);
});
