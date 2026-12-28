"use client";
import { useText } from "@/components/Language";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatMoney, centsToInput, parseMoney } from "@/lib/settle";
import type { Trip, Expense } from "@/lib/types";

export default function Budget({ trip, owner, spending }: { trip: Trip; owner: boolean; spending: Expense[] }) {
  const tr = useText();
  const currency = trip.currency ?? "USD";
  const money = (n: number) => formatMoney(n, currency);
  const limit = trip.budget_cents;
  const router = useRouter();
  const [input, setInput] = useState("");
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const groups = new Map<string, number>();
  let total = 0;
  for (const x of spending) {
    const key = x.category || "Other";
    total += x.amount_cents;
    groups.set(key, (groups.get(key) ?? 0) + x.amount_cents);
  }
  async function save() {
    const next = input.trim() ? parseMoney(input, currency) : null;
    if (input.trim() && !next) {
      setError("Enter a positive amount or clear the field.");
      return;
    }
    setBusy(true);
    const { data, error } = await createClient()
      .from("trips")
      .update({ budget_cents: next })
      .eq("id", trip.id)
      .eq("currency", currency)
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      setError("Budget not saved. Refresh and try again.");
      return;
    }
    setEdit(false);
    router.refresh();
  }
  return (
    <section className="journey-panel">
      <div className="journey-line">
        <strong>
          {tr("Group budget", "Bajet kumpulan", "团队预算")} · {currency}
        </strong>
        {owner && !edit && (
          <button
            onClick={() => {
              setError("");
              setInput(limit ? centsToInput(limit, currency) : "");
              setEdit(true);
            }}
          >
            {limit ? tr("Edit budget", "Ubah bajet", "修改预算") : tr("Set budget", "Tetapkan bajet", "设置预算")}
          </button>
        )}
      </div>
      {edit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label>
            {tr("Trip limit", "Had perbelanjaan", "预算上限")} ({currency})
            <input
              className="input"
              inputMode="decimal"
              placeholder="Leave blank to remove"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          </label>
          <div className="journey-line">
            <button disabled={busy}>{tr("Save", "Simpan", "保存")}</button>
            <button type="button" disabled={busy} onClick={() => setEdit(false)}>
              {tr("Cancel", "Batal", "取消")}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      <h2>
        {money(total)} {limit ? "/ " + money(limit) : tr("spent", "dibelanjakan", "已花费")}
      </h2>
      {!!limit && (
        <>
          <progress aria-label="Budget used" value={Math.min(total, limit)} max={limit} />
          <p role="status">
            {money(Math.abs(limit - total))}{" "}
            {total > limit ? tr("over budget", "melebihi bajet", "超出预算") : tr("remaining", "baki", "剩余")} ·{" "}
            {Math.round((total / limit) * 100)}% {tr("used", "digunakan", "已使用")}
          </p>
        </>
      )}
      {Array.from(groups)
        .sort((a, b) => b[1] - a[1])
        .map(([label, amount]) => (
          <div className="journey-line" key={label}>
            <span>{label}</span>
            <b>{money(amount)}</b>
          </div>
        ))}
    </section>
  );
}
