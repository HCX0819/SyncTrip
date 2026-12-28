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
const items = places.slice(0, 4).map((place, i) => ({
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
const proposals = [
  {
    id: "one",
    author: user.id,
    starts: "2027-04-03",
    ends: "2027-04-06",
    date_responses: [
      { user_id: "1", answer: "yes" },
      { user_id: "2", answer: "yes" },
    ],
  },
  {
    id: "two",
    author: "1",
    starts: "2027-04-12",
    ends: "2027-04-15",
    date_responses: [{ user_id: "2", answer: "maybe" }],
  },
];
const docs = [{ id: "file-1", filename: "Kyoto rail pass.pdf", mime: "application/pdf" }];
const check = {
  id: "charger",
  title: "Pack charger",
  trip_id: "demo",
  list: "packing",
  done: false,
  sort_order: 1,
  assignee_id: null,
};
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
  if (req.method === "POST" && ["date_responses", "personal_tickets"].includes(path)) {
    let raw = "";
    for await (const part of req) raw += part;
    const row = JSON.parse(raw);
    if (path === "date_responses") {
      const option = proposals.find((x) => x.id === row.option_id);
      option.date_responses = option.date_responses.filter((a) => a.user_id !== row.user_id).concat(row);
    } else docs.push({ ...row, id: "new-file" });
  }
  if (path === "checklist_items" && req.method === "PATCH") check.done = true;
  const result = {
    checklist_items: [check],
    trip_dates: proposals,
    personal_tickets: docs,
    read_ticket: docs.at(-1).content,
    list_templates: ["Kyoto temples", "Osaka weekend", "Tokyo city lights"].map((name, i) => ({
      id: String(i),
      name,
      destination: name.split(" ")[0] + ", Japan",
      cover_url: "/travel/" + [0, 3, 2][i] + ".jpg",
      place_count: 4 + i,
      day_count: i + 2,
    })),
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
  await p.context().addCookies([
    {
      name: "sb-127-auth-token",
      url: origin,
      value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
    },
  ]);
  if (process.env.CAPTURE) mkdirSync("screenshots/tools", { recursive: true });
  async function visit(path) {
    await p.goto(origin + path, { timeout: 60000 });
    await p.addStyleTag({ content: "nextjs-portal{display:none}" });
    console.log(p.url(), (await p.innerText("body")).slice(0, 110));
  }
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 930 });
    async function shot(name) {
      await p.waitForTimeout(650);
      if (process.env.CAPTURE) await p.screenshot({ path: "screenshots/tools/" + name + "-" + width + ".png" });
    }

    await visit("/dashboard");
    await p.getByText("Welcome, Ari").waitFor();
    await shot("dashboard");
    await visit("/trips/demo");
    await p.getByText("Today · Day 1", { exact: true }).waitFor();
    await p.waitForTimeout(1800);
    await shot("today");
    await p.locator(".share-preview summary").click();
    const href = await p.locator(".share-preview a").getAttribute("href");
    assert.match(href, /^https:\/\/wa.me/);
    assert.ok(decodeURIComponent(href).includes("Nishiki Market"));
    await p.locator(".share-preview").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await shot("share");
    await p.locator(".share-preview summary").click();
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
    await p.click("#tab-tools");
    await p.getByText("Kyoto rail pass.pdf").waitFor();
    await p.getByRole("button", { name: /Yes · 2/ }).click();
    await p.getByRole("button", { name: /Yes · 3/ }).waitFor();
    await shot("tools");
    await p.locator(".upload-ticket input").setInputFiles({
      name: "Train voucher.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 sample"),
    });
    const file = p.getByText("Train voucher.pdf");
    await file.waitFor();
    await p.locator(".upload-ticket").evaluate((el) => el.parentElement.scrollIntoView({ block: "start" }));
    await shot("wallet");
    const download = p.waitForEvent("download");
    await file.click();
    assert.equal((await download).suggestedFilename(), "Train voucher.pdf");
    docs.pop();
    proposals[0].date_responses = proposals[0].date_responses.filter((row) => row.user_id !== user.id);
    await p.locator(".tool-scroll").evaluate((el) => (el.scrollTop = 0));
    await p.selectOption(".lang-choice", "ms");
    await p.getByText("Pilih tarikh bersama").waitFor();
    await shot("malay");
    await p.selectOption(".lang-choice", "zh");
    await p.getByText("一起选日期").waitFor();
    await shot("chinese");
    await p.selectOption(".lang-choice", "en");
    await p.getByText("Find dates together").waitFor();
    await p.click("#tab-expenses");
    await p.click("#add-expense-btn");
    const png = await p.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 700;
      canvas.height = 340;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 700, 340);
      ctx.fillStyle = "black";
      ctx.font = "bold 44px Arial";
      ctx.fillText("KYOTO CAFE", 48, 80);
      ctx.fillText("TOTAL RM 42.50", 48, 185);
      ctx.fillText("Thank you", 48, 280);
      return canvas.toDataURL().split(",")[1];
    });
    await p
      .locator(".scan-box input")
      .setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await p.getByText("Use MYR 42.50").waitFor({ timeout: 30000 });
    await shot("receipt");
    await p.getByText("Use MYR 42.50").click();
    assert.equal(await p.inputValue("#expense-amount"), "42.50");
    await p.reload();
    await p.click("#tab-lists");
    await p.getByText("Pack charger", { exact: true }).waitFor();
    await p.context().setOffline(true);
    await p.locator("#offline-banner").waitFor();
    const offlineCheck = p.getByRole("checkbox", { name: /Pack charger/ });
    await offlineCheck.check();
    await p.getByText(/1 pending/).waitFor();
    await shot("offline");
    await p.context().setOffline(false);
    await p.getByRole("checkbox", { name: "Mark Pack charger as not done" }).waitFor();
    assert.ok(check.done);
    check.done = false;
    await visit("/templates");
    await p.getByText("Osaka weekend").waitFor();
    await shot("templates");
    await p.getByRole("searchbox").fill("Kyoto");
    assert.equal(await p.locator(".trip-card").count(), 1);
    await visit("/trips/new");
    await p.getByLabel("Trip currency").selectOption("MYR");
    await shot("new-trip");
  }
  await p.context().clearCookies();
  await visit("/");
  await p.selectOption(".lang-choice", "ms");
  await p.getByText("Mula merancang").waitFor();
  if (process.env.CAPTURE) await p.screenshot({ path: "screenshots/tools/home-ms-390.png" });
  await visit("/login");
  await p.getByText("Log masuk ke SyncTrip").waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  app.kill();
  mock.closeAllConnections();
  mock.close();
}
