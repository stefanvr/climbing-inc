// Drives M6, M11, M12, M15 and M19 (scenarios/track/measure.md) in Chromium against `vite preview` of the production build, the Auth
// emulator and the Firestore emulator (emulators:exec sets the hosts): the signed-in page saves a measure, reloads, steps the Track date
// through the views of Track, opens a date from a row of the history, and fails offline. The ?today= hook fixes the current date of the
// page. The rules use the real clock, so every stored date is in the past of any later day. No assertion reads the clock. Set
// MEASURE_APP_SHOTS to a folder for screenshots.
import { spawn, spawnSync } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";

const PORT = previewPort(4179);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = process.env.MEASURE_APP_SHOTS;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("measure check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };
const DAY = "2026-12-17";

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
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
const context = await browser.newContext({ viewport: { width: 375, height: 740 } });
context.setDefaultTimeout(8000);
const p = await context.newPage();
await p.goto(URL_);
await signIn(p, "Measure Climber", "measure@example.com");
await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
for (const script of ["seed-plan.mjs", "seed-basecamp.mjs"]) {
  const seeded = spawnSync("node", [`scripts/${script}`, "measure@example.com"], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
}
const uid = (await adminAuth.getUserByEmail("measure@example.com")).uid;
const measureDoc = (date) => adminDb.doc(`climbers/${uid}/measures/${date}`);
const stored = async (date) => { const s = await measureDoc(date).get(); return s.exists ? s.data() : null; };
const allMeasures = async () => (await adminDb.collection(`climbers/${uid}/measures`).get()).docs.map((d) => d.id).sort();
const res = (id, side, value, step, unit) => ({ id, side, value, step, unit });
let loads = 0;
const open = async (page, hash = "measure", date = DAY) => {
  await page.goto(`${URL_}?today=${date}&load=${++loads}#${hash}`); // a new query makes a full load
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  await page.waitForFunction(() => ["ready", "none", "failed"].includes(document.querySelector(".daynav")?.dataset.log ?? ""), null, T);
};
const dateText = () => p.locator(".daynav .datetext").innerText();
const nav = p.getByRole("navigation");
const marked = (name) => nav.locator('.row.sub a[aria-current="page"]', { hasText: name });
const FIRESTORE = new RegExp(`^http://${process.env.FIRESTORE_EMULATOR_HOST.replace(/\./g, "\\.")}/`); // VITE_FIRESTORE_EMULATOR_HOST of the test build (scripts/demo-env.mjs)
const row = (id) => p.locator(`#m-form .m-row[data-id="${id}"]`);
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await p.mouse.move(0, 0);
  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme });
    await p.evaluate(() => window.scrollTo(0, 0));
    await sleep(200);
    await p.screenshot({ path: `${SHOTS}/measure-${name}-${scheme}.png`, fullPage: true });
  }
  await p.emulateMedia({ colorScheme: "light" });
};

