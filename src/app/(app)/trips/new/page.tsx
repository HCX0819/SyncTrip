"use client";

import { useText } from "@/components/Language";
import { COMMON_CURRENCIES } from "@/lib/settle";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// "kyoto" → "Kyoto"; leaves the rest as typed ("iPhone tour", "NYC").
function capitalizeFirst(value: string) {
  const s = value.trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function NewTripPage() {
  const t = useText();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({
    currency: "USD",
    name: "",
    destination: "",
    start_date: "",
    end_date: "",
  });
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: id, error } = await supabase.rpc("create_trip_with_currency", {
        p_currency: form.currency,
        p_name: capitalizeFirst(form.name),
        p_destination: capitalizeFirst(form.destination),
        p_start: form.start_date || null,
        p_end: form.end_date || null,
      });
      if (error || !id) {
        setError(error?.message ?? "Could not create trip");
        return;
      }
      router.push("/trips/" + id);
    });
  }

  return (
    <div
      style={{
        minHeight: "100dvh",
        padding: "60px 24px 120px",
        maxWidth: 560,
        margin: "0 auto",
      }}
    >
      {/* Back */}
      <button
        id="back-btn"
        className="btn btn-ghost btn-sm"
        style={{ marginBottom: "32px" }}
        onClick={() => router.back()}
      >
        ← {t("Back", "Kembali", "返回")}
      </button>

      <h1
        style={{
          fontFamily: "var(--font-serif)",
          fontSize: "32px",
          fontWeight: 400,
          marginBottom: "8px",
        }}
      >
        {t("New trip", "Perjalanan baharu", "新建旅程")}
      </h1>
      <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "40px" }}>
        {t(
          "Choose a destination. You can poll friends for dates later.",
          "Pilih destinasi. Undi tarikh bersama rakan kemudian.",
          "选择目的地，之后可邀请好友投票决定日期。",
        )}
      </p>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        <div>
          <label
            htmlFor="trip-name"
            style={{
              display: "block",
              fontSize: "13px",
              color: "var(--text-muted)",
              marginBottom: "8px",
              letterSpacing: "0.05em",
            }}
          >
            {t("TRIP NAME", "NAMA PERJALANAN", "旅程名称")}
          </label>
          <input
            id="trip-name"
            className="input"
            name="name"
            placeholder="e.g. Tokyo in spring"
            value={form.name}
            onChange={handleChange}
            required
          />
        </div>

        <div>
          <label
            htmlFor="destination"
            style={{
              display: "block",
              fontSize: "13px",
              color: "var(--text-muted)",
              marginBottom: "8px",
              letterSpacing: "0.05em",
            }}
          >
            {t("DESTINATION", "DESTINASI", "目的地")}
          </label>
          <input
            id="destination"
            className="input"
            name="destination"
            placeholder="e.g. Tokyo, Japan"
            value={form.destination}
            onChange={handleChange}
            required
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div>
            <label
              htmlFor="start-date"
              style={{
                display: "block",
                fontSize: "13px",
                color: "var(--text-muted)",
                marginBottom: "8px",
                letterSpacing: "0.05em",
              }}
            >
              {t("FROM", "DARI", "开始")}
            </label>
            <input
              id="start-date"
              className="input"
              type="date"
              name="start_date"
              value={form.start_date}
              onChange={handleChange}
              style={{ colorScheme: "light" }}
            />
          </div>
          <div>
            <label
              htmlFor="end-date"
              style={{
                display: "block",
                fontSize: "13px",
                color: "var(--text-muted)",
                marginBottom: "8px",
                letterSpacing: "0.05em",
              }}
            >
              {t("TO", "HINGGA", "结束")}
            </label>
            <input
              id="end-date"
              className="input"
              type="date"
              name="end_date"
              value={form.end_date}
              onChange={handleChange}
              min={form.start_date}
              style={{ colorScheme: "light" }}
            />
          </div>
        </div>

        <label>
          {t("Trip currency", "Mata wang perjalanan", "结算货币")}
          <select
            className="input"
            value={form.currency}
            onChange={(e) => setForm({ ...form, currency: e.target.value })}
          >
            {COMMON_CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {error && <p style={{ color: "var(--red)", fontSize: "13px" }}>{error}</p>}

        <button
          id="create-trip-btn"
          className="btn btn-primary btn-full"
          type="submit"
          disabled={isPending}
          style={{ marginTop: "8px" }}
        >
          {isPending
            ? t("Creating…", "Mencipta…", "创建中…")
            : t("Create trip →", "Cipta perjalanan →", "创建旅程 →")}
        </button>
      </form>
    </div>
  );
}
