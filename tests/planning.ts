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

import { receiptTotal } from "../src/lib/receipt";
import { recommendations } from "../src/lib/picks";
test("read totals and reject subtotals", () => {
  assert.equal(receiptTotal("SUBTOTAL 50.00", "MYR"), null);
  assert.equal(receiptTotal("TOTAL RM 62.40", "USD")?.amount, "62.40");
  assert.equal(receiptTotal("Jumlah RM123.50", "USD")?.currency, "MYR");
  assert.equal(receiptTotal("GRAND TOTAL JPY 1,200", "USD")?.amount, "1200");
});
test("picks learn group preferences and skip closed or planned stops", () => {
  const places = [
    { id: "1", title: "Fish ramen", category: "eat", votes: [{ value: "yaay" }] },
    { id: "2", title: "Park", category: "do" },
    { id: "3", title: "Ramen shop", category: "eat" },
    { id: "4", title: "Ramen", category: "eat", closed_days: [0] },
  ] as SavedPlace[];
  const rows = recommendations(places, [{ place_id: "1", day_index: 1 }] as ItineraryItem[], 1, 0);
  assert.deepEqual(
    rows.map((x) => x.place.id),
    ["3", "2"],
  );
});

test("wet weather boosts indoor choices without changing closed days", () => {
  const places = [
    { id: "park", title: "Canal path", category: "do" },
    { id: "art", title: "Local museum", category: "do" },
    { id: "closed", title: "Gallery", category: "do", closed_days: [1] },
  ] as SavedPlace[];
  const picks = recommendations(places, [], 1, 1, true);
  assert.deepEqual(
    picks.map((x) => x.place.id),
    ["art", "park"],
  );
});
