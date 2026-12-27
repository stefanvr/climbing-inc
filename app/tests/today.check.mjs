// Drives T1, T2, T6, T9 to T11, T13 and T52 (scenarios/track/) in Chromium against `vite preview` of the production
// build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts). The seed script writes the real
// plan record. Every date is fixed with the ?today= hook of the app: no check reads the real clock. The view itself
// is checked on a fixture page in today-view.check.mjs.
import { spawn, spawnSync } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";
import { realToday } from "./lib/real-today.mjs";

const PORT = previewPort(4175);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("today check refused: run it through npm test (it needs both emulators).");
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
const stop = () => preview.kill();
process.on("exit", stop);
for (let i = 0; i < 50; i++) {
  try { if ((await fetch(URL_)).ok) break; } catch {}
  await sleep(200);
}

const admin = initializeApp({ projectId: "demo-climbing-inc" });
const adminAuth = getAuth(admin);
const adminDb = getFirestore(admin);
const browser = await launchOffline(chromium);

const session = async (name, email, opts = {}) => {
  const context = await browser.newContext(opts);
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  await page.goto(URL_);
  await signIn(page, name, email);
  await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  return { context, page };
};
let loads = 0;
const show = async (page, date, hash = "#today") => {
  await page.goto(`${URL_}?today=${date}&load=${++loads}${hash}`); // a new query makes a full load, so the page reads the record again
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};
const dateText = (p) => p.locator(".daynav .datetext").innerText();
const rows = (p, part) => p.locator("#app > h2", { hasText: part }).evaluate((h) => [...h.nextElementSibling.querySelectorAll(":scope > li")].map((li) => [li.querySelector(".t-name")?.textContent, li.querySelector(".t-note")?.textContent ?? null, li.querySelector(".t-dose")?.textContent ?? null]));
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
// location.hash changes before the hashchange event renders the page: wait for the marked link, not for the hash.
const marked = (p, name) => p.getByRole("navigation").locator('.row.sub a[aria-current="page"]', { hasText: name });

// P1: the seeded record is the test plan of lib/real-today.mjs (the real plan with the micro exercise started on the first date), so the expected rows are worked out from the data with plannedWork (lib/real-today.mjs); no item is named here.
const R = await realToday();
const wantRows = (d) => {
  const w = R.work(d);
  return { activity: [[w.activity.label, w.activity.focus, null]], habits: w.habits.map((h) => h.title), micro: w.micro.map((m) => [m.title, m.sideQuest, m.dose]) };
};

