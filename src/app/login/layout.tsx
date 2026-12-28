import { cookies } from "next/headers";
import { localeOf } from "@/lib/language";
import { LanguageProvider } from "@/components/Language";
export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  const locale = localeOf((await cookies()).get("synctrip-lang")?.value);
  return (
    <LanguageProvider locale={locale}>
      <div lang={locale}>{children}</div>
    </LanguageProvider>
  );
}
