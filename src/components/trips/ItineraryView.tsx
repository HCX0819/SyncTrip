"use client";
import { useText } from "@/components/Language";
import SharePreview from "./SharePreview";
import Today from "./Today";
import { shorterRoute } from "@/lib/shorterRoute";
import DayMap from "./DayMap";
import { suggest } from "@/lib/plan";

import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Trip, SavedPlace, ItineraryItem } from "@/lib/types";
import { createClient } from "@/lib/supabase/client";
import { tripDayDate, tripStatus } from "@/lib/dates";
import {
  ITINERARY_SELECT,
  addPlaceToDay,
  bySortOrder,
  dayLabel as tripDayLabel,
  planMoveToDay,
  saveDayOrder,
  tripTotalDays,
} from "@/lib/itinerary";
import { useOnlineStatus } from "@/components/layout/OfflineBanner";
import { formatSavedAt, loadTripSnapshot, saveTripSnapshot } from "@/lib/tripSnapshot";
import { googleCalendarUrl, type CalendarItem } from "@/lib/ics";
import { computeDayLoad, type LngLat } from "@/lib/travel";
import { useRouteLegs } from "@/lib/useRouteLegs";
import { useTravelMode } from "@/lib/useTravelMode";
import { isInWeatherWindow, useWeather } from "@/lib/useWeather";
import { dateKey } from "@/lib/weather";
import { DayLoadSummary, TravelLeg, TravelModeToggle } from "./TravelLeg";
import ItemTimePicker from "./ItemTimePicker";
import DayWeather from "./DayWeather";

interface Props {
  initialDay?: number;
  onExpenses: () => void;
  trip: Trip;
  places: SavedPlace[];
  onUpdate: () => void;
  /** Bump to reload items from the server (skipped while a drag or save is in progress). */
  syncTick?: number;
}

const DAY_PREFIX = "day-";
const isDayTarget = (id: string | number) => String(id).startsWith(DAY_PREFIX);

// Day pills win when the pointer is over one; otherwise sort against the
// cards only, so the pill bar never "steals" a reorder (keyboard drags have no
// pointer and always reorder).
const collisionDetection: CollisionDetection = (args) => {
  const pillHit = pointerWithin(args).find((c) => isDayTarget(c.id));
  if (pillHit) return [pillHit];
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => !isDayTarget(c.id)),
  });
};

// "⚠ Closed on Mondays" when the place's closed_days include the day's weekday.
function closedWarning(place: SavedPlace, date: Date | null): string | null {
  if (!date || !place.closed_days?.includes(date.getDay())) return null;
  return `⚠ Closed on ${date.toLocaleDateString("en-US", { weekday: "long" })}s`;
}

