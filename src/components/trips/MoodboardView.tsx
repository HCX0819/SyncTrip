"use client";
import { useText } from "@/components/Language";
import { yes } from "@/lib/plan";
import { useItineraryItems } from "@/lib/useItineraryItems";
import { tripTotalDays, addPlaceToDay } from "@/lib/itinerary";

import { formatMoney } from "@/lib/settle";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import type { Trip, SavedPlace, Category } from "@/lib/types";
import PlaceCard from "./PlaceCard";
import AddPlaceModal from "./AddPlaceModal";
import { useOnlineStatus } from "@/components/layout/OfflineBanner";

interface Props {
  alerts: React.ReactNode;
  syncTick: number;
  onPlan: () => void;
  trip: Trip;
  places: SavedPlace[];
  currentUserId: string;
  memberCount: number;
  onPlaceAdded: () => void;
  onVoteChanged: () => void;
}

// "needed" filters by booking status rather than category.
type Filter = Category | "all" | "needed";

const CATEGORIES: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "stay", label: "🏨 Stay" },
  { value: "eat", label: "🍜 Eat" },
  { value: "do", label: "🎯 Do" },
  { value: "other", label: "⋯ Other" },
  { value: "needed", label: "Needs booking" },
];

const noopSubscribe = () => () => {};

