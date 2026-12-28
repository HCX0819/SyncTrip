import { parseMoney, centsToInput } from "./settle";
export function receiptTotal(text: string, fallback: string) {
  const rows = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  for (const line of rows.reverse()) {
    if (
      !/\b(?:grand total|total|amount due|balance due|jumlah(?: besar)?)\b/i.test(line) ||
      /\b(?:sub[\s-]*total|change|tax|discount|savings|service charge)\b/i.test(line)
    )
      continue;
    const unit = line
      .match(/\b(MYR|RM|JPY|THB|SGD|USD|EUR|GBP|CNY|IDR|HKD|AUD|KRW|INR)(?=\s|\d|$)|[€£]/i)?.[0]
      .toUpperCase();
    const currency = unit === "RM" ? "MYR" : unit === "€" ? "EUR" : unit === "£" ? "GBP" : unit || fallback;
    const raw = line.match(/\d[\d.,]*\d|\d/g)?.at(-1);
    if (!raw) continue;
    const cents = parseMoney(raw, currency);
    if (cents && cents < 1e11) return { currency, amount: centsToInput(cents, currency), line };
  }
  return null;
}
