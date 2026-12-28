"use client";
import { useState } from "react";
import { useText } from "@/components/Language";
import { Share2 } from "lucide-react";
export default function SharePreview({ message }: { message: string }) {
  const t = useText();
  const [copy, setCopy] = useState("");
  return (
    <details className="share-preview" onToggle={() => setCopy("")}>
      <summary>
        <Share2 size={15} /> {t("Share summary", "Kongsi ringkasan", "分享摘要")}
      </summary>
      <pre>{message}</pre>
      <div className="kit-row">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message);
              setCopy(t("Copied", "Disalin", "已复制"));
            } catch {
              setCopy(t("Select the text to copy it.", "Pilih teks untuk disalin.", "请选择文字复制。"));
            }
          }}
        >
          {t("Copy", "Salin", "复制")}
        </button>
        {message.length < 1500 ? (
          <a
            className="btn btn-primary btn-sm"
            target="_blank"
            rel="noopener noreferrer"
            href={"https://wa.me/?text=" + encodeURIComponent(message)}
          >
            WhatsApp ↗
          </a>
        ) : (
          <small>
            {t("Copy long summaries manually.", "Salin ringkasan panjang secara manual.", "长摘要请手动复制。")}
          </small>
        )}
        <span role="status">{copy}</span>
      </div>
    </details>
  );
}
