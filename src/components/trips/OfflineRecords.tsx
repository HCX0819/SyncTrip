"use client";
import { useState } from "react";
import { loadTripSnapshot, formatSavedAt } from "@/lib/tripSnapshot";
import { formatMoney } from "@/lib/settle";
import type { Trip } from "@/lib/types";
export default function OfflineRecords({ tab, trip }: { tab: "expenses" | "lists"; trip: Trip }) {
  const [copy] = useState(() => loadTripSnapshot(trip.id));
  const updated = copy?.updated[tab];
  return (
    <section style={{ overflowY: "auto", padding: 24 }}>
      <h2>{tab === "lists" ? "Checklists" : "Expenses"}</h2>
      <p>
        {updated ? "Read only · Saved " + formatSavedAt(updated) : "Open this tab while online to save a copy."}
      </p>
      {tab === "lists"
        ? copy?.lists?.map((x) => (
            <div key={x.id} className="plan-tools">
              {x.done ? "✓" : "○"} {x.title} · {x.list}
            </div>
          ))
        : copy?.expenses?.map((x) => (
            <div key={x.id} className="plan-tools">
              {x.description} · {x.spent_on} <b>{formatMoney(x.amount_cents, trip.currency ?? "USD")}</b>
            </div>
          ))}
    </section>
  );
}
