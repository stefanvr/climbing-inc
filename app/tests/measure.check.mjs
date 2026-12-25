// Drives M1, M6, M11, M12, M15, M19 and M22 (scenarios/track/measure.md) in Chromium against `vite preview` of the production build, the Auth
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
import { realMeasure } from "./lib/real-measure.mjs";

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
// The app bundles the real Catalog and the check seeds the real plan: the rows come from the data (lib/real-measure.mjs), no item is named here.
const R = realMeasure();
const { plain, sided, own } = R;
const PLAIN = R.result(plain.row, plain.step, null, 7), OWN = R.result(own, null, null, 70.5);
const LEFT = R.result(sided.row, sided.step, "left", 3), RIGHT = R.result(sided.row, sided.step, "right", 4);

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
  eq(await nav.locator(".row.sub a").allInnerTexts(), ["Measure", "Today", "Session", "Training"], "the Track views");
  await marked("Measure").waitFor(T);
  eq(await p.locator("#m-form .m-row").count(), 5, "five test values");
  eq(await p.locator("#app .measure h2").allInnerTexts(), ["LOG", "HISTORY"], "the Log and History headings");
  eq(await p.locator("#app .measure details.m-fold").evaluate((d) => d.open), true, "the card is open on the current date");
  eq(await p.locator("#m-empty").innerText(), "No measures yet.", "empty history");
  eq(await dateText(), "Thu 17 Dec 2026", "the current date");
});
await check("M22", "L15: the date bar starts 12 px below the top bar, and the Log heading 12 px below the date bar", async () => {
  await open(p);
  await p.evaluate(() => window.scrollTo(0, 0));
  const g = await p.evaluate(() => {
    const top = document.querySelector("nav.top").getBoundingClientRect(), bar = document.querySelector(".daynav").getBoundingClientRect();
    return [bar.top - top.bottom, document.querySelector("#app .measure h2").getBoundingClientRect().top - bar.bottom];
  });
  eq(g.map((x) => Math.abs(x - 12) < 0.5), [true, true], `gaps ${g.join(", ")}`);
  // The date bar sticks 12 px below the real top bar: --topbar-h holds the height of nav.top (#bar has display: contents).
  const stick = await p.evaluate(() => [document.querySelector("nav.top").getBoundingClientRect().height + 12, parseFloat(getComputedStyle(document.querySelector(".daynav")).top)]);
  eq(Math.abs(stick[0] - stick[1]) < 0.5, true, `the sticky top is ${stick[1]}, the top bar plus 12 is ${stick[0]}`);
});
await check("M6", "Save stores the record of measure.md and the history shows it; the record is still there after a reload (M11); the step is stored with its unit", async () => {
  await row(plain.row.id).locator("select").selectOption(plain.step);
  await row(plain.row.id).locator("input").fill("7");
  await row(sided.row.id).locator("select").selectOption(sided.step);
  await row(sided.row.id).locator("input").nth(0).fill("3");
  await row(own.id).locator("input").fill("70.5");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const order = R.rows.map((r) => r.id);
  const sort = (rs) => rs.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));
  eq(await stored(DAY), { date: DAY, note: "", results: sort([PLAIN, LEFT, OWN]) }, "record");
  await p.locator("#m-history .m-hrow").first().waitFor(T);
  await shot("saved");
  await open(p);
  eq(await row(plain.row.id).locator("select").inputValue(), plain.step, "step after a reload");
  eq([await row(plain.row.id).locator("input").inputValue(), await row(own.id).locator("input").inputValue()], ["7", "70.5"], "values after a reload");
  eq(await p.locator("#m-history .m-hrow .m-hdate").allInnerTexts(), ["Thu 17 Dec 2026"], "history");
});
await check("M8", "a second save on the page replaces one value and keeps the rest of the record", async () => {
  await row(plain.row.id).locator("input").fill("8");
  await row(sided.row.id).locator("input").nth(1).fill("4");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const order = R.rows.map((r) => r.id);
  const want = [[plain.row.id, null, 8], [sided.row.id, "left", 3], [sided.row.id, "right", 4], [own.id, null, 70.5]].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
  eq((await stored(DAY)).results.map((r) => [r.id, r.side, r.value]), want, "merged");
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
  await p.locator("#m-form").waitFor({ state: "attached", ...T });
  eq(await dateText(), "Sun 13 Dec 2026", "on Measure");
  await nav.getByRole("link", { name: "Plan", exact: true }).click();
  await nav.getByRole("link", { name: "Track", exact: true }).click();
  await nav.getByRole("link", { name: "Measure", exact: true }).click();
  await p.locator("#m-form").waitFor({ state: "attached", ...T });
  eq(await dateText(), "Thu 17 Dec 2026", "after leaving Track");
});
await check("M19", "a press on a row of the history sets the Track date: the form shows that measure and Today, Session and Training show the same date", async () => {
  await measureDoc("2026-12-14").set({ date: "2026-12-14", note: "baseline", results: [OWN] });
  await open(p);
  eq(await p.locator("#m-history .m-hrow .m-hdate").allInnerTexts(), ["Thu 17 Dec 2026", "Mon 14 Dec 2026"], "two rows, newest first");
  await p.locator('#m-history .m-hrow[data-date="2026-12-14"]').click();
  await p.waitForFunction(() => document.querySelector(".daynav .datetext")?.textContent === "Mon 14 Dec 2026" && document.querySelector(".daynav")?.dataset.log === "ready", null, T);
  eq(await p.locator("#app .measure details.m-fold").evaluate((d) => d.open), false, "the card is closed on an earlier date");
  eq(await p.locator("#m-summary").innerText(), `${R.line(OWN)} \u00b7 Note: baseline`, "the summary shows that measure");
  eq([await row(own.id).locator("input").inputValue(), await p.locator("#m-note").inputValue()], ["70.5", "baseline"], "the form holds that measure");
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
  const base = R.seed[0];
  await open(p, "measure", base.date);
  eq(await p.locator(`#m-history .m-hrow[data-date="${base.date}"] .m-hline`).allInnerTexts(), base.results.map(R.line), "the baseline in the history");
  const first = base.results.find((r) => r.side !== "right");
  eq(await row(first.id).locator("input").first().inputValue(), String(first.value), "the form");
  await shot("baseline");
});
await check("M12", "without a network Save shows its message at the button, stores nothing, also when the network is back; the input stays", async () => {
  await open(p);
  const before = await allMeasures();
  await row(own.id).locator("input").fill("80");
  eq(await p.locator("#app .measure details.m-fold").evaluate((d) => d.open), true, "the card is open before the save");
  await context.route(FIRESTORE, (r) => r.abort());
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.locator("#app #m-status", { hasText: "Not saved." }).waitFor({ timeout: 40000 });
  eq(await p.locator("#m-status").innerText(), "Not saved. Check the connection and try again.", "message");
  eq(await p.locator("#app .m-alert").innerText(), "", "the top alert stays empty");
  eq([await row(own.id).locator("input").inputValue(), await p.locator("#app .measure details.m-fold").evaluate((d) => d.open)], ["80", true], "the input stays and the card stays open");
  if (SHOTS) { await p.mouse.move(0, 0); await p.locator("#m-status").scrollIntoViewIfNeeded(); await sleep(800); await p.screenshot({ path: `${SHOTS}/measure-failed-light.png` }); }
  await context.unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq([await allMeasures(), (await stored(DAY)).results.find((r) => r.id === own.id).value], [before, 70.5], "nothing written when the network is back");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(DAY)).results.find((r) => r.id === own.id).value, 80, "saved at last");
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
