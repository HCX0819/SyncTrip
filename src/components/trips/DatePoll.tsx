"use client";
import { useState, useEffect, useCallback, useRef, useContext } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Trash2 } from "lucide-react";
import { Language, useText } from "@/components/Language";
import { createClient } from "@/lib/supabase/client";
import { parseDateOnly, tripDayCount } from "@/lib/dates";
import type { Trip, TripMember } from "@/lib/types";
type Answer = "yes" | "maybe" | "no";
type Option = {
  id: string;
  author: string;
  starts: string;
  ends: string;
  date_responses: { user_id: string; answer: Answer }[];
};
export default function DatePoll({
  trip,
  members,
  uid,
  tick,
}: {
  trip: Trip;
  members: TripMember[];
  uid: string;
  tick: number;
}) {
  const t = useText(),
    lang = useContext(Language),
    router = useRouter();
  const [db] = useState(() => createClient());
  const [options, setOptions] = useState<Option[] | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [starts, setStart] = useState(""),
    [ends, setEnd] = useState("");
  const owner = members.some((m) => m.user_id === uid && m.role === "owner");
  const request = useRef(0);
  const load = useCallback(async () => {
    const seq = ++request.current;
    const { data, error } = await db
      .from("trip_dates")
      .select("id,author,starts,ends,date_responses(user_id,answer)")
      .eq("trip_id", trip.id)
      .order("starts");
    if (seq !== request.current) return;
    if (error) {
      setError("Could not load date options.");
      return;
    }
    setOptions(data as Option[]);
  }, [trip.id, db]);
  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => {
      clearTimeout(timer);
      request.current++;
    };
  }, [load, tick]);
  async function change(query: PromiseLike<{ error: { message: string } | null }>, after?: () => void) {
    setBusy(true);
    setError("");
    try {
      const { error } = await query;
      if (error) {
        setError(error.message);
        return;
      }
      after?.();
      await load();
    } catch {
      setError("Please reconnect and try again.");
    } finally {
      setBusy(false);
    }
  }
  const labels = {
    yes: t("Yes", "Ya", "可以"),
    maybe: t("Maybe", "Mungkin", "待定"),
    no: t("No", "Tidak", "不行"),
  };
  const date = (s: string) =>
    parseDateOnly(s)?.toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
  return (
    <section className="kit-card">
      <h2>
        <CalendarDays />
        {t("Find dates together", "Pilih tarikh bersama", "一起选日期")}
      </h2>
      <p>
        {t(
          "Suggest up to 30 days. Everyone in the trip can see your answer.",
          "Cadangkan sehingga 30 hari. Semua ahli boleh melihat jawapan anda.",
          "可提议最多30天，同行成员可见投票。",
        )}
      </p>
      <form
        className="kit-row"
        onSubmit={(e) => {
          e.preventDefault();
          const count = tripDayCount(starts, ends);
          if (!count || count < 1 || count > 30) {
            setError(t("Choose 1–30 days.", "Pilih 1–30 hari.", "请选择1至30天。"));
            return;
          }
          void change(db.from("trip_dates").insert({ trip_id: trip.id, starts, ends }), () => {
            setStart("");
            setEnd("");
          });
        }}
      >
        <label>
          {t("From", "Dari", "开始")}
          <input
            type="date"
            required
            className="input"
            value={starts}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          {t("To", "Hingga", "结束")}
          <input
            type="date"
            required
            className="input"
            min={starts}
            value={ends}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <button className="btn btn-primary btn-sm" disabled={busy}>
          {t("Suggest", "Cadangkan", "提议")}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {!options && !error && <p>…</p>}
      {options?.map((o) => {
        const answers = o.date_responses,
          answer = answers.find((a) => a.user_id === uid)?.answer;
        const chosen = trip.start_date === o.starts && trip.end_date === o.ends;
        const yes = answers.filter((a) => a.answer === "yes").length;
        return (
          <div className="poll-option" key={o.id}>
            <div className="kit-row">
              <strong>
                {date(o.starts)} – {date(o.ends)}
              </strong>
              {(owner || o.author === uid) && (
                <button
                  aria-label={t("Remove dates", "Padam tarikh", "删除日期")}
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t("Remove these dates and votes?", "Padam tarikh dan undian ini?", "删除日期和投票？"),
                      )
                    )
                      void change(db.from("trip_dates").delete().eq("id", o.id).select("id").single());
                  }}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
            <div className="kit-row">
              {(["yes", "maybe", "no"] as const).map((v) => (
                <button
                  key={v}
                  aria-pressed={answer === v}
                  disabled={busy}
                  onClick={() =>
                    change(
                      db
                        .from("date_responses")
                        .upsert(
                          { trip_id: trip.id, option_id: o.id, user_id: uid, answer: v },
                          { onConflict: "option_id,user_id" },
                        ),
                    )
                  }
                >
                  {labels[v]} · {answers.filter((a) => a.answer === v).length}
                </button>
              ))}
            </div>
            <details>
              <summary>
                {yes}/{members.length} {t("available", "boleh hadir", "有空")}
              </summary>
              {members.map((m) => {
                const response = answers.find((x) => x.user_id === m.user_id);
                return (
                  <p key={m.user_id}>
                    {m.profile?.display_name || "—"} · {response ? labels[response.answer] : "—"}
                  </p>
                );
              })}
            </details>
            {chosen ? (
              <strong>✓ {t("Trip dates", "Tarikh perjalanan", "已选日期")}</strong>
            ) : (
              owner && (
                <button
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "Replace trip dates? Existing stops keep their day numbers. Check your reservations.",
                          "Tukar tarikh perjalanan? Semak semula tempahan.",
                          "替换行程日期？请核对预订时间。",
                        ),
                      )
                    )
                      void change(
                        db
                          .from("trips")
                          .update({ start_date: o.starts, end_date: o.ends })
                          .eq("id", trip.id)
                          .select("id")
                          .single(),
                        () => router.refresh(),
                      );
                  }}
                >
                  {t("Set trip dates", "Tetapkan tarikh", "设为行程日期")}
                </button>
              )
            )}
          </div>
        );
      })}
    </section>
  );
}
