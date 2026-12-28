"use client";
import { useEffect, useRef, useState } from "react";
import { ScanLine } from "lucide-react";
import { receiptTotal } from "@/lib/receipt";
import { useText } from "@/components/Language";
export default function ReceiptScan({
  currency,
  onUse,
}: {
  currency: string;
  onUse: (currency: string, amount: string) => void;
}) {
  const [result, setResult] = useState<ReturnType<typeof receiptTotal>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const task = useRef(0);
  const workerRef = useRef<import("tesseract.js").Worker | null>(null);
  const t = useText();
  useEffect(
    () => () => {
      task.current++;
      void workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );
  async function scan(file: File) {
    const id = ++task.current;
    setResult(null);
    setError("");
    setBusy(true);
    let worker: import("tesseract.js").Worker | undefined;
    try {
      if (file.size > 10 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        setError(
          t(
            "Choose a JPG, PNG or WebP up to 10 MB.",
            "Pilih JPG, PNG atau WebP sehingga 10 MB.",
            "请选择不超过 10 MB 的 JPG、PNG 或 WebP。",
          ),
        );
        return;
      }
      const { createWorker, OEM } = await import("tesseract.js");
      const root = location.origin + "/ocr/";
      worker = await createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: root + "worker.min.js",
        workerBlobURL: false,
        corePath: root + "tesseract-core-lstm.wasm.js",
        langPath: root.slice(0, -1),
        cacheMethod: "none",
        errorHandler: () => {},
      });
      if (task.current !== id) return;
      workerRef.current = worker;
      const { data } = await worker.recognize(file);
      if (id !== task.current) return;
      const found = receiptTotal(data.text, currency);
      if (found) setResult(found);
      else
        setError(
          t(
            "No clear total found. Enter the amount below.",
            "Jumlah tidak ditemui. Masukkan amaun di bawah.",
            "未找到总额，请手动输入。",
          ),
        );
    } catch {
      setError(
        t(
          "Scan failed. Try a clearer photo or enter the amount.",
          "Imbasan gagal. Cuba foto lain atau masukkan amaun.",
          "扫描失败，请重试或手动输入。",
        ),
      );
    } finally {
      if (id === task.current) {
        setBusy(false);
        workerRef.current = null;
      }
      await worker?.terminate();
    }
  }
  return (
    <div className="scan-box">
      <label>
        <ScanLine size={19} />
        {busy ? t("Reading receipt…", "Mengimbas…", "扫描中…") : t("Scan receipt", "Imbas resit", "扫描收据")}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void scan(f);
          }}
        />
      </label>
      <small>
        {t(
          "Read on this device. Check the currency before saving.",
          "Dibaca pada peranti ini. Semak mata wang sebelum menyimpan.",
          "在本机识别，保存前请核对币种。",
        )}
      </small>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div className="kit-row">
          <span>{result.line}</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              onUse(result.currency, result.amount);
              setResult(null);
            }}
          >
            {t("Use", "Guna", "使用")} {result.currency} {result.amount}
          </button>
        </div>
      )}
    </div>
  );
}
