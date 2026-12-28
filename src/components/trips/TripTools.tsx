"use client";
import { useState } from "react";
import Link from "next/link";
import { Sparkles, Compass } from "lucide-react";
import { LanguagePicker, useText } from "@/components/Language";
import { useItineraryItems } from "@/lib/useItineraryItems";
import { addPlaceToDay, tripTotalDays } from "@/lib/itinerary";
import { tripDayDate } from "@/lib/dates";
import { useWeather } from "@/lib/useWeather";
import { dateKey } from "@/lib/weather";
import { likelyIndoors, recommendations } from "@/lib/picks";
import type { Trip, TripMember, SavedPlace } from "@/lib/types";
import DatePoll from "./DatePoll";
import Tickets from "./Tickets";
export default function TripTools({
  trip,
  places,
  members,
  currentUserId,
  online,
  syncTick,
  onPlan,
}: {
  trip: Trip;
  places: SavedPlace[];
  members: TripMember[];
  currentUserId: string;
  online: boolean;
  syncTick: number;
  onPlan: (day: number) => void;
}) {
  const t = useText();
  const [selected, setDay] = useState(1),
    [adding, setAdding] = useState(false),
    [notice, setNotice] = useState("");
  const { items, supabase, reload, loaded } = useItineraryItems(trip.id, syncTick);
  const total = tripTotalDays(trip),
    day = Math.min(selected, total);
  const date = tripDayDate(trip.start_date, day);
  const forecast = useWeather(trip.id, trip.start_date, trip.end_date);
  const rain = date ? forecast?.get(dateKey(date))?.rain : null;
  const rainy = (rain ?? 0) >= 50;
  const picks = recommendations(places, items, day, date?.getDay(), rainy);
  return (
    <div className="tool-scroll">
      <div className="tools">
        <div className="kit-row">
          <h1>{t("Trip tools", "Alat perjalanan", "旅行工具")}</h1>
          <LanguagePicker />
        </div>
        <div className="kit-columns">
          <div>
            {online ? (
              <DatePoll trip={trip} members={members} uid={currentUserId} tick={syncTick} />
            ) : (
              <p>
                {t(
                  "Connect to see polls and files.",
                  "Sambung untuk melihat undian dan fail.",
                  "联网后查看投票和文件。",
                )}
              </p>
            )}
          </div>
          <div>
            <section className="kit-card">
              <h2>
                <Sparkles />
                {t("Group picks", "Pilihan kumpulan", "小组推荐")}
              </h2>
              <p>
                {t(
                  "Ranked on this device using votes, similar interests and nearby stops.",
                  "Disusun pada peranti ini mengikut undi, minat dan jarak.",
                  "根据投票、相似偏好和距离在本机排序。",
                )}
              </p>
              <div className="kit-row">
                <select
                  disabled={adding}
                  aria-label={t("Day", "Hari", "日期")}
                  value={day}
                  onChange={(e) => {
                    setDay(Number(e.target.value));
                    setNotice("");
                  }}
                >
                  {Array.from({ length: total }, (_, i) => (
                    <option value={i + 1} key={i}>
                      {t("Day", "Hari", "第")} {i + 1}
                    </option>
                  ))}
                </select>
                <button onClick={() => onPlan(day)}>{t("View itinerary", "Lihat jadual", "查看行程")} →</button>
              </div>
              {rainy && (
                <p>
                  ☂ {rain}% ·{" "}
                  {t(
                    "Indoor options get priority. Check before visiting.",
                    "Pilihan dalaman diutamakan. Semak sebelum pergi.",
                    "优先推荐室内活动，请提前确认。",
                  )}
                </p>
              )}
              {!loaded && <p>{t("Waiting for the itinerary…", "Menunggu jadual…", "正在读取行程…")}</p>}
              {loaded && picks.length === 0 && (
                <p>
                  {t(
                    "No more suggestions for this day. Save more places to explore.",
                    "Tiada cadangan lagi. Simpan lebih banyak tempat.",
                    "当天暂无推荐，请先收藏地点。",
                  )}
                </p>
              )}
              {loaded &&
                picks.map(({ place, votes, affinity, distance }) => (
                  <div key={place.id} className="kit-row">
                    <div>
                      <strong>
                        {rainy && likelyIndoors(place) ? "☂ " : ""}
                        {place.title}
                      </strong>
                      <p>
                        ♥ {votes} {distance != null && " · " + (distance / 1000).toFixed(1) + " km"}{" "}
                        {affinity > 0 && t("· Similar to favorites", "· Mirip kegemaran", "· 类似收藏")}
                      </p>
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={!online || adding || !loaded}
                      onClick={async () => {
                        setAdding(true);
                        try {
                          const added = await addPlaceToDay(supabase, trip.id, place.id, day, items);
                          if (added) await reload();
                          setNotice(
                            added
                              ? "✓ " + place.title + " · " + t("Day ", "Hari ", "第") + day
                              : t("Could not add stop.", "Gagal menambah tempat.", "添加失败。"),
                          );
                        } finally {
                          setAdding(false);
                        }
                      }}
                    >
                      + {t("Add", "Tambah", "添加")}
                    </button>
                  </div>
                ))}
              {notice && <p role="status">{notice}</p>}
            </section>
            {online && <Tickets tripId={trip.id} />}
            <section className="kit-card">
              <h2>
                <Compass />
                {t("Explore nearby", "Terokai sekitar", "探索附近")}
              </h2>
              <p>
                {t(
                  "Search Google Maps. Confirm details with each venue.",
                  "Cari di Google Maps. Sahkan maklumat dengan premis.",
                  "在 Google 地图中搜索，请联系商家核实详情。",
                )}
              </p>
              <div className="kit-row">
                {[
                  ["halal restaurants", t("Halal food", "Makanan halal", "清真餐厅")],
                  ["prayer rooms", t("Prayer rooms", "Surau", "祈祷室")],
                  ["indoor activities", t("Indoor activities", "Aktiviti dalaman", "室内活动")],
                ].map(([query, label]) => (
                  <a
                    key={query}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-ghost btn-sm"
                    href={
                      "https://www.google.com/maps/search/?api=1&query=" +
                      encodeURIComponent(query + " " + trip.destination)
                    }
                  >
                    {label} ↗
                  </a>
                ))}
              </div>
            </section>
            <Link href="/templates" className="kit-card">
              <h2>
                <Compass />
                {t("Community templates", "Templat komuniti", "社区模板")} →
              </h2>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
