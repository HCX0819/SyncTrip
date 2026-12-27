import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const origin = "http://127.0.0.1:3198";
const today = new Date().toISOString().slice(0, 10);
const user = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "ari@example.test",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
};
const members = ["Ari", "Jules", "Lily"].map((display_name, i) => ({
  id: String(i),
  user_id: i ? String(i) : user.id,
  role: i ? "member" : "owner",
  profile: { display_name },
}));
const trip = {
  id: "demo",
  name: "A weekend in Kyoto",
  destination: "Kyoto, Japan",
  cover_url: "/travel/0.jpg",
  start_date: today,
  end_date: today,
  currency: "MYR",
  budget_cents: 200000,
  trip_members: members,
  saved_places: [{ count: 5 }],
};
const places = ["Kyoto Station", "Pontocho Alley", "Nishiki Market", "Gion", "Fushimi Inari"].map((title, i) => ({
  title,
  id: String(i),
  trip_id: "demo",
  category: "do",
  photo_url: "/travel/" + (i % 4) + ".jpg",
  address: "Kyoto, Japan",
  latitude: 34.98 + [0, 0.025, 0.01, 0.03, 0.05][i],
  longitude: 135.76,
  booking_status: i === 1 ? "needed" : "none",
  votes: [],
}));
const items = places
  .slice(0, 4)
  .map((place, i) => ({
    id: place.id,
    trip_id: "demo",
    place_id: place.id,
    sort_order: i + 1,
    day_index: 1,
    place,
  }));
const expenses = ["Stay", "Food", "Transport"].map((category, i) => ({
  id: String(i),
  paid_by: user.id,
  category,
  description: ["Hotel", "Lunch", "Train"][i],
  spent_on: today,
  amount_cents: [80000, 12000, 7000][i],
  expense_shares: members.map((m) => ({ user_id: m.user_id, amount_cents: ([80000, 12000, 7000][i] / 3) | 0 })),
}));
const mock = createServer(async (req, res) => {
  const url = new URL(req.url, origin);
  const path = url.pathname.split("/").pop();
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,PATCH,POST,OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "Content-Range");
  if (req.method === "OPTIONS") {
    res.end();
    return;
  }
  res.setHeader("Content-Type", "application/json");
  if (req.method === "HEAD") res.setHeader("Content-Range", "0-1/2");
  if (path === "trips" && req.method === "PATCH") {
    let data = "";
    for await (const part of req) data += part;
    trip.budget_cents = JSON.parse(data).budget_cents;
  }
  const result = {
    user,
    trips: trip,
    trip_members: url.searchParams.has("user_id")
      ? [
          { trip_id: trip.id, role: "owner", trips: trip },
          {
            trip_id: "next",
            role: "owner",
            trips: {
              ...trip,
              id: "next",
              name: "Osaka food tour",
              start_date: null,
              end_date: null,
              cover_url: "/travel/3.jpg",
            },
          },
          {
            trip_id: "next2",
            role: "owner",
            trips: {
              ...trip,
              id: "next2",
              name: "Tokyo after dark",
              start_date: null,
              end_date: null,
              cover_url: "/travel/2.jpg",
            },
          },
        ]
      : members,
    saved_places: places,
    expenses,
    itinerary_items: items,
    get_unread_activity_count: 0,
  };
  res.end(JSON.stringify(result[path] ?? []));
});
await new Promise((resolve, reject) => mock.once("error", reject).listen(3199, "127.0.0.1", resolve));
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3198"], {
  env: {
    ...process.env,
    TZ: "UTC",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3199",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-only",
    NEXT_TELEMETRY_DISABLED: "1",
  },
  stdio: "inherit",
});
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (app.exitCode !== null) throw Error("Test server exited");
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    await wait(500);
  }
  browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
  const p = await browser.newPage({ timezoneId: "UTC" });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/api/**", (r) => r.fulfill({ status: 503, body: "{}" }));
  const session = {
    user,
    access_token: "test-only",
    refresh_token: "test-only",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
  };
  await p
    .context()
    .addCookies([
      {
        name: "sb-127-auth-token",
        url: origin,
        value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
      },
    ]);
  if (process.env.CAPTURE) mkdirSync("screenshots/phase2", { recursive: true });
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 930 });
    async function shot(name) {
      await p.waitForTimeout(650);
      if (process.env.CAPTURE) await p.screenshot({ path: "screenshots/phase2/" + name + "-" + width + ".png" });
    }
    async function visit(path) {
      await p.goto(origin + path, { timeout: 60000 });
      await p.addStyleTag({ content: "nextjs-portal{display:none}" });
      console.log(p.url(), (await p.innerText("body")).slice(0, 110));
    }
    await visit("/dashboard");
    await p.getByText("Welcome, Ari").waitFor();
    await shot("dashboard");
    await visit("/trips/demo");
    await p.getByText("Today · Day 1", { exact: true }).waitFor();
    await p.waitForTimeout(1800);
    await shot("today");
    await p.getByText(/Shorter route/).click();
    await p.getByText("Use this order").scrollIntoViewIfNeeded();
    await shot("route");
    await p.getByText(/Generate itinerary/).click();
    await p.getByLabel("Daily pace").selectOption("busy");
    await p.getByText("Add 1 stop").waitFor();
    await p.click("#tab-expenses");
    await p.getByText("Edit budget").click();
    await p.getByLabel(/Trip limit/).fill("1500");
    await p.getByText("Save", { exact: true }).click();
    await p.getByText(/66% used/).waitFor();
    await shot("budget");
    trip.budget_cents = 200000;
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  app.kill();
  mock.closeAllConnections();
  mock.close();
}
