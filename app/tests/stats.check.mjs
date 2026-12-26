// Drives AN20, AN29 (with the shared choice of AN43), AN32, AN41 and AN54 (scenarios/analyse.md) in Chromium against `vite preview` of the production build, the Auth emulator and the Firestore
// emulator (emulators:exec sets the hosts): Analyse › Stats of a signed-in climber reads the logged routes of the Firestore record
// across all dates and shows the tiles, the chart and the table of the fixture (tests/lib/stats-fixture.mjs), and the button Hide
// repeats works. The numbers come from the fixture, written out there. The view on a fixture page is in stats-view.check.mjs.
import { spawn } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";
import { MEASURES, NOW as PROGRESS_NOW, day as progressDay, plan as progressPlan, withTests } from "./lib/progress-fixture.mjs";
import { PERIOD_NOW, PERIOD_PLAN, PERIOD_ROUTES, ROUTES, ROWS, ROWS_NO_REPEATS, TILES } from "./lib/stats-fixture.mjs";

const PORT = previewPort(4176);
const URL_ = `http://127.0.0.1:${PORT}/`;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("stats check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}
let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };

const preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
process.on("exit", () => preview.kill());
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}
const admin = initializeApp({ projectId: "demo-climbing-inc" });
const adminAuth = getAuth(admin);
const adminDb = getFirestore(admin);
const browser = await launchOffline(chromium);
const context = await browser.newContext({ viewport: { width: 375, height: 900 } });
context.setDefaultTimeout(8000);
const p = await context.newPage();
const errors = [];
p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await p.goto(URL_);
await signIn(p, "Stats Climber", "stats@example.com");
const uid = (await adminAuth.getUserByEmail("stats@example.com")).uid;
let loads = 0;
const open = async (hash, extra = "") => {
  await p.goto(`${URL_}?load=${++loads}${extra}${hash}`); // a new query makes a full load
  await p.getByRole("heading", { name: "Stats", level: 1 }).waitFor(T);
  await p.waitForFunction(() => ["ready", "empty", "failed"].includes(document.querySelector("#app .analyse")?.dataset.state ?? ""), null, T);
};
const tiles = () => p.locator("#stats .stat").evaluateAll((l) => l.map((e) => [e.querySelector("b").textContent, e.querySelector("span").textContent]));
const table = () => p.locator("table.grades tbody tr").evaluateAll((l) => l.map((r) => [...r.children].map((c, i) => (i > 1 ? Number(c.textContent) : c.textContent))));