export default function MoodboardView({
  alerts,
  syncTick,
  onPlan,
  trip,
  places,
  currentUserId,
  memberCount,
  onPlaceAdded,
  onVoteChanged,
}: Props) {
  const tr = useText();
  const votes: Record<string, string> = {
    "All votes": tr("All votes", "Semua undi", "所有投票"),
    "Most voted": tr("Most voted", "Undian tertinggi", "票数最高"),
    "Everyone agrees": tr("Everyone agrees", "Semua setuju", "全员赞成"),
    "My vote needed": tr("My vote needed", "Perlu undi saya", "等我投票"),
    Undecided: tr("Undecided", "Belum diputuskan", "尚未决定"),
    Unscheduled: tr("Unscheduled", "Belum dijadualkan", "未安排"),
  };
  const [filter, setFilter] = useState<Filter>("all");
  const searchParams = useSearchParams();
  // A link shared into the app via /share arrives as ?share=<url>.
  const [sharedUrl, setSharedUrl] = useState(() => searchParams.get("share"));
  const [showAdd, setShowAdd] = useState(() => !!searchParams.get("share"));
  // AddPlaceModal portals into document.body, so it can't render during SSR.
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const online = useOnlineStatus();

  function closeAdd() {
    setShowAdd(false);
    if (sharedUrl) {
      setSharedUrl(null);
      // Drop ?share= so a refresh doesn't reopen the modal.
      const url = new URL(window.location.href);
      url.searchParams.delete("share");
      window.history.replaceState(null, "", url);
    }
  }

  const { items, supabase, reload } = useItineraryItems(trip.id, syncTick);
  const [summary, setSummary] = useState("");
  useEffect(() => {
    let ignore = false;
    if (online)
      Promise.all([
        supabase.from("checklist_items").select("done").eq("trip_id", trip.id),
        supabase.from("expenses").select("amount_cents").eq("trip_id", trip.id).eq("is_settlement", false),
      ]).then(([checks, costs]) => {
        if (!ignore)
          setSummary(
            [
              checks.data && checks.data.length ? "Tasks left: " + checks.data.filter((x) => !x.done).length : "",
              costs.data?.length
                ? formatMoney(
                    costs.data.reduce((sum, row) => sum + row.amount_cents, 0),
                    trip.currency ?? "USD",
                  ) + " spent"
                : "",
            ]
              .filter(Boolean)
              .join(" · "),
          );
      });
    return () => {
      ignore = true;
    };
  }, [trip.id, trip.currency, supabase, syncTick, online]);
  const [sort, setSort] = useState("All votes");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const scheduled = (p: SavedPlace) => items.some((i) => i.place_id === p.id);
  const waiting = (p: SavedPlace) => !p.votes?.some((v) => v.user_id === currentUserId);
  const matches = places.filter((p) =>
    sort === "Everyone agrees"
      ? yes(p) === memberCount
      : sort === "My vote needed"
        ? waiting(p)
        : sort === "Unscheduled"
          ? !scheduled(p)
          : sort === "Undecided"
            ? yes(p) <= memberCount / 2 && (p.votes?.length ?? 0) - yes(p) <= memberCount / 2
            : true,
  );
  if (sort === "Most voted") matches.sort((a, b) => yes(b) - yes(a));
  const filtered =
    filter === "all"
      ? matches
      : filter === "needed"
        ? matches.filter((p) => p.booking_status === "needed")
        : matches.filter((p) => p.category === filter);

  return (
    <div
      style={{
        height: "100%",
        minHeight: 0,
        overflowY: "auto",
        paddingBottom: "calc(var(--tab-height) + 80px)",
      }}
    >
      <div className="trip-status">
        <div style={{ flex: "1 1 290px" }}>
          <h3>{tr("Trip progress", "Kemajuan perjalanan", "行程进度")}</h3>
          <p>
            {places.filter(waiting).length} {tr("awaiting your vote", "menunggu undi", "待投票")} ·{" "}
            {places.filter((p) => p.booking_status === "needed").length}{" "}
            {tr("need booking", "perlu ditempah", "待预订")} · {places.filter(scheduled).length}/{places.length}{" "}
            {tr("planned", "dirancang", "已安排")}
          </p>
          {online && summary && <p>{summary}</p>}
        </div>
        <select aria-label="Group decisions" value={sort} onChange={(e) => setSort(e.target.value)}>
          {["All votes", "Most voted", "Everyone agrees", "My vote needed", "Undecided", "Unscheduled"].map(
            (v) => (
              <option key={v} value={v}>
                {votes[v]}
              </option>
            ),
          )}
        </select>
        {alerts}
        <button onClick={onPlan}>{tr("Plan days", "Rancang", "规划行程")} →</button>
      </div>
      <p role="status" style={{ textAlign: "center" }}>
        {notice}
      </p>
      <div
        style={{
          display: "flex",
          gap: "8px",
          padding: "16px 20px",
          overflowX: "auto",
          scrollbarWidth: "none",
        }}
      >
        {CATEGORIES.map((cat) => (
          <button
            key={cat.value}
            id={`filter-${cat.value}`}
            onClick={() => setFilter(cat.value)}
            style={{
              padding: "7px 16px",
              borderRadius: "99px",
              border: "1px solid",
              fontSize: "13px",
              fontWeight: 500,
              cursor: "pointer",
              whiteSpace: "nowrap",
              transition: "all 0.18s",
              background: filter === cat.value ? "var(--accent-dim)" : "transparent",
              borderColor: filter === cat.value ? "var(--accent)" : "var(--border)",
              color: filter === cat.value ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {tr(
              cat.label,
              {
                all: "Semua",
                stay: "Inap",
                eat: "Makan",
                do: "Aktiviti",
                other: "Lain",
                needed: "Perlu ditempah",
              }[cat.value],
              { all: "全部", stay: "住宿", eat: "餐饮", do: "活动", other: "其他", needed: "待预订" }[cat.value],
            )}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "60px 24px",
            color: "var(--text-muted)",
          }}
        >
          <p style={{ fontSize: "32px", marginBottom: "12px", opacity: 0.4 }}>◈</p>
          <p
            style={{
              fontFamily: "var(--font-serif)",
              fontSize: "18px",
              color: "var(--text)",
              marginBottom: "8px",
            }}
          >
            {places.length ? "No matches" : "Nothing saved yet"}
          </p>
          <p style={{ fontSize: "14px" }}>
            {places.length
              ? "Try another filter."
              : filter === "all"
                ? "Add the first place to get started."
                : filter === "needed"
                  ? "Nothing needs booking."
                  : `No ${filter} spots saved yet.`}
          </p>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: "16px",
            padding: "0 20px",
          }}
        >
          {filtered.map((place, i) => (
            <div key={place.id} className="animate-fade-up" style={{ animationDelay: `${i * 40}ms` }}>
              <PlaceCard
                place={place}
                currentUserId={currentUserId}
                memberCount={memberCount}
                onVoteChanged={onVoteChanged}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: 10,
                  fontSize: 13,
                }}
              >
                <span>
                  {place.votes?.length ?? 0}/{memberCount} {tr("voted", "mengundi", "已投票")}
                </span>
                <select
                  className="btn btn-ghost btn-sm"
                  aria-label={"Schedule " + place.title}
                  disabled={!online || busy}
                  value=""
                  onChange={async (e) => {
                    const day = Number(e.target.value);
                    if (!day) return;
                    setBusy(true);
                    const added = await addPlaceToDay(supabase, trip.id, place.id, day, items);
                    if (added) await reload();
                    setNotice(added ? place.title + " added to day " + day : "Could not schedule this place.");
                    setBusy(false);
                  }}
                >
                  <option value="">
                    {scheduled(place)
                      ? tr("Scheduled ✓", "Dijadualkan ✓", "已安排 ✓")
                      : tr("+ Add to day", "+ Jadualkan", "+ 加入行程")}
                  </option>
                  {Array.from({ length: tripTotalDays(trip) }, (_, i) => (
                    <option
                      key={i}
                      value={i + 1}
                      disabled={items.some((x) => x.place_id === place.id && x.day_index === i + 1)}
                    >
                      Day {i + 1}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* FAB */}
      <button
        id="add-place-fab"
        onClick={() => setShowAdd(true)}
        disabled={!online}
        style={{
          position: "fixed",
          bottom: "calc(var(--tab-height) + 20px + env(safe-area-inset-bottom, 0px))",
          right: "20px",
          width: "52px",
          height: "52px",
          borderRadius: "50%",
          background: "var(--accent)",
          color: "#fffdf9",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "24px",
          border: "none",
          cursor: online ? "pointer" : "not-allowed",
          opacity: online ? 1 : 0.5,
          boxShadow: "0 4px 20px rgba(201,168,76,0.35)",
          transition: "transform 0.2s var(--ease-out)",
          zIndex: 30,
          fontWeight: 300,
        }}
        title={online ? "Add a place" : "You're offline"}
      >
        +
      </button>

      {showAdd && hydrated && (
        <AddPlaceModal
          tripId={trip.id}
          initialUrl={sharedUrl}
          onClose={closeAdd}
          onSaved={() => {
            closeAdd();
            onPlaceAdded();
          }}
        />
      )}
    </div>
  );
}
