export type Locale = "en" | "ms" | "zh";
export const localeOf = (value?: string): Locale => (value === "ms" || value === "zh" ? value : "en");
export const translator = (locale: Locale) => (en: string, ms: string, zh: string) =>
  locale === "ms" ? ms : locale === "zh" ? zh : en;