await check("AN20", "Analyse holds the view Stats; a climber without a logged route sees the line \"No stats yet. They appear here once routes are logged.\"", async () => {
  await open("#stats");
  eq(await p.locator("nav.top .row.sub a").allInnerTexts(), ["Stats", "Progress", "Trends"], "views of Analyse");
  eq(await p.locator('nav.top .row.sub a[aria-current="page"]').innerText(), "Stats", "current");
  eq(await p.locator("nav.top .row.main a.in-group").innerText(), "Analyse", "group");
  eq(await p.locator("#app .empty").innerText(), "No stats yet. They appear here once routes are logged.", "line");
  eq(await p.locator("#app").getByText("comes in a later version").count(), 0, "no placeholder");
});
await check("AN20", "with routes on several dates the view shows the six tiles, the chart and the table of the fixture; the alias #analyse opens it too", async () => {
  for (const r of ROUTES) await adminDb.doc(`climbers/${uid}/routes/${r.id}`).set(r);
  await open("#analyse");
  eq(await tiles(), TILES, "tiles");
  eq(await table(), ROWS, "rows");
  eq(await p.locator(".chart svg rect").count(), 6, "six segments");
  eq(await p.title(), "Stats · climbing-inc", "title");
});
await check("AN20", "Hide repeats works in the app and the choice goes when the climber leaves the view", async () => {
  await p.getByRole("button", { name: "Hide repeats", exact: true }).click();
  eq(await table(), ROWS_NO_REPEATS, "rows");
  eq(await tiles(), TILES, "tiles");
  await p.evaluate(() => { location.hash = "#profile"; });
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await p.evaluate(() => { location.hash = "#stats"; });
  await p.getByRole("heading", { name: "Stats", level: 1 }).waitFor(T);
  await p.getByRole("button", { name: "Hide repeats", exact: true }).waitFor(T);
  eq(await table(), ROWS, "rows again");
});
await check("AN20", "a route that the climber logs later shows when the view opens again", async () => {
  await adminDb.doc(`climbers/${uid}/routes/2026-05-01-app-1`).set({ ...ROUTES[0], id: "2026-05-01-app-1", date: "2026-05-01", grade: "6b", rope: "lead", result: "flash" });
  await p.evaluate(() => { location.hash = "#profile"; });
  await p.evaluate(() => { location.hash = "#stats"; });
  await p.waitForFunction(() => document.querySelector("#stats .stat:nth-child(3) b")?.textContent === "6b", null, T);
  eq((await tiles())[3], ["5", "Ascents logged"], "ascents");
});
await check("AN29", "Stats opens on the current cycle of the test entries in the plan record; a chip and the arrows change the period; the choice is shared with Progress and goes when the climber leaves Analyse", async () => {
  for (const d of await adminDb.collection(`climbers/${uid}/routes`).listDocuments()) await d.delete();
  for (const r of PERIOD_ROUTES) await adminDb.doc(`climbers/${uid}/routes/${r.id}`).set(r);
  // The plan record of the Progress fixture with the test entries of PERIOD_PLAN: Stats reads the test dates, Progress reads the whole plan (AN43).
  const merged = progressPlan(); merged.planning.entries = PERIOD_PLAN.planning.entries;
  await adminDb.doc(`plans/${uid}`).set(merged);
  await open("#stats", `&today=${PERIOD_NOW}`);
  const pressed = () => p.locator(".chips.period .chip[aria-pressed=true]").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent));
  const label = () => p.locator(".period-nav .datetext").innerText();
  eq(await p.locator(".chips.period .chip").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent)), ["All time", "Cycle", "Quarter", "Year"], "chips");
  eq([await pressed(), await label()], [["Cycle"], "14 Dec – 22 Dec"], "opens on the current cycle");
  eq((await tiles()).slice(0, 4).map((t) => t[0]), ["Dec 2026", "5c+", "6c", "3"], "tiles of the cycle");
  await p.getByRole("button", { name: "Quarter", exact: true }).click();
  await p.getByRole("button", { name: "Previous period" }).click();
  eq([await pressed(), await label(), (await tiles())[3][0]], [["Quarter"], "Q3 2026", "2"], "Q3 2026");
  await p.getByRole("button", { name: "Next period" }).click();
  eq(await p.getByRole("button", { name: "Next period" }).isDisabled(), true, "next is disabled at the current quarter");
  // AN43: the choice is shared by the views of Analyse and goes when the climber leaves the group.
  await p.evaluate(() => { location.hash = "#progress"; });
  await p.getByRole("heading", { name: "Progress", level: 1 }).waitFor(T);
  await p.locator(".period-nav").waitFor(T);
  eq([await pressed(), await label()], [["Quarter"], "Q4 2026"], "Progress shows the period of Stats");
  eq(await p.locator(".dock .chip").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent)), ["All time", "Cycle", "Quarter", "Year"], "no Hide repeats on Progress");
  await p.getByRole("button", { name: "Previous period" }).click();
  eq(await label(), "Q3 2026", "a step on Progress");
  await p.evaluate(() => { location.hash = "#stats"; });
  await p.getByRole("heading", { name: "Stats", level: 1 }).waitFor(T);
  await p.locator(".period-nav").waitFor(T);
  eq([await pressed(), await label()], [["Quarter"], "Q3 2026"], "Stats shows the period of Progress");
  await p.evaluate(() => { location.hash = "#profile"; });
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await p.evaluate(() => { location.hash = "#stats"; });
  await p.getByRole("heading", { name: "Stats", level: 1 }).waitFor(T);
  await p.locator(".chips.period").waitFor(T);
  eq([await pressed(), await label()], [["Cycle"], "14 Dec – 22 Dec"], "leaving Analyse resets the choice");
  await p.evaluate(() => { location.hash = "#progress"; });
  await p.getByRole("heading", { name: "Progress", level: 1 }).waitFor(T);
  await p.locator(".period-nav").waitFor(T);
  eq([await pressed(), await label()], [["Cycle"], "14 Dec – 22 Dec"], "Progress opens on the current cycle too");
});
await check("AN32", "the period picker stays in view 12 px below the top bar when the page scrolls, on Cycle, Quarter and Year; All time has none", async () => {
  await open("#stats", `&today=${PERIOD_NOW}`);
  await p.evaluate(() => { const d = document.createElement("div"); d.style.height = "2400px"; document.querySelector(".period-body").after(d); }); // a long page: the filler stays in the view when the period changes
  const gap = () => p.evaluate(() => {
    const nav = document.querySelector(".period-nav"), bar = document.querySelector("nav.top, header.top");
    return nav ? { pos: getComputedStyle(nav).position, gap: Math.round(nav.getBoundingClientRect().top - bar.getBoundingClientRect().bottom), y: scrollY } : null;
  });
  for (const name of ["Cycle", "Quarter", "Year"]) {
    await p.getByRole("button", { name, exact: true }).click();
    for (const y of [0, 400, 1500]) {
      await p.evaluate((t) => window.scrollTo({ top: t, behavior: "instant" }), y);
      await p.waitForTimeout(120);
      const g = await gap();
      eq(g.pos, "sticky", `${name}: the picker is sticky`);
      // At the top of the page the picker stands in the flow, below the heading; once the page scrolls past it, it holds 12 px below the bar.
      if (y > 0) eq([g.y > 0, g.gap], [true, 12], `${name} at scroll ${y}`);
    }
  }
  // Set STATS_SHOTS to a folder: screenshots of the scrolled view with the dock and the sticky picker.
  if (process.env.STATS_SHOTS) {
    await p.getByRole("button", { name: "Quarter", exact: true }).click();
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const y of [0, 600]) { await p.evaluate((t) => window.scrollTo({ top: t, behavior: "instant" }), y); await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.STATS_SHOTS}/stats-${w}-y${y}.png` }); }
    }
    await p.setViewportSize({ width: 375, height: 900 });
  }
  await p.getByRole("button", { name: "All time", exact: true }).click();
  eq(await gap(), null, "All time has no picker");
});
// The first browser client of a fresh emulator logs one failed connection, which the SDK retries. A serial run met it in an earlier check;
// a worker of npm test starts a fresh emulator pair, so stats.check.mjs may be that client. Any other console error still fails.
// The generic plan of the Progress fixture names items that the real Catalog of the app lacks (P1, P56): Progress logs that for each day it counts.
eq(errors.filter((e) => !/Failed to load resource|Could not reach Cloud Firestore backend\. Connection failed 1 times|^Today: the Catalog has no /.test(e)), [], "console errors");
await check("AN41", "Analyse holds Stats, Progress and Trends; #progress opens Progress with the cards of the plan record and the day records", async () => {
  await adminDb.doc(`plans/${uid}`).set(progressPlan());
  await adminDb.doc(`climbers/${uid}/days/2026-12-25`).set(progressDay("2026-12-25", ["exercise:set-a:ex-b"]));
  await p.goto(`${URL_}?load=${++loads}&today=${PROGRESS_NOW}#progress`);
  await p.getByRole("heading", { name: "Progress", level: 1 }).waitFor(T);
  await p.waitForFunction(() => document.querySelector("#app .analyse")?.dataset.state === "ready", null, T);
  eq(await p.locator("nav.top .row.sub a").allInnerTexts(), ["Stats", "Progress", "Trends"], "views of Analyse");
  eq(await p.locator('nav.top .row.sub a[aria-current="page"]').innerText(), "Progress", "current");
  eq(await p.locator("nav.top .row.main a.in-group").innerText(), "Analyse", "group");
  eq(await p.locator(".hcard .hname b").allInnerTexts(), ["set-b", "set-a", "set-h", "set-c", "set-d"].map((x) => `${x} (not in Catalog)`), "cards in plan order (the app holds the real Catalog, which lacks the generic sets of the fixture, P56)");
  eq(await p.locator(".hcard").evaluateAll((l) => l.map((c) => c.dataset.status)), ["very low", "very low", "very low", "no data", "very low"], "one tick of 14 is very low; Set C plans nothing");
  eq(await p.title(), "Progress · climbing-inc", "title");
});

