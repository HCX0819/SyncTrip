"use client";
import Link from "next/link";
import { useState } from "react";
import { MapPin } from "lucide-react";
import { useText } from "@/components/Language";
import type { TemplateSummary } from "@/lib/types";
import { templateStats } from "@/lib/templates";
function TemplateCard({ template }: { template: TemplateSummary }) {
  return (
    <Link href={`/templates/${template.id}`} style={{ textDecoration: "none" }}>
      <article className="card trip-card" style={{ overflow: "hidden", cursor: "pointer" }}>
        <div
          style={{
            height: 140,
            background: template.cover_url
              ? `url(${template.cover_url}) center/cover`
              : "linear-gradient(135deg, #e7c9a9 0%, #b85c38 100%)",
          }}
        />
        <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: "6px" }}>
          <h3
            style={{
              fontFamily: "var(--font-serif)",
              fontSize: "20px",
              fontWeight: 500,
              color: "var(--text)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {template.name}
          </h3>
          <p
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              color: "var(--text-muted)",
              fontSize: "13px",
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}
          >
            <MapPin size={14} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            {template.destination}
          </p>
          <p style={{ color: "var(--text-muted)", fontSize: "12px" }}>{templateStats(template)}</p>
        </div>
      </article>
    </Link>
  );
}

export default function TemplateExplorer({ templates }: { templates: TemplateSummary[] }) {
  const t = useText();
  const [query, setQuery] = useState(""),
    [duration, setDuration] = useState("all");
  const results = templates.filter(
    (x) =>
      [x.destination, x.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()) &&
      (duration === "all" ||
        (x.day_count != null &&
          (duration === "short"
            ? x.day_count <= 3
            : duration === "week"
              ? x.day_count >= 4 && x.day_count <= 7
              : x.day_count > 7))),
  );
  return (
    <>
      <Link href="/dashboard" className="btn btn-ghost btn-sm">
        ← {t("Back", "Kembali", "返回")}
      </Link>
      <h1 style={{ fontSize: 34, margin: "24px 0 10px" }}>
        {t("Community templates", "Templat komuniti", "社区模板")}
      </h1>
      <p>
        {t(
          "Find a shared itinerary and make your own copy.",
          "Cari jadual perjalanan dan buat salinan anda sendiri.",
          "搜索社区行程并创建自己的副本。",
        )}
      </p>
      <div className="kit-row" style={{ margin: "24px 0" }}>
        <label>
          {t("Search", "Cari", "搜索")}
          <input
            className="input"
            type="search"
            placeholder={t("City or trip name", "Bandar atau nama perjalanan", "城市或行程名称")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          {t("Duration", "Tempoh", "行程天数")}
          <select
            className="input"
            style={{ marginTop: 4 }}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          >
            <option value="all">{t("Any length", "Semua", "全部")}</option>
            <option value="short">1–3</option>
            <option value="week">4–7</option>
            <option value="long">8+</option>
          </select>
        </label>
      </div>
      {results.length === 0 && (
        <p role="status">
          {!templates.length
            ? t("No shared trips yet.", "Belum ada perjalanan dikongsi.", "暂无共享行程。")
            : t(
                "No matches. Try another city or duration.",
                "Tiada hasil. Cuba bandar atau tempoh lain.",
                "暂无匹配结果，请换个城市或天数。",
              )}
        </p>
      )}
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(260px,100%),1fr))", gap: 16 }}
      >
        {results.map((template) => (
          <TemplateCard key={template.id} template={template} />
        ))}
      </div>
    </>
  );
}
