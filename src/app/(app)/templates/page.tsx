import Link from "next/link";
import TemplateExplorer from "@/components/trips/TemplateExplorer";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import type { TemplateSummary } from "@/lib/types";

export default async function TemplatesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data, error } = await supabase.rpc("list_templates");
  const templates = (data ?? []) as TemplateSummary[];

  return (
    <div style={{ minHeight: "100dvh", padding: "60px 20px 120px", maxWidth: 960, margin: "0 auto" }}>
      {error ? (
        <p role="alert">
          Could not load templates. <Link href="/templates">Try again</Link>
        </p>
      ) : (
        <TemplateExplorer templates={templates} />
      )}
    </div>
  );
}