await check("AN54", "#trends opens Trends with the charts of the measures; the period is shared with Stats and Progress and goes when the climber leaves Analyse", async () => {
  const tp = withTests(progressPlan()); tp.planning.entries = [{ id: "t1", kind: "test", from: "2026-10-01" }, { id: "t2", kind: "test", from: "2026-12-12" }];
  await adminDb.doc(`plans/${uid}`).set(tp);
  for (const m of MEASURES) await adminDb.doc(`climbers/${uid}/measures/${m.date}`).set(m);
  await p.goto(`${URL_}?load=${++loads}&today=${PROGRESS_NOW}#trends`);
  await p.getByRole("heading", { name: "Trends", level: 1 }).waitFor(T);
  await p.waitForFunction(() => document.querySelector("#app .analyse")?.dataset.state === "ready", null, T);
  eq(await p.locator("nav.top .row.sub a").allInnerTexts(), ["Stats", "Progress", "Trends"], "views of Analyse");
  eq(await p.locator('nav.top .row.sub a[aria-current="page"]').innerText(), "Trends", "current");
  eq(await p.locator(".dock .chip").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label") ?? b.textContent)), ["All time", "Cycle", "Quarter", "Year"], "the four chips");
  eq(await p.locator(".trend h4").allInnerTexts(), ["Push test (ex-b)", "Grip test", "Weight test (kg)", "Strength test (kg)"], "one chart for each test value on the current cycle; the app holds the real Catalog, which lacks the generic sets and steps of the fixture (P56), so the titles show the labels and the step id");
  eq(await p.title(), "Trends · climbing-inc", "title");
  await p.getByRole("button", { name: "Quarter", exact: true }).click();
  await p.waitForFunction(() => document.querySelectorAll(".trend svg circle").length === 12, null, T);
  const label = () => p.locator(".period-nav .datetext").innerText();
  await p.evaluate(() => { location.hash = "#progress"; });
  await p.getByRole("heading", { name: "Progress", level: 1 }).waitFor(T);
  await p.locator(".period-nav").waitFor(T);
  eq(await label(), "Q4 2026", "Progress shows the period of Trends");
  await p.getByRole("button", { name: "Previous period" }).click();
  await p.evaluate(() => { location.hash = "#trends"; });
  await p.getByRole("heading", { name: "Trends", level: 1 }).waitFor(T);
  await p.locator(".period-nav").waitFor(T);
  eq(await label(), "Q3 2026", "Trends shows the period of Progress");
  await p.evaluate(() => { location.hash = "#profile"; });
  await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
  await p.evaluate(() => { location.hash = "#trends"; });
  await p.getByRole("heading", { name: "Trends", level: 1 }).waitFor(T);
  await p.locator(".period-nav").waitFor(T);
  eq(await label(), "12 Dec – 25 Dec", "leaving Analyse resets the choice");
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