export default function ItineraryView({ initialDay, onExpenses, trip, places, onUpdate, syncTick }: Props) {
  const tr = useText();
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const status = tripStatus(trip.start_date, trip.end_date);
  const today = status.kind === "ongoing" ? status.day : null;
  const [activeDay, setActiveDay] = useState(initialDay ?? today ?? 1);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Offline: items come from the saved snapshot (savedAt) and editing is off.
  const online = useOnlineStatus();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const readOnly = !online;

  const [supabase] = useState(() => createClient());
  const [travelMode, setTravelMode] = useTravelMode(trip, supabase);
  const weather = useWeather(trip.id, trip.start_date, trip.end_date);

  // Background syncs must not clobber an in-flight drag or optimistic save.
  const draggingRef = useRef(false);
  const savingRef = useRef(0);
  const pendingSyncRef = useRef(false);

  // Default 3 days when dates are missing; capped at 30.
  const totalDays = tripTotalDays(trip);
  const currentDay = Math.min(activeDay, totalDays);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const fetchItems = useCallback(async () => {
    const { data } = await supabase
      .from("itinerary_items")
      .select(ITINERARY_SELECT)
      .eq("trip_id", trip.id)
      .order("sort_order", { ascending: true });
    return (data as ItineraryItem[] | null) ?? null;
  }, [supabase, trip.id]);

  // Applies a load result: fresh items are saved for offline use; a failed
  // load while offline falls back to the snapshot.
  const applyLoaded = useCallback(
    (data: ItineraryItem[] | null) => {
      if (data) {
        setItems(data);
        setSavedAt(null);
        saveTripSnapshot(trip.id, { items: data });
        return;
      }
      if (navigator.onLine) return;
      const saved = loadTripSnapshot(trip.id);
      if (!saved?.items) return;
      setItems(saved.items);
      setSavedAt(saved.updated.items ?? saved.savedAt);
    },
    [trip.id],
  );

  const syncFromServer = useCallback(async () => {
    if (draggingRef.current || savingRef.current > 0) {
      pendingSyncRef.current = true;
      return;
    }
    pendingSyncRef.current = false;
    const data = await fetchItems();
    // A drag may have started while the request was in flight.
    if (data && !draggingRef.current && savingRef.current === 0) applyLoaded(data);
  }, [fetchItems, applyLoaded]);

  useEffect(() => {
    let cancelled = false;
    fetchItems().then((data) => {
      if (cancelled) return;
      applyLoaded(data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchItems, applyLoaded]);

  // Reload whenever syncTick changes (not on mount — the effect above covers that).
  const lastTickRef = useRef(syncTick);
  useEffect(() => {
    if (syncTick === lastTickRef.current) return;
    lastTickRef.current = syncTick;
    syncFromServer();
  }, [syncTick, syncFromServer]);

  const placeFor = (item: ItineraryItem) => item.place ?? places.find((p) => p.id === item.place_id);

  const dayItems = (day: number) => items.filter((i) => i.day_index === day && placeFor(i)).sort(bySortOrder);

  const currentDayItems = dayItems(currentDay);
  const currentDayDate = tripDayDate(trip.start_date, currentDay);

  // Travel legs between consecutive stops of the current day, and the day's load.
  const currentDayPoints = currentDayItems.map((item): LngLat | null => {
    const p = placeFor(item);
    return p && p.latitude != null && p.longitude != null ? [p.longitude, p.latitude] : null;
  });
  const shorter = shorterRoute(currentDayItems, currentDayPoints);
  const route = useRouteLegs(trip.id, travelMode, currentDayPoints);
  const dayLoad = computeDayLoad(
    currentDayItems.map((item) => ({ ...item, category: placeFor(item)!.category })),
    route.legs,
  );

  const currentWeather =
    weather && currentDayDate && isInWeatherWindow(currentDayDate)
      ? weather.get(dateKey(currentDayDate))
      : undefined;

  const unscheduledItems = items
    .filter((i) => (i.day_index < 1 || i.day_index > totalDays) && placeFor(i))
    .sort((a, b) => a.day_index - b.day_index || bySortOrder(a, b));

  const dayLabel = (day: number) => tripDayLabel(trip.start_date, day);
  const dayOptions = Array.from({ length: totalDays }, (_, i) => ({
    day: i + 1,
    label: today === i + 1 ? "Today · " + dayLabel(i + 1) : dayLabel(i + 1),
  }));

  // Applies `next` locally, persists the order of `day` via RPC, and restores
  // the previous state if the server rejects it.
  async function persistDay(next: ItineraryItem[], day: number, orderedIds: string[]) {
    const previous = items;
    setItems(next);
    setError(null);
    savingRef.current += 1;
    const rpcError = await saveDayOrder(supabase, trip.id, day, orderedIds);
    savingRef.current -= 1;
    if (rpcError) {
      setItems(previous);
      setError("Couldn't save the new order. Please try again.");
    } else {
      onUpdate();
    }
    if (savingRef.current === 0 && pendingSyncRef.current) syncFromServer();
  }

  function reorderWithinDay(activeId: string, overId: string) {
    const ids = currentDayItems.map((i) => i.id);
    const from = ids.indexOf(activeId);
    const to = ids.indexOf(overId);
    if (from < 0 || to < 0 || from === to) return;
    const orderedIds = arrayMove(ids, from, to);
    const position = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    const next = items.map((i) => (position.has(i.id) ? { ...i, sort_order: position.get(i.id)! } : i));
    persistDay(next, currentDay, orderedIds);
  }

  // Moves an item to the end of `targetDay`.
  function moveToDay(itemId: string, targetDay: number) {
    const plan = planMoveToDay(items, itemId, targetDay);
    if (plan) persistDay(plan.next, targetDay, plan.orderedIds);
  }

  function endDrag() {
    draggingRef.current = false;
    setDraggingId(null);
    if (pendingSyncRef.current) syncFromServer();
  }

  function handleDragStart(event: DragStartEvent) {
    draggingRef.current = true;
    setDraggingId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    // Clear the drag flag first so persistDay's savingRef guards take over.
    draggingRef.current = false;
    setDraggingId(null);
    if (over) {
      if (isDayTarget(over.id)) {
        const targetDay = Number(String(over.id).slice(DAY_PREFIX.length));
        moveToDay(String(active.id), targetDay);
      } else if (over.id !== active.id) {
        reorderWithinDay(String(active.id), String(over.id));
      }
    }
    if (savingRef.current === 0 && pendingSyncRef.current) syncFromServer();
  }

  // Saves an item's times optimistically; reverts just that item on failure.
  async function saveTimes(itemId: string, start: string | null, end: string | null) {
    const before = items.find((i) => i.id === itemId);
    if (!before) return;
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, start_time: start, end_time: end } : i)));
    setError(null);
    savingRef.current += 1;
    const { error: updateError } = await supabase
      .from("itinerary_items")
      .update({ start_time: start, end_time: end })
      .eq("id", itemId);
    savingRef.current -= 1;
    if (updateError) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === itemId ? { ...i, start_time: before.start_time, end_time: before.end_time } : i,
        ),
      );
      setError("Couldn't save the time. Please try again.");
    }
    if (savingRef.current === 0 && pendingSyncRef.current) syncFromServer();
  }

  async function assignPlaceToDay(placeId: string, dayIndex: number) {
    startTransition(async () => {
      const added = await addPlaceToDay(supabase, trip.id, placeId, dayIndex, items);
      if (added) {
        setItems((prev) => [...prev, added]);
        setShowAssignModal(false);
        onUpdate();
      }
    });
  }

  async function removeItem(itemId: string) {
    startTransition(async () => {
      await supabase.from("itinerary_items").delete().eq("id", itemId);
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      onUpdate();
    });
  }

  const [preview, setPreview] = useState(false);
  const [pace, setPace] = useState<"relaxed" | "balanced" | "busy">("balanced");
  const draft = preview ? suggest({ ...trip, travel_mode: travelMode }, places, items, pace) : [];
  function applyPlan() {
    startTransition(async () => {
      const { data, error } = await supabase.rpc("apply_trip_plan", {
        p_trip: trip.id,
        p_expected: items.map(({ id, place_id, day_index, sort_order, start_time, end_time }) => ({
          id,
          place_id,
          day_index,
          sort_order,
          start_time,
          end_time,
        })),
        p_rows: draft,
      });
      if (error || !data) {
        setError(
          error?.code === "40001"
            ? "Someone updated this itinerary. Review the latest stops and try again."
            : "Could not save the plan. Refresh and try again.",
        );
        setPreview(false);
        await syncFromServer();
        return;
      }
      await syncFromServer();
      setPreview(false);
      onUpdate();
    });
  }
  const draggingItem = draggingId ? items.find((i) => i.id === draggingId) : undefined;
  const draggingPlace = draggingItem ? placeFor(draggingItem) : undefined;

  return (
    <DndContext
      // Stable id keeps dnd-kit's generated aria ids identical on server and client.
      id={`itinerary-${trip.id}`}
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={endDrag}
    >
      <div
        style={{
          height: "100%",
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          background: "var(--bg)",
        }}
      >
        {/* Day Selector Pills — also drop targets for moving a card to another day */}
        <div
          style={{
            display: "flex",
            gap: "8px",
            padding: "16px 20px",
            overflowX: "auto",
            borderBottom: "1px solid var(--border)",
            background: "var(--surface)",
          }}
        >
          {dayOptions.map(({ day, label }) => (
            <DayPill
              key={day}
              day={day}
              label={label}
              count={items.filter((item) => item.day_index === day).length}
              active={currentDay === day}
              onSelect={() => setActiveDay(day)}
            />
          ))}
        </div>

        <div className="day-split">
          <DayMap places={currentDayItems.map((x) => placeFor(x)!)} />

          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "20px 20px calc(var(--tab-height) + 80px)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "20px",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <h2
                    style={{
                      fontFamily: "var(--font-serif)",
                      fontSize: "22px",
                      fontWeight: 400,
                    }}
                  >
                    {dayLabel(currentDay)}
                  </h2>
                  {currentWeather && <DayWeather day={currentWeather} />}
                </div>
                <p style={{ color: "var(--text-muted)", fontSize: "13px" }}>
                  {currentDayItems.length} {currentDayItems.length === 1 ? "activity" : "activities"} scheduled
                </p>
                {!loading && currentDayItems.length > 0 && <DayLoadSummary load={dayLoad} />}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                <TravelModeToggle mode={travelMode} onChange={setTravelMode} />
                <button
                  id="add-to-day-btn"
                  className="btn btn-primary btn-sm"
                  onClick={() => setShowAssignModal(true)}
                  disabled={readOnly}
                >
                  + {tr("Add Spot", "Tambah", "添加地点")}
                </button>
              </div>
            </div>

            {readOnly && savedAt && (
              <p style={{ color: "var(--text-muted)", fontSize: "12px", marginBottom: "12px" }}>
                Offline — saved {formatSavedAt(savedAt)}
              </p>
            )}

            {error && (
              <div
                role="alert"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "10px 14px",
                  marginBottom: "16px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--accent)",
                  background: "var(--accent-dim)",
                  color: "var(--text)",
                  fontSize: "13px",
                }}
              >
                <span>{error}</span>
                <button
                  onClick={() => setError(null)}
                  aria-label="Dismiss"
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--text-muted)",
                    fontSize: "16px",
                    cursor: "pointer",
                  }}
                >
                  ×
                </button>
              </div>
            )}

            {!loading && currentDayItems.length > 0 && (
              <SharePreview
                message={[
                  trip.name,
                  dayLabel(currentDay),
                  ...currentDayItems.map(
                    (x, i) =>
                      i + 1 + ". " + (x.start_time ? x.start_time.slice(0, 5) + " · " : "") + placeFor(x)!.title,
                  ),
                ].join("\n")}
              />
            )}
            {!loading && today === currentDay && (
              <Today
                day={currentDay}
                onExpenses={onExpenses}
                stops={currentDayItems.map((item) => ({ item, place: placeFor(item)! }))}
              />
            )}
            {!loading && !readOnly && shorter && (
              <details className="plan-tools">
                <summary>Shorter route · save about {shorter.meters} m</summary>
                <p>Straight-line estimate. Start, end and timed stops stay fixed.</p>
                <ol>
                  {shorter.items.map((x, i) => (
                    <li key={x.id}>
                      {i + 1}. {placeFor(x)?.title}
                    </li>
                  ))}
                </ol>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={isPending}
                  onClick={() => {
                    const ids = shorter.items.map((x) => x.id);
                    startTransition(async () => {
                      await persistDay(
                        items.map((x) =>
                          x.day_index === currentDay ? { ...x, sort_order: ids.indexOf(x.id) + 1 } : x,
                        ),
                        currentDay,
                        ids,
                      );
                    });
                  }}
                >
                  Use this order
                </button>
              </details>
            )}
            {!loading && !readOnly && (
              <div className="plan-tools">
                <button className="btn btn-ghost btn-sm" onClick={() => setPreview(!preview)}>
                  {preview
                    ? tr("Close preview", "Tutup pratonton", "关闭预览")
                    : tr("✦ Generate itinerary", "✦ Jana jadual", "✦ 生成行程")}
                </button>
                {preview && (
                  <>
                    <p>
                      {tr(
                        "Based on votes, nearby stops and closed days. Existing stops stay in place. Check times before traveling.",
                        "Berdasarkan undian, jarak dan hari tutup. Semak masa sebelum bertolak.",
                        "根据投票、距离和休息日安排，保留现有行程。出发前请确认时间。",
                      )}
                    </p>
                    <label>
                      {tr("Daily pace", "Rentak harian", "行程节奏")}{" "}
                      <select value={pace} onChange={(e) => setPace(e.target.value as typeof pace)}>
                        <option value="relaxed">
                          {tr("Relaxed · up to 4 stops", "Santai · 4 tempat", "轻松 · 最多4站")}
                        </option>
                        <option value="balanced">
                          {tr("Balanced · up to 6 stops", "Sederhana · 6 tempat", "适中 · 最多6站")}
                        </option>
                        <option value="busy">
                          {tr("Busy · up to 8 stops", "Padat · 8 tempat", "紧凑 · 最多8站")}
                        </option>
                      </select>
                    </label>
                    {draft.map((x) => (
                      <div key={x.place_id}>
                        <b>
                          Day {x.day_index} · {x.start_time}
                        </b>{" "}
                        · {places.find((p) => p.id === x.place_id)?.title}
                      </div>
                    ))}
                    {draft.length ? (
                      <button className="btn btn-primary btn-sm" disabled={isPending} onClick={applyPlan}>
                        {tr("Add", "Tambah", "添加")} {draft.length}{" "}
                        {tr(draft.length === 1 ? "stop" : "stops", "tempat", "站")}
                      </button>
                    ) : (
                      tr("No eligible stops left.", "Tiada tempat yang sesuai.", "暂无合适的地点。")
                    )}
                  </>
                )}
              </div>
            )}
            {loading ? (
              <div style={{ padding: "40px 0", textAlign: "center", color: "var(--text-muted)" }}>
                Loading itinerary…
              </div>
            ) : currentDayItems.length === 0 ? (
              <div
                style={{
                  padding: "48px 24px",
                  textAlign: "center",
                  border: "1px dashed var(--border)",
                  borderRadius: "var(--radius-lg)",
                  background: "rgba(245,241,234,0.03)",
                }}
              >
                <div style={{ fontSize: "32px", marginBottom: "12px", opacity: 0.4 }}>📅</div>
                <p
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "17px",
                    marginBottom: "6px",
                  }}
                >
                  Day {currentDay} is empty
                </p>
                <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "20px" }}>
                  Choose places from your saved moodboard to schedule this day.
                </p>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowAssignModal(true)}
                  disabled={readOnly}
                >
                  Select places
                </button>
              </div>
            ) : (
              <SortableContext items={currentDayItems.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {currentDayItems.map((item, index) => (
                    <Fragment key={item.id}>
                      {index > 0 && (
                        <TravelLeg
                          leg={route.legs[index - 1]}
                          mode={travelMode}
                          exact={route.exact}
                          hidden={draggingId !== null}
                        />
                      )}
                      <SortableCard
                        item={item}
                        place={placeFor(item)!}
                        index={index}
                        warning={closedWarning(placeFor(item)!, currentDayDate)}
                        currentDay={currentDay}
                        dayOptions={dayOptions}
                        disabled={isPending || readOnly}
                        calendarUrl={googleCalendarUrl(trip, item as CalendarItem, placeFor(item)!)}
                        onMove={(day) => moveToDay(item.id, day)}
                        onRemove={() => removeItem(item.id)}
                        footer={
                          <ItemTimePicker
                            startTime={item.start_time}
                            endTime={item.end_time}
                            overlapping={dayLoad.overlapping.has(item.id)}
                            disabled={readOnly}
                            onSave={(start, end) => saveTimes(item.id, start, end)}
                          />
                        }
                      />
                    </Fragment>
                  ))}
                </div>
              </SortableContext>
            )}

            {/* Items whose day no longer exists (e.g. the trip was shortened) */}
            {!loading && unscheduledItems.length > 0 && (
              <section style={{ marginTop: "32px" }}>
                <h3
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "18px",
                    fontWeight: 400,
                    marginBottom: "4px",
                  }}
                >
                  Unscheduled
                </h3>
                <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "12px" }}>
                  These were planned for days outside the current trip dates. Move them to a day.
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {unscheduledItems.map((item) => (
                    <div
                      key={item.id}
                      className="card"
                      style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: "14px" }}
                    >
                      <CardBody
                        place={placeFor(item)!}
                        badge={`D${item.day_index}`}
                        currentDay={null}
                        dayOptions={dayOptions}
                        disabled={isPending || readOnly}
                        onMove={(day) => moveToDay(item.id, day)}
                        onRemove={() => removeItem(item.id)}
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
        {/* Assign Place Modal */}
        {showAssignModal && (
          <div className="modal-backdrop" onClick={() => setShowAssignModal(false)}>
            <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="modal-handle" />
              <h3
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "20px",
                  fontWeight: 400,
                  marginBottom: "8px",
                }}
              >
                Add to {dayLabel(currentDay)}
              </h3>
              <p style={{ color: "var(--text-muted)", fontSize: "13px", marginBottom: "20px" }}>
                Select a saved place from your trip moodboard.
              </p>

              {places.length === 0 ? (
                <div style={{ textAlign: "center", padding: "24px 0", color: "var(--text-muted)" }}>
                  No places saved in this trip yet. Add places to your moodboard first!
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    maxHeight: "50vh",
                    overflowY: "auto",
                  }}
                >
                  {places.map((place) => {
                    const isAlreadyInCurrentDay = currentDayItems.some((i) => i.place_id === place.id);
                    return (
                      <div
                        key={place.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "12px 14px",
                          background: "var(--surface-2)",
                          borderRadius: "var(--radius-md)",
                          border: "1px solid var(--border)",
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0, paddingRight: "10px" }}>
                          <p style={{ fontSize: "14px", fontWeight: 500 }}>{place.title}</p>
                          <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                            {place.category.toUpperCase()} {place.address ? `• ${place.address}` : ""}
                          </p>
                        </div>
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={isAlreadyInCurrentDay || isPending}
                          onClick={() => assignPlaceToDay(place.id, currentDay)}
                        >
                          {isAlreadyInCurrentDay ? "Added" : "Add"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Floating copy of the dragged card; position: fixed so the scroll
          container doesn't clip it when dragged up onto the day pills. */}
      <DragOverlay>
        {draggingItem && draggingPlace ? (
          <div
            className="card"
            style={{
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              gap: "14px",
              boxShadow: "var(--shadow-md, 0 8px 24px rgba(0,0,0,0.18))",
              cursor: "grabbing",
            }}
          >
            <DragHandle label={draggingPlace.title} />
            <CardBody place={draggingPlace} badge={null} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function DayPill({
  day,
  label,
  count,
  active,
  onSelect,
}: {
  day: number;
  label: string;
  count: number;
  active: boolean;
  onSelect: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${DAY_PREFIX}${day}` });
  const [dayPart, datePart] = label.split(" · ");
  const highlighted = active || isOver;

  return (
    <button
      ref={setNodeRef}
      onClick={onSelect}
      aria-label={label}
      aria-pressed={active}
      style={{
        padding: "8px 16px",
        borderRadius: "99px",
        border: "1px solid",
        borderColor: highlighted ? "var(--accent)" : "var(--border)",
        background: highlighted ? "var(--accent-dim)" : "transparent",
        color: highlighted ? "var(--accent)" : "var(--text-muted)",
        outline: isOver ? "2px dashed var(--accent)" : "none",
        outlineOffset: "2px",
        fontSize: "13px",
        fontWeight: active ? 600 : 400,
        cursor: "pointer",
        whiteSpace: "nowrap",
        display: "flex",
        alignItems: "center",
        gap: "6px",
        transition: "all 0.15s",
      }}
    >
      <span>{dayPart}</span>
      {datePart && <span style={{ fontSize: "11px", fontWeight: 400, opacity: 0.8 }}>{datePart}</span>}
      {count > 0 && (
        <span
          style={{
            background: active ? "var(--accent)" : "var(--surface-2)",
            color: active ? "#fffdf9" : "var(--text-muted)",
            borderRadius: "50%",
            width: "18px",
            height: "18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "11px",
            fontWeight: 700,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function SortableCard({
  item,
  place,
  index,
  warning,
  currentDay,
  dayOptions,
  disabled,
  calendarUrl,
  onMove,
  onRemove,
  footer,
}: {
  item: ItineraryItem;
  place: SavedPlace;
  index: number;
  warning?: string | null;
  currentDay: number;
  dayOptions: { day: number; label: string }[];
  disabled: boolean;
  calendarUrl?: string | null;
  onMove: (day: number) => void;
  onRemove: () => void;
  /** Full-width row under the card's main row (e.g. the time picker). */
  footer?: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled });

  return (
    <div
      ref={setNodeRef}
      id={"stop-" + (index + 1)}
      className="card"
      onClick={(e) =>
        !(e.target as Element).closest("button,input,a,select,textarea") &&
        document.getElementById("pin-" + (index + 1))?.focus({ preventScroll: true })
      }
      style={{
        padding: "14px 16px",
        display: "flex",
        alignItems: "center",
        gap: "14px",
        flexWrap: footer ? "wrap" : undefined,
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
    >
      {/* Only the handle starts a drag, so swiping the card still scrolls */}
      <DragHandle label={place.title} ref={setActivatorNodeRef} {...attributes} {...listeners} />
      <CardBody
        place={place}
        badge={String(index + 1)}
        warning={warning}
        currentDay={currentDay}
        dayOptions={dayOptions}
        disabled={disabled}
        calendarUrl={calendarUrl}
        onMove={onMove}
        onRemove={onRemove}
      />
      {footer && <div style={{ flexBasis: "100%", marginTop: "-6px", paddingLeft: "22px" }}>{footer}</div>}
    </div>
  );
}

function DragHandle({
  label,
  ...rest
}: { label: string; ref?: Ref<HTMLButtonElement> } & HTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={`Reorder ${label}`}
      title="Drag to reorder, or drop on a day"
      {...rest}
      style={{
        background: "none",
        border: "none",
        color: "var(--text-muted)",
        fontSize: "16px",
        letterSpacing: "-3px",
        lineHeight: 1,
        padding: "8px 6px 8px 2px",
        margin: "-8px 0 -8px -6px",
        cursor: "grab",
        touchAction: "none",
        flexShrink: 0,
      }}
    >
      ⋮⋮
    </button>
  );
}

// Shared card contents for scheduled, unscheduled and dragged cards. Controls
// (move/remove) are omitted when no handlers are given.
function CardBody({
  place,
  badge,
  warning,
  currentDay,
  dayOptions,
  disabled,
  calendarUrl,
  onMove,
  onRemove,
}: {
  place: SavedPlace;
  badge: string | null;
  warning?: string | null;
  currentDay?: number | null;
  dayOptions?: { day: number; label: string }[];
  disabled?: boolean;
  calendarUrl?: string | null;
  onMove?: (day: number) => void;
  onRemove?: () => void;
}) {
  return (
    <>
      {badge && (
        <div
          style={{
            minWidth: "28px",
            height: "28px",
            padding: "0 4px",
            borderRadius: "99px",
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "12px",
            fontWeight: 600,
            color: "var(--accent)",
            flexShrink: 0,
          }}
        >
          {badge}
        </div>
      )}

      {place.photo_url && (
        <div
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "var(--radius-sm)",
            backgroundImage: `url(${place.photo_url})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            flexShrink: 0,
          }}
        />
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <h4
            style={{
              fontSize: "15px",
              fontWeight: 500,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {place.title}
          </h4>
          <span
            className={`badge-${place.category}`}
            style={{
              fontSize: "10px",
              padding: "2px 6px",
              borderRadius: "99px",
              flexShrink: 0,
            }}
          >
            {place.category}
          </span>
        </div>
        {place.address && (
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "12px",
              marginTop: "2px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            📍 {place.address}
          </p>
        )}
        {warning && (
          <p style={{ color: "var(--red)", fontSize: "12px", fontWeight: 500, marginTop: "2px" }}>{warning}</p>
        )}
        {calendarUrl && (
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "inline-block", color: "var(--blue)", fontSize: "11px", marginTop: "2px" }}
          >
            Add to Google Calendar
          </a>
        )}
      </div>

      {onMove && dayOptions && (
        <select
          aria-label={`Move ${place.title} to day`}
          value=""
          disabled={disabled}
          onChange={(e) => {
            const day = Number(e.target.value);
            if (day) onMove(day);
          }}
          style={{
            maxWidth: "84px",
            padding: "4px 6px",
            fontSize: "12px",
            color: "var(--text-muted)",
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-sm)",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <option value="">Move…</option>
          {dayOptions
            .filter(({ day }) => day !== currentDay)
            .map(({ day, label }) => (
              <option key={day} value={day}>
                {label}
              </option>
            ))}
        </select>
      )}

      {onRemove && (
        <button
          onClick={onRemove}
          disabled={disabled}
          style={{
            background: "none",
            border: "none",
            color: "var(--text-muted)",
            fontSize: "18px",
            cursor: "pointer",
            padding: "4px 8px",
            borderRadius: "var(--radius-sm)",
            transition: "color 0.15s",
          }}
          title="Remove from Day"
        >
          ×
        </button>
      )}
    </>
  );
}
