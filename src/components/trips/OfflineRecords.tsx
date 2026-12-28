"use client";
import { useText } from "@/components/Language";
import { pendingChecks, writeChecks } from "@/lib/pendingChecks";
import { useState } from "react";
import { loadTripSnapshot, formatSavedAt } from "@/lib/tripSnapshot";
import { formatMoney } from "@/lib/settle";
import type { Trip } from "@/lib/types";
export default function OfflineRecords({
  tab,
  trip,
  user,
}: {
  user: string;
  tab: "expenses" | "lists";
  trip: Trip;
}) {
  const [copy] = useState(() => loadTripSnapshot(trip.id));
  const t = useText();
  const [queued, setQueued] = useState<string[]>(() => {
    try {
      return pendingChecks(trip.id, user);
    } catch {
      return [];
    }
  });
  const [error, setError] = useState(false);
  function toggle(id: string) {
    try {
      const ids = pendingChecks(trip.id, user);
      const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      writeChecks(trip.id, user, next);
      setQueued(next);
      setError(false);
    } catch {
      setError(true);
    }
  }
  const updated = copy?.updated[tab];
  return (
    <section style={{ overflowY: "auto", padding: 24 }}>
      <h2>{tab === "lists" ? "Checklists" : "Expenses"}</h2>
      <p>
        {updated
          ? (tab === "lists" ? t("Saved ", "Disimpan ", "已保存 ") : "Read only · Saved ") + formatSavedAt(updated)
          : "Open this tab while online to save a copy."}
      </p>
      {error && (
        <p role="alert">
          {t("Could not save on this device.", "Tidak dapat disimpan pada peranti.", "无法保存到此设备。")}
        </p>
      )}
      {tab === "lists" && updated && (
        <p role="status" style={{ marginBottom: 18 }}>
          {queued.length}{" "}
          {t(
            "pending. Reopen this trip online to sync before signing out.",
            "menunggu. Buka perjalanan ini dalam talian sebelum log keluar.",
            "项待同步。退出登录前请联网打开行程。",
          )}
        </p>
      )}
      {tab === "lists"
        ? copy?.lists?.map((x) => (
            <label key={x.id} className="plan-tools" style={{ display: "flex", alignItems: "center" }}>
              <input
                type="checkbox"
                checked={x.done || queued.includes(x.id)}
                disabled={x.done}
                onChange={() => toggle(x.id)}
              />
              {x.title} · {x.list}
              {queued.includes(x.id) && " ⏳"}
            </label>
          ))
        : copy?.expenses?.map((x) => (
            <div key={x.id} className="plan-tools">
              {x.description} · {x.spent_on} <b>{formatMoney(x.amount_cents, trip.currency ?? "USD")}</b>
            </div>
          ))}
    </section>
  );
}
