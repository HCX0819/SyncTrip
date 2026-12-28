"use client";
import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { translator, type Locale } from "@/lib/language";
export const Language = createContext<Locale>("en");
export function useText() {
  return translator(useContext(Language));
}
export function LanguagePicker() {
  const locale = useContext(Language),
    router = useRouter();
  return (
    <select
      aria-label="Language"
      className="lang-choice"
      value={locale}
      onChange={(e) => {
        document.cookie = "synctrip-lang=" + e.target.value + "; Max-Age=31536000; Path=/; SameSite=Lax";
        router.refresh();
      }}
    >
      <option value="en">English</option>
      <option value="ms">Bahasa Melayu</option>
      <option value="zh">简体中文</option>
    </select>
  );
}

export function LanguageProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Language.Provider value={locale}>{children}</Language.Provider>;
}