const me = await session("Today Climber", "today-real@example.com", { viewport: { width: 375, height: 740 } });
const seeded = spawnSync("node", ["scripts/seed-plan.mjs", "today-real@example.com", R.planFile], { cwd: ROOT, encoding: "utf8" });
if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
const none = await session("No Plan", "today-noplan@example.com", { viewport: { width: 375, height: 740 } });
const partial = await session("Partial Plan", "today-partial@example.com", { viewport: { width: 375, height: 740 } });
await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("today-partial@example.com")).uid}`).set({ strategy: { theme: "x", year_plan: { year: 2027, year_goal: "x", quarter_goals: [] }, how_it_works: [] } });
const p = me.page;

await check("T1", "Track opens on Today; Today shows the heading, the date bar of the ?today= date and the three parts", async () => {
  await show(p, "2026-12-20", "#profile");
  const nav = p.getByRole("navigation");
  await nav.getByRole("link", { name: "Track" }).click();
  await marked(p, "Today").waitFor(T);
  await p.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await dateText(p), "Sun 20 Dec 2026", "date");
  eq(await p.locator("#app > h2").allTextContents(), ["Activity", "Habits", "Micro exercises"], "parts");
  if (await p.getByText("Today comes in a later version.").count()) throw new Error("the placeholder shows");
});

await check("T2", "2026-12-20 and 2026-12-22: the activity, the habits and the micro exercises of the seeded record, as the data gives them", async () => {
  for (const d of ["2026-12-20", "2026-12-22"]) {
    await show(p, d);
    await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
    const want = wantRows(d);
    eq(await rows(p, "Activity"), want.activity, `${d} activity`);
    eq((await rows(p, "Habits")).map((r) => r[0]), want.habits, `${d} habits`);
    eq(await rows(p, "Micro exercises"), want.micro, `${d} micro`);
  }
});

await check("T6", "a test date of the data shows Test and no row of the exercise that the cycle replaces; the notes, tests and skips of Planning do not show; a Friday of the routine shows No activity", async () => {
  const test = R.plan.planning.entries.find((e) => e.kind === "test" && e.from > "2026-12-20");
  if (!test) throw new Error("the test plan has no later test date");
  await show(p, test.from);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await rows(p, "Activity"), [["Test", null, null]], "activity");
  const micro = await rows(p, "Micro exercises");
  eq(micro, wantRows(test.from).micro, "micro");
  const replaced = R.cat.exercises.find((e) => e.id === R.plan.schedule.cycle.test_replaces).title;
  if (micro.some((r) => r[0] === replaced)) throw new Error(`the replaced exercise "${replaced}" has a row`);
  const t = await p.locator("#app").innerText();
  for (const e of R.plan.planning.entries) if (e.text && t.includes(e.text)) throw new Error(`a note, test or skip shows: "${e.text}"`);
  await show(p, R.day);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await rows(p, "Activity"), [["No activity", null, null]], "a day without activity");
});

await check("T9", "Next day, Previous day and Today change the date and keep the focus on the pressed button", async () => {
  await show(p, "2026-12-20");
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await dateText(p), "Mon 21 Dec 2026", "next");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "next", "focus");
  eq(await rows(p, "Activity"), wantRows("2026-12-21").activity, "Monday");
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await dateText(p), "Sun 20 Dec 2026", "previous");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Today", exact: true }).click();
  eq(await dateText(p), "Sun 20 Dec 2026", "today");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "today", "focus on Today");
});

await check("T52", "a pick in the date input shows the date and its planned work; the date shows on Session too", async () => {
  await show(p, "2026-12-20");
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  await p.getByLabel("Choose a date", { exact: true }).fill("2026-12-22");
  eq(await dateText(p), "Tue 22 Dec 2026", "picked");
  eq(await rows(p, "Activity"), wantRows("2026-12-22").activity, "work of the picked date");
  await p.getByRole("navigation").getByRole("link", { name: "Session", exact: true }).click();
  await marked(p, "Session").waitFor(T);
  await p.locator(".daynav .datetext").waitFor(T);
  eq(await dateText(p), "Tue 22 Dec 2026", "on Session");
  eq(await p.getByLabel("Choose a date", { exact: true }).inputValue(), "2026-12-22", "input on Session");
  await p.getByLabel("Choose a date", { exact: true }).fill("");
  eq(await dateText(p), "Tue 22 Dec 2026", "empty pick");
});

await check("T10", "a render of the real page keeps the browsed date; moving to another view of Track keeps the date and leaving the group Track shows the current date (the focus after a render from another read: today-view.check.mjs T10)", async () => {
  await show(p, "2026-12-20");
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await dateText(p), "Tue 22 Dec 2026", "browsed");
  // A read that ends cannot be held alone: the three reads share one Listen channel and one request, so no check here makes
  // a late read. The hashchange event runs the same render of main.ts. That render also moves the focus to the heading
  // on purpose, so the focus after a render without a focus request is checked on the fixture page.
  await p.evaluate(() => { document.querySelector("#app h1").dataset.old = "1"; window.dispatchEvent(new Event("hashchange")); });
  await p.waitForFunction(() => !document.querySelector("[data-old]"), null, T); // the heading of the page was replaced; Today keeps its own nodes
  eq(await dateText(p), "Tue 22 Dec 2026", "after the render");
  const nav = p.getByRole("navigation");
  await nav.getByRole("link", { name: "Training", exact: true }).click();
  await marked(p, "Training").waitFor(T);
  await nav.getByRole("link", { name: "Today", exact: true }).click();
  await marked(p, "Today").waitFor(T);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await dateText(p), "Tue 22 Dec 2026", "after Training: the Track date stays");
  await nav.getByRole("link", { name: "Plan", exact: true }).click();
  await nav.getByRole("link", { name: "Track", exact: true }).click();
  await marked(p, "Today").waitFor(T);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await dateText(p), "Sun 20 Dec 2026", "after leaving Track");
});

await check("T11", 'a climber without a plan record, or with a record without Schedule, Program and Planning, sees "No Plan data yet." and no date bar', async () => {
  for (const c of [none, partial]) {
    await show(c.page, "2026-12-20");
    await c.page.getByText("No Plan data yet.", { exact: true }).waitFor(T);
    if (await c.page.locator(".daynav, #app button, #app h2").count()) throw new Error("parts of the view show");
  }
});

await check("T13", "Today has no horizontal scroll at 375 and 320 px, and the dark tokens show with a dark system", async () => {
  for (const width of [375, 320]) {
    await p.setViewportSize({ width, height: 740 });
    for (const d of ["2026-12-20", "2027-01-06", "2027-01-29"]) {
      await show(p, d);
      await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
      const o = await overflow(p);
      if (o > 0) throw new Error(`${d} at ${width}: overflows by ${o}px`);
    }
  }
  await p.setViewportSize({ width: 375, height: 740 });
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 375, height: 740 } });
  const q = await c.newPage();
  c.setDefaultTimeout(8000);
  await q.goto(URL_);
  await signIn(q, "Dark Today", "today-dark@example.com");
  await q.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("today-dark@example.com")).uid}`).set((await adminDb.doc(`plans/${(await adminAuth.getUserByEmail("today-real@example.com")).uid}`).get()).data());
  await show(q, "2027-01-06");
  await q.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  const r = await q.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, row: getComputedStyle(document.querySelector("#app ul.ticks")).backgroundColor }));
  if (r.bg !== "rgb(26, 26, 26)" || r.row === "rgb(255, 255, 255)") throw new Error(JSON.stringify(r));
  eq(await overflow(q), 0, "dark overflow");
  await c.close();
});

await me.context.close();
await none.context.close();
await partial.context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
