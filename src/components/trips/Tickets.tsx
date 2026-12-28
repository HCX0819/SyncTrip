"use client";
import { useState, useEffect, useCallback } from "react";
import { LockKeyhole, Download, Trash2 } from "lucide-react";
import { useText } from "@/components/Language";
import { createClient } from "@/lib/supabase/client";
type Ticket = { id: string; filename: string; mime: string };
const maxSize = 2 * 1024 * 1024;
export default function Tickets({ tripId }: { tripId: string }) {
  const t = useText();
  const [db] = useState(() => createClient());
  const [files, setFiles] = useState<Ticket[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await db
      .from("personal_tickets")
      .select("id,filename,mime")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    setFiles(data);
  }, [db, tripId]);
  useEffect(() => {
    const timer = setTimeout(() => load().catch(() => setError("Could not load documents.")), 0);
    return () => clearTimeout(timer);
  }, [load]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch {
      setError(t("Could not complete that action. Please try again.", "Sila cuba lagi.", "操作失败，请重试。"));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    if (
      !["application/pdf", "image/jpeg", "image/png"].includes(file.type) ||
      file.size > maxSize ||
      !file.size ||
      file.name.length > 150
    ) {
      setError(
        t(
          "Use a PDF, JPG or PNG up to 2 MB with a short filename.",
          "Gunakan PDF, JPG atau PNG sehingga 2 MB.",
          "请选择不超过2 MB的 PDF、JPG 或 PNG 文件。",
        ),
      );
      return;
    }
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const { error } = await db
      .from("personal_tickets")
      .insert({ trip_id: tripId, filename: file.name, mime: file.type, content });
    if (error) throw error;
    await load();
  }
  async function download(file: Ticket) {
    const { data, error } = await db.rpc("read_ticket", { ticket_id: file.id });
    if (error || !data) throw Error();
    const blob = new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))], { type: file.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <section className="kit-card">
      <h2>
        <LockKeyhole />
        {t("My travel documents", "Dokumen perjalanan saya", "我的旅行文件")}
      </h2>
      <p>
        {t(
          "Only you can open these files. Leaving the trip deletes them. Keep a separate copy.",
          "Hanya anda boleh membuka fail ini. Simpan salinan sebelum keluar daripada perjalanan.",
          "仅本人可打开，退出旅程时文件会删除，请另行备份。",
        )}
      </p>
      <label className="upload-ticket">
        {t("Add ticket or reservation", "Tambah tiket atau tempahan", "添加票据或预订单")}
        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void run(() => upload(file));
          }}
        />
        <small>PDF · JPG · PNG · 2 MB</small>
      </label>
      {busy && <p role="status">…</p>}
      {error && <p role="alert">{error}</p>}
      {files.map((f) => (
        <div key={f.id} className="kit-row">
          <button className="kit-download" disabled={busy} onClick={() => run(() => download(f))}>
            <Download size={16} />
            {f.filename}
          </button>
          <button
            disabled={busy}
            aria-label={t("Delete", "Padam", "删除") + " " + f.filename}
            onClick={() => {
              if (confirm(t("Delete permanently?", "Padam selama-lamanya?", "永久删除？")))
                void run(async () => {
                  const { error } = await db
                    .from("personal_tickets")
                    .delete()
                    .eq("id", f.id)
                    .select("id")
                    .single();
                  if (error) throw error;
                  await load();
                });
            }}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
