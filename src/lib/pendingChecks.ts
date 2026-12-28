// Only offline completions are queued. Never undo a teammate's completed task.
import { createClient } from "./supabase/client";
const keyFor = (trip: string, user: string) => "synctrip:trip:" + trip + ":checks:" + user;
export function pendingChecks(trip: string, user: string): string[] {
  const data: unknown = JSON.parse(localStorage.getItem(keyFor(trip, user)) ?? "[]");
  if (!Array.isArray(data) || !data.every((x) => typeof x === "string")) throw Error("Invalid checklist cache");
  return data;
}
export function writeChecks(trip: string, user: string, ids: string[]) {
  const key = keyFor(trip, user);
  if (ids.length) localStorage.setItem(key, JSON.stringify(ids));
  else localStorage.removeItem(key);
}
export async function flushChecks(trip: string, user: string) {
  const ids = pendingChecks(trip, user);
  if (!ids.length) return false;
  const db = createClient();
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    const { error } = await db
      .from("checklist_items")
      .update({ done: true })
      .eq("trip_id", trip)
      .eq("done", false)
      .in("id", chunk);
    if (error) throw error;
    writeChecks(
      trip,
      user,
      pendingChecks(trip, user).filter((x) => !chunk.includes(x)),
    );
  }
  return true;
}