await check("M1", "Measure is the first item of the Track bar, shows the date bar, the form and the empty history on the signed-in page", async () => {
  await open(p);
  eq(await nav.locator(".row.sub a").allInnerTexts(), ["Measure", "Today", "Menu", "Session", "Training"], "the Track views");
  await marked("Measure").waitFor(T);
  eq(await p.locator("#m-form .m-row").count(), 5, "five test values");
  eq(await p.locator("#m-empty").innerText(), "No measures yet.", "empty history");
  eq(await dateText(), "Thu 17 Dec 2026", "the current date");
});
await check("M22", "L15: the date bar starts 12 px below the top bar, and the form 12 px below the date bar", async () => {
  await open(p);
  await p.evaluate(() => window.scrollTo(0, 0));
  const g = await p.evaluate(() => {
    const top = document.querySelector("nav.top").getBoundingClientRect(), bar = document.querySelector(".daynav").getBoundingClientRect();
    return [bar.top - top.bottom, document.getElementById("m-form").getBoundingClientRect().top - bar.bottom];
  });
  eq(g.map((x) => Math.abs(x - 12) < 0.5), [true, true], `gaps ${g.join(", ")}`);
});
await check("M6", "Save stores the record of measure.md and the history shows it; the record is still there after a reload (M11); the step is stored with its unit", async () => {
  await row("push-ups").locator("select").selectOption("knee-push-ups");
  await row("push-ups").locator("input").fill("13");
  await row("slackline-stand").locator("select").selectOption("slackline-board-standing");
  await row("slackline-stand").locator("input").nth(0).fill("5");
  await row("weight").locator("input").fill("91.6");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await stored(DAY), { date: DAY, note: "", results: [res("push-ups", null, 13, "knee-push-ups", "reps"), res("slackline-stand", "left", 5, "slackline-board-standing", "seconds"), res("weight", null, 91.6, null, "kg")] }, "record");
  await p.locator("#m-history .m-hrow").first().waitFor(T);
  await shot("saved");
  await open(p);
  eq(await row("push-ups").locator("select").inputValue(), "knee-push-ups", "step after a reload");
  eq([await row("push-ups").locator("input").inputValue(), await row("weight").locator("input").inputValue()], ["13", "91.6"], "values after a reload");
  eq(await p.locator("#m-history .m-hrow .m-hdate").allInnerTexts(), ["Thu 17 Dec 2026"], "history");
});
await check("M8", "a second save on the page replaces one value and keeps the rest of the record", async () => {
  await row("push-ups").locator("input").fill("15");
  await row("slackline-stand").locator("input").nth(1).fill("10");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(DAY)).results.map((r) => [r.id, r.side, r.value]), [["push-ups", null, 15], ["slackline-stand", "left", 5], ["slackline-stand", "right", 10], ["weight", null, 91.6]], "merged");
});
await check("M15", "the Track date is shared by Measure, Today, Session and Training: a step on one shows the same date on the others; leaving Track shows the current date", async () => {
  await open(p);
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await dateText(), "Tue 15 Dec 2026", "stepped on Measure");
  await nav.getByRole("link", { name: "Today", exact: true }).click();
  await marked("Today").waitFor(T);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await dateText(), "Tue 15 Dec 2026", "on Today");
  await p.getByRole("button", { name: "Previous day" }).click();
  await nav.getByRole("link", { name: "Session", exact: true }).click();
  await marked("Session").waitFor(T);
  eq(await dateText(), "Mon 14 Dec 2026", "on Session");
  await nav.getByRole("link", { name: "Training", exact: true }).click();
  await marked("Training").waitFor(T);
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await dateText(), "Sun 13 Dec 2026", "stepped on Training");
  await nav.getByRole("link", { name: "Measure", exact: true }).click();
  await marked("Measure").waitFor(T);
  await p.locator("#m-form").waitFor(T);
  eq(await dateText(), "Sun 13 Dec 2026", "on Measure");
  await nav.getByRole("link", { name: "Plan", exact: true }).click();
  await nav.getByRole("link", { name: "Track", exact: true }).click();
  await nav.getByRole("link", { name: "Measure", exact: true }).click();
  await p.locator("#m-form").waitFor(T);
  eq(await dateText(), "Thu 17 Dec 2026", "after leaving Track");
});
await check("M19", "a press on a row of the history sets the Track date: the form shows that measure and Today, Session and Training show the same date", async () => {
  await measureDoc("2026-12-14").set({ date: "2026-12-14", note: "baseline", results: [res("weight", null, 91.6, null, "kg")] });
  await open(p);
  eq(await p.locator("#m-history .m-hrow .m-hdate").allInnerTexts(), ["Thu 17 Dec 2026", "Mon 14 Dec 2026"], "two rows, newest first");
  await p.locator('#m-history .m-hrow[data-date="2026-12-14"]').click();
  await p.waitForFunction(() => document.querySelector(".daynav .datetext")?.textContent === "Mon 14 Dec 2026" && document.querySelector(".daynav")?.dataset.log === "ready", null, T);
  eq([await row("weight").locator("input").inputValue(), await p.locator("#m-note").inputValue()], ["91.6", "baseline"], "the form shows that measure");
  for (const view of ["Today", "Session", "Training"]) {
    await nav.getByRole("link", { name: view, exact: true }).click();
    await marked(view).waitFor(T);
    await p.waitForFunction(() => ["ready", "none", "failed", "loading"].includes(document.querySelector(".daynav")?.dataset.log ?? "ready"), null, T);
    eq(await dateText(), "Mon 14 Dec 2026", `on ${view}`);
  }
});
await check("M17", "after the seed run of the baseline the history shows it like any other measure, and the form of that date shows its steps and values", async () => {
  const seeded = spawnSync("node", ["scripts/seed-measures.mjs", "measure@example.com", "--overwrite"], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) throw new Error(`seed failed: ${seeded.stderr}`);
  await open(p, "measure", "2026-12-14");
  eq(await p.locator('#m-history .m-hrow[data-date="2026-12-14"] .m-hline').allInnerTexts(), [
    "Push ups: 13 reps (Knee push-ups)", "Dead hang: 22 seconds (Dead hang)", "Slackline stand, left: 5 seconds (Slackline \u2014 standing)",
    "Slackline stand, right: 10 seconds (Slackline \u2014 standing)", "Weight: 91.6 kg"], "the baseline in the history");
  eq([await row("push-ups").locator("select").inputValue(), await row("push-ups").locator("input").inputValue(), await row("weight").locator("input").inputValue()], ["knee-push-ups", "13", "91.6"], "the form");
  await shot("baseline");
});
await check("M12", "without a network Save shows its message at the button, stores nothing, also when the network is back; the input stays", async () => {
  await open(p);
  const before = await allMeasures();
  await row("weight").locator("input").fill("80");
  await context.route(FIRESTORE, (r) => r.abort());
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.locator("#app #m-status", { hasText: "Not saved." }).waitFor({ timeout: 40000 });
  eq(await p.locator("#m-status").innerText(), "Not saved. Check the connection and try again.", "message");
  eq(await p.locator("#app .m-alert").innerText(), "", "the top alert stays empty");
  eq(await row("weight").locator("input").inputValue(), "80", "the input stays");
  if (SHOTS) { await p.mouse.move(0, 0); await p.locator("#m-status").scrollIntoViewIfNeeded(); await sleep(800); await p.screenshot({ path: `${SHOTS}/measure-failed-light.png` }); }
  await context.unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq([await allMeasures(), (await stored(DAY)).results.find((r) => r.id === "weight").value], [before, 91.6], "nothing written when the network is back");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(DAY)).results.find((r) => r.id === "weight").value, 80, "saved at last");
});
await check("M14", "a date later than the current date shows the line and writes nothing", async () => {
  await open(p);
  await p.getByRole("button", { name: "Next day" }).click();
  await p.locator(".m-later").waitFor(T);
  eq(await p.locator(".m-later").innerText(), "A measure can be logged on its date or later.", "the line");
  eq([await p.locator("#m-form").count(), await p.locator("#m-history, #m-empty").count()], [0, 0], "no form, no history");
});

await context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
