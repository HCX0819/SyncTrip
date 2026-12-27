import * as push from "web-push";
import { createClient } from "@supabase/supabase-js";
export async function POST(req: Request) {
  const {
    ACTIVITY_SECRET,
    NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    NEXT_PUBLIC_VAPID_KEY,
    VAPID_PRIVATE_KEY,
    VAPID_CONTACT,
  } = process.env;
  if (!ACTIVITY_SECRET || req.headers.get("authorization") !== "Bearer " + ACTIVITY_SECRET)
    return new Response(null, { status: 403 });
  if (
    !NEXT_PUBLIC_SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !NEXT_PUBLIC_VAPID_KEY ||
    !VAPID_PRIVATE_KEY ||
    !VAPID_CONTACT
  )
    return new Response(null, { status: 503 });
  const { record, table, type } = await req.json();
  if (table !== "trip_activity" || type !== "INSERT" || !record?.trip_id)
    return new Response(null, { status: 400 });
  const db = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: members, error } = await db.from("trip_members").select("user_id").eq("trip_id", record.trip_id);
  if (error) return new Response(null, { status: 502 });
  const ids = members.map((m) => m.user_id).filter((id) => id !== record.actor_id);
  if (!ids.length) return Response.json({ sent: 0 });
  const { data, error: err } = await db
    .from("trip_push")
    .select("*")
    .eq("trip_id", record.trip_id)
    .in("user_id", ids);
  if (err) return new Response(null, { status: 502 });
  let sent = 0;
  await Promise.all(
    data.map(async (row) => {
      try {
        const url = new URL(row.endpoint);
        if (
          ![
            "https://fcm.googleapis.com",
            "https://updates.push.services.mozilla.com",
            "https://web.push.apple.com",
          ].includes(url.origin) ||
          url.username ||
          url.password
        )
          return;
        await push.sendNotification({ endpoint: url.href, keys: row.subscription.keys }, "activity", {
          timeout: 5000,
          vapidDetails: {
            subject: VAPID_CONTACT,
            publicKey: NEXT_PUBLIC_VAPID_KEY,
            privateKey: VAPID_PRIVATE_KEY,
          },
        });
        sent++;
      } catch (e) {
        if (e instanceof push.WebPushError && [404, 410].includes(e.statusCode))
          await db.from("trip_push").delete().eq("endpoint", row.endpoint);
      }
    }),
  );
  return Response.json({ sent });
}
