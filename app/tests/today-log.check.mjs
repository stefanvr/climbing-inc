// Drives T17, T18, T21, T23, T25 and T26 (scenarios/track/) in Chromium against `vite preview` of the production
// build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts). The ?today= hook fixes the
// current date of the page. The rules use the real clock, so every logged date is in the past of any later day
// (2026-12-17 and 2026-12-18); no assertion reads the clock. The view itself is checked in today-log-view.check.mjs.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const URL_ = "http://127.0.0.1:4175/";
const ROOT = new URL("../", import.meta.url).pathname;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("today log check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };
const DAY = "2026-12-18", PREV = "2026-12-17"; // Friday with the weighted fingerboard, and the Thursday before
const PLANK = "habit:core-plank", ONE = "habit:balance-one-leg-while-brushing-teeth", FB = "exercise:grip-strength:fingerboard";

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4175", "--strictPort"], { stdio: "ignore" });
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

const signIn = async (p, name, email) => {
  await p.getByRole("button", { name: "Sign in with Google" }).click();
  await p.waitForURL(/127\.0\.0\.1:9099\/emulator\/auth\/handler/, T);
  await p.getByText("Add new account").click();
  await p.getByRole("button", { name: /auto-generate/i }).click().catch(() => {});
  await p.locator("#display-name-input").fill(name);
  await p.locator("#email-input").fill(email);
  await p.getByRole("button", { name: /sign in with/i }).click();
  await p.waitForURL(URL_ + "**", T);
};
const context = await browser.newContext({ viewport: { width: 375, height: 740 } });
context.setDefaultTimeout(8000);
const p = await context.newPage();
await p.goto(URL_);
await signIn(p, "Log Climber", "today-log@example.com");
await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
const seeded = spawnSync("node", ["scripts/seed-plan.mjs", "today-log@example.com"], { cwd: ROOT, encoding: "utf8" });
if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
const uid = (await adminAuth.getUserByEmail("today-log@example.com")).uid;
const dayDoc = (d) => adminDb.doc(`climbers/${uid}/days/${d}`);
const stored = async (d) => { const s = await dayDoc(d).get(); return s.exists ? s.data() : null; };
let loads = 0;
const show = async (page, date = DAY, hash = "#today") => {
  await page.goto(`${URL_}?today=${date}&load=${++loads}${hash}`); // a new query makes a full load
  await page.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  await page.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready" || document.querySelector(".daynav")?.dataset.log === "none", null, T);
};
const row = (page, key) => page.locator(`#app li[data-key="${key}"]`);
const tick = (page, name) => page.getByRole("checkbox", { name });
const field = (page, key, id) => row(page, key).locator(`input.val[data-field="${id}"]`);
const until = async (fn, what) => { for (let i = 0; i < 40; i++) { if (await fn()) return; await sleep(150); } throw new Error(`timeout: ${what}`); };
const FIRESTORE = /^http:\/\/127\.0\.0\.1:8080\//; // VITE_FIRESTORE_EMULATOR_HOST of the test build (scripts/demo-env.mjs)

await check("T17", "the day shows the plan with a tick for each row; Friday: No activity has none; the fingerboard has its own tick and fields", async () => {
  await show(p);
  eq(await p.locator("#app li[data-key]").evaluateAll((ls) => ls.map((l) => l.dataset.key)), [ONE, PLANK, FB], "keys");
  eq(await p.getByRole("checkbox").count(), 3, "three ticks");
  eq(await row(p, FB).locator("input.val").count(), 8, "six seconds fields, edge and weight");
  eq(await p.locator("#app .alert").innerText(), "", "no alert");
});
await check("T18", "a tick saves at once; after a reload the row is ticked; the record holds the date and the one item", async () => {
  await tick(p, "Plank").check();
  await until(async () => (await stored(DAY))?.items?.[PLANK]?.done === true, "the tick is stored");
  eq(await stored(DAY), { date: DAY, items: { [PLANK]: { done: true, exercise: "plank", values: [] } } }, "record");
  await show(p);
  eq(await tick(p, "Plank").isChecked(), true, "ticked after reload");
  eq(await tick(p, "Deep squat").count(), 0, "not planned yet");
});
await check("T18", "a value saves on Enter and ticks its item; the value shows after a reload; emptying keeps the tick", async () => {
  await field(p, FB, "seconds:2:right").fill("7,5");
  await field(p, FB, "seconds:2:right").press("Enter");
  await field(p, FB, "kg:-:-").fill("10");
  await p.mouse.click(2, 2); // leaving the field saves it (the page margin: the hidden view title takes no click, L3)
  await until(async () => (await stored(DAY))?.items?.[FB]?.values?.length === 2, "the values are stored");
  eq((await stored(DAY)).items[FB], { done: true, exercise: "fingerboard", values: [{ unit: "seconds", rep: 2, side: "right", value: 7.5 }, { unit: "kg", rep: null, side: null, value: 10 }] }, "item");
  eq((await stored(DAY)).items[PLANK].done, true, "the other item is untouched");
  await show(p);
  eq(await field(p, FB, "seconds:2:right").inputValue(), "7.5", "value");
  eq(await field(p, FB, "kg:-:-").inputValue(), "10", "kg");
  eq(await tick(p, "Weighted fingerboard").isChecked(), true, "ticked by a value");
  await field(p, FB, "seconds:2:right").fill("");
  await field(p, FB, "seconds:2:right").press("Enter");
  await until(async () => (await stored(DAY)).items[FB].values.length === 1, "the value is gone");
  eq((await stored(DAY)).items[FB].done, true, "the tick stays");
});
await check("T21", "a later date shows its plan only; an earlier date has ticks and fields", async () => {
  await show(p, DAY);
  await p.getByRole("button", { name: "Next day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "none", null, T);
  eq(await p.locator("#app input").count(), 0, "no control on the later date");
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready", null, T);
  eq(await p.locator("#app .datetext").innerText(), "Thu 17 Dec 2026", "date");
  eq(await tick(p, "Plank").isChecked(), false, "the log of another day is not shown");
  eq(await p.locator("#app input.val").count() > 0, true, "fields on an earlier date");
});
await check("T23", "two sessions that touch different items of one day: both items are in the record, and the key is the date", async () => {
  await dayDoc(PREV).delete().catch(() => {});
  const q = await context.newPage();
  await show(p, PREV);
  await show(q, PREV);
  await tick(p, "One leg while brushing teeth").check();
  await tick(q, "Plank").check();
  await until(async () => { const d = await stored(PREV); return d && d.items[ONE]?.done && d.items[PLANK]?.done; }, "both items");
  const d = await stored(PREV);
  eq([d.date, Object.keys(d.items).sort()], [PREV, [ONE, PLANK].sort()], "record");
  eq((await adminDb.collection(`climbers/${uid}/days`).get()).docs.map((x) => x.id).sort(), [PREV, DAY], "one document for each date");
  await q.close();
});
await check("T25", "without a network a tick shows the message within 15 seconds and goes back; nothing is written when the network is back", async () => {
  await show(p, PREV);
  const before = await stored(PREV);
  await context.route(FIRESTORE, (r) => r.abort());
  const t0 = Date.now();
  await tick(p, "Plank").uncheck();
  await p.locator("#app .t-alert", { hasText: "Not saved. Check the connection and try again." }).waitFor({ timeout: 15000 });
  if (Date.now() - t0 > 15000) throw new Error("the message came too late");
  eq(await tick(p, "Plank").isChecked(), true, "back to the stored state");
  await field(p, PLANK, "seconds:1:-").fill("30");
  await field(p, PLANK, "seconds:1:-").press("Enter");
  await p.locator("#app .t-msg", { hasText: "Not saved" }).waitFor({ timeout: 15000 });
  eq(await field(p, PLANK, "seconds:1:-").inputValue(), "30", "the typed value stays");
  await context.unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq(await stored(PREV), before, "the record after the network is back");
});
await check("T26", "a step to another date during a save keeps the save for its date", async () => {
  await show(p, DAY);
  await tick(p, "Plank").uncheck();
  await p.getByRole("button", { name: "Previous day" }).click(); // at once, while the save runs
  await until(async () => (await stored(DAY))?.items?.[PLANK]?.done === false, "the save lands on its own date");
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready", null, T);
  eq(await p.locator("#app .datetext").innerText(), "Thu 17 Dec 2026", "the browsed date");
  eq(await tick(p, "Plank").isChecked(), true, "the log of the 17th, from the server");
  eq((await stored(PREV)).items[PLANK].done, true, "the 17th is untouched by the save of the 18th");
  eq(await p.locator("#app .t-alert").innerText(), "", "no alert");
});

await context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
