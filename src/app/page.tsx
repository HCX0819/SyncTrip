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

  return <Welcome/>;
}