"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function AlertToggle({ tripId }: { tripId: string }) {
  const key = process.env.NEXT_PUBLIC_VAPID_KEY;
  const [message, setMessage] = useState("Trip alerts");
  const [busy, setBusy] = useState(false);
  if (!key) return null;
  async function toggle() {
    setBusy(true);
    try {
      if (!("Notification" in window) || (await Notification.requestPermission()) !== "granted") throw Error();
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.pushManager) throw Error();
      const sub =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      const db = createClient();
      const query = () => db.from("trip_push");
      const { data, error } = await query()
        .select("endpoint")
        .eq("trip_id", tripId)
        .eq("endpoint", sub.endpoint)
        .maybeSingle();
      if (error) throw error;
      if (
        !confirm(data ? "Turn off trip alerts on this device?" : "Receive updates for this trip on this device?")
      )
        return;
      const result = data
        ? await query().delete().eq("trip_id", tripId).eq("endpoint", sub.endpoint)
        : await query().insert({ trip_id: tripId, endpoint: sub.endpoint, subscription: sub.toJSON() });
      if (result.error) throw result.error;
      setMessage(data ? "Alerts off" : "Alerts on");
    } catch {
      setMessage("Alerts unavailable");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button disabled={busy} onClick={toggle}>
      {message}
    </button>
  );
}
