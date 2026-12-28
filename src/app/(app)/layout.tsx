import { cookies } from "next/headers";
import { localeOf } from "@/lib/language";
import { LanguageProvider } from "@/components/Language";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BottomTabBar from "@/components/layout/BottomTabBar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const locale = localeOf((await cookies()).get("synctrip-lang")?.value);
  return (
    <LanguageProvider locale={locale}>
      <div lang={locale} className="noir-canvas" style={{ display: "flex", flexDirection: "column" }}>
        <main style={{ flex: 1 }}>{children}</main>
        <BottomTabBar />
      </div>
    </LanguageProvider>
  );
}
