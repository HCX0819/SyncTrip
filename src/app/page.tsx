import { cookies } from "next/headers";
import { localeOf } from "@/lib/language";
import { LanguageProvider } from "@/components/Language";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Welcome from "./Welcome";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  const locale = localeOf((await cookies()).get("synctrip-lang")?.value);
  return (
    <LanguageProvider locale={locale}>
      <Welcome />
    </LanguageProvider>
  );
}
