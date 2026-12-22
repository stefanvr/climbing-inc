// Drives C38 (the Visited gyms filter of Location, scenarios/catalog.md), S1, S3, S7, S8, S10, S12, S19 and S20 (scenarios/track/session.md) in Chromium against `vite preview` of the
// production build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts). The ?today= hook fixes
// the current date of the page. The rules use the real clock, so every saved date is in the past of any later day
// (2026-12-15 and 2026-12-17); a later date than the current date is only looked at, never written. No assertion reads
// the clock. The form itself is checked in session-view.check.mjs. Set SESSION_SHOTS to a folder to write screenshots
// (375 px, light and dark).
import { spawn, spawnSync } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";
import { realSession } from "./lib/real-session.mjs";

const PORT = previewPort(4175);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = process.env.SESSION_SHOTS;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("session check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };
const DAY = "2026-12-17", EARLIER = "2026-12-15"; // a Thursday and a Tuesday of week A
const R = await realSession(); // the defaults of the real plan and Basecamp, worked out from the data (the app bundles the real Catalog)
const SYM = { fingers: "none", ankle: "none", knee: "none", fatigue: "none" };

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
await signIn(p, "Session Climber", "session@example.com");
await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
for (const script of ["seed-plan.mjs", "seed-basecamp.mjs"]) {
  const seeded = spawnSync("node", [`scripts/${script}`, "session@example.com"], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
}
const uid = (await adminAuth.getUserByEmail("session@example.com")).uid;
const sessionDoc = (d) => adminDb.doc(`climbers/${uid}/sessions/${d}`);
const stored = async (d) => { const s = await sessionDoc(d).get(); return s.exists ? s.data() : null; };
let loads = 0;
const open = async (page, date = DAY, hash = "#session") => {
  await page.goto(`${URL_}?today=${date}&load=${++loads}${hash}`); // a new query makes a full load
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  await page.waitForFunction(() => ["ready", "none", "failed"].includes(document.querySelector(".daynav")?.dataset.log ?? ""), null, T);
};
const group = (page, name) => page.getByRole("group", { name, exact: true });
const chip = (page, g, name) => group(page, g).getByRole("button", { name, exact: true });
const pressed = (page, g) => group(page, g).locator('button[aria-pressed="true"]').allInnerTexts();
const until = async (fn, what) => { for (let i = 0; i < 40; i++) { if (await fn()) return; await sleep(150); } throw new Error(`timeout: ${what}`); };
const dateText = (page) => page.locator(".daynav .datetext").innerText();
const marked = (page, name) => page.getByRole("navigation").locator('.row.sub a[aria-current="page"]', { hasText: name });
const FIRESTORE = new RegExp(`^http://${process.env.FIRESTORE_EMULATOR_HOST.replace(/\./g, "\\.")}/`); // VITE_FIRESTORE_EMULATOR_HOST of the test build (scripts/demo-env.mjs)
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await p.mouse.move(0, 0); // no hover look on a chip
  for (const scheme of ["light", "dark"]) { await p.emulateMedia({ colorScheme: scheme }); await p.evaluate(() => window.scrollTo(0, 0)); await sleep(200); await p.screenshot({ path: `${SHOTS}/session-form-${name}-${scheme}.png`, fullPage: true }); }
  await p.emulateMedia({ colorScheme: "light" });
};

await check("S1", "Session shows the heading, the date bar and the form with the focus of the plan pressed; the view is marked in the row of views", async () => {
  await open(p);
  eq(await p.locator("h1").innerText(), "Session", "heading");
  eq(await dateText(p), "Thu 17 Dec 2026", "date");
  eq(await p.locator("#app .s-form legend").innerText(), "Climbing session", "legend");
  eq(await pressed(p, "Focus"), [R.form(DAY).focus], "focus");
  eq(await pressed(p, "Location"), [R.locationName], "location");
  await marked(p, "Session").waitFor(T);
  eq(await p.getByRole("navigation").locator(".row.sub a").allInnerTexts(), ["Measure", "Today", "Session", "Training", "Menu"], "views");
  await shot("empty");
});
await check("S7", "Save stores the session; after a reload the stored values show; the record has the ten keys", async () => {
  await chip(p, "Intensity", "easy").click();
  await chip(p, "Additions", "lead").click();
  await group(p, "Feel").getByText("4", { exact: true }).click();
  await chip(p, "Fingers", "mild").click();
  await p.getByLabel("Note (optional)").fill("Felt light.");
  await shot("filled");
  await p.setViewportSize({ width: 320, height: 740 });
  await shot("filled-320");
  await p.setViewportSize({ width: 375, height: 740 });
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  await until(async () => !!(await stored(DAY)), "the session is stored");
  eq(await stored(DAY), { date: DAY, location: R.base.location, gym_slug: R.base.gym, focus: R.form(DAY).focus, intensity: "easy", additions: ["lead"], feel: 4, lead_confidence: null, symptoms: { ...SYM, fingers: "mild" }, note: "Felt light." }, "record");
  eq((await adminDb.collection(`climbers/${uid}/sessions`).get()).docs.map((d) => d.id), [DAY], "one document for the date");
  await open(p);
  eq([await pressed(p, "Intensity"), await pressed(p, "Additions"), await pressed(p, "Fingers"), await p.getByLabel("Note (optional)").inputValue()], [["easy"], ["lead"], ["mild"], "Felt light."], "after a reload");
});
await check("S8", "a new save replaces the session as a whole; a cleared value stays empty after a reload", async () => {
  await chip(p, "Intensity", "easy").click();
  await group(p, "Feel").getByText("4", { exact: true }).click();
  await p.getByLabel("Note (optional)").fill("");
  await chip(p, "Additions", "lead").click();
  await chip(p, "Additions", "bouldering").click();
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  await until(async () => (await stored(DAY))?.note === null, "replaced");
  eq(await stored(DAY), { date: DAY, location: R.base.location, gym_slug: R.base.gym, focus: R.form(DAY).focus, intensity: null, additions: ["bouldering"], feel: null, lead_confidence: null, symptoms: { ...SYM, fingers: "mild" }, note: null }, "record");
  await open(p);
  eq([await pressed(p, "Intensity"), await pressed(p, "Additions")], [[], ["bouldering"]], "after a reload");
});
await check("S3", "a session at another gym stores the slug; the next form lists that gym under Visited gyms", async () => {
  await open(p, EARLIER);
  eq(await pressed(p, "Focus"), [R.form(EARLIER).focus], "focus of week A");
  await p.getByLabel("Other gym").selectOption(R.other.slug);
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  await until(async () => !!(await stored(EARLIER)), "stored");
  const s = await stored(EARLIER);
  eq([s.location, s.gym_slug], [null, R.other.slug], "gym");
  await open(p, DAY);
  eq(await p.getByLabel("Other gym").locator("optgroup").evaluateAll((l) => l.map((o) => [o.label, o.children.length ? o.children[0].textContent : null])), [["Visited gyms", R.firstVisited], ["More gyms", R.firstMore]], "groups");
  await open(p, EARLIER);
  eq(await p.getByLabel("Other gym").inputValue(), R.other.slug, "the stored gym");
  eq(await pressed(p, "Location"), [], "no chip");
});
await check("S12", "a later date shows no form and one line, and nothing is written; the date before shows the form", async () => {
  await open(p, DAY);
  const before = (await adminDb.collection(`climbers/${uid}/sessions`).get()).size;
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByText("A session can be logged on its date or later.", { exact: true }).waitFor(T);
  eq(await p.locator("#app #s-save, #app .s-form").count(), 0, "no form");
  await shot("later");
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Save", exact: true }).waitFor(T);
  eq((await adminDb.collection(`climbers/${uid}/sessions`).get()).size, before, "nothing written");
});
await check("S19", "a climbing activity on Today has the link Session, outside the tick label; the link opens Session on the same date; fitness has none", async () => {
  await open(p, DAY, "#today");
  await p.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  const link = p.locator("#app").getByRole("link", { name: "Session", exact: true });
  eq(await link.count(), 1, "one link");
  eq(await link.evaluate((a) => !a.closest("label")), true, "outside the label");
  eq(await p.getByRole("checkbox", { name: "Climbing" }).count(), 1, "the tick keeps its name");
  await shot("today-link");
  await p.getByRole("button", { name: "Previous day" }).click(); // Wed 16 Dec: fitness
  eq(await p.locator("#app").getByRole("link", { name: "Session" }).count(), 0, "no link on fitness");
  await p.getByRole("button", { name: "Next day" }).click();
  await link.click();
  await marked(p, "Session").waitFor(T);
  await p.getByRole("button", { name: "Save", exact: true }).waitFor(T);
  eq(await dateText(p), "Thu 17 Dec 2026", "same date");
});
await check("S20", "the Track date is shared by Today and Session and stays across the views of Track; leaving Track shows the current date", async () => {
  await open(p, DAY);
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await dateText(p), "Tue 15 Dec 2026", "stepped on Session");
  const nav = p.getByRole("navigation");
  await nav.getByRole("link", { name: "Today", exact: true }).click();
  await marked(p, "Today").waitFor(T);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await dateText(p), "Tue 15 Dec 2026", "on Today");
  await p.getByRole("button", { name: "Previous day" }).click();
  await nav.getByRole("link", { name: "Menu", exact: true }).click();
  await marked(p, "Menu").waitFor(T);
  await nav.getByRole("link", { name: "Session", exact: true }).click();
  await marked(p, "Session").waitFor(T);
  await p.locator("#s-save").waitFor({ ...T, state: "attached" }); // a past date starts closed (S22)
  eq(await dateText(p), "Mon 14 Dec 2026", "on Session after Menu");
  await nav.getByRole("link", { name: "Plan", exact: true }).click();
  await nav.getByRole("link", { name: "Track", exact: true }).click();
  await marked(p, "Today").waitFor(T);
  await p.locator("#app > h2", { hasText: "Activity" }).waitFor(T);
  eq(await dateText(p), "Thu 17 Dec 2026", "after leaving Track");
  await nav.getByRole("link", { name: "Session", exact: true }).click();
  await p.locator("#s-save").waitFor({ ...T, state: "attached" });
  eq(await dateText(p), "Thu 17 Dec 2026", "Session after leaving Track");
});
await check("C38", "signed in, Location has the filter Visited gyms; checked, it shows the gyms of the stored sessions; unchecked, every gym shows", async () => {
  const gyms = JSON.parse(readFileSync(new URL("../../data/catalog/gyms.json", import.meta.url).pathname, "utf8"));
  const slugs = [...new Set((await adminDb.collection(`climbers/${uid}/sessions`).get()).docs.map((d) => d.data().gym_slug).filter(Boolean))];
  const want = gyms.filter((g) => slugs.includes(g.slug)).map((g) => g.name).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  if (!want.length || want.length === gyms.length) throw new Error("the stored sessions need a visited gym and an unvisited one");
  await p.goto(`${URL_}?today=${DAY}&load=${++loads}#location`);
  await p.getByRole("heading", { name: "Location", level: 1 }).waitFor(T);
  const box = p.getByLabel("Visited gyms", { exact: true });
  await box.waitFor(T);
  await until(async () => !(await box.isDisabled()), "the filter waits for the read");
  const names = () => p.locator("table.gyms tbody tr td:first-child").allInnerTexts();
  eq((await names()).length, gyms.length, "every gym at the start");
  await box.check();
  eq(await names(), want, "visited gyms");
  await box.uncheck();
  eq((await names()).length, gyms.length, "every gym again");
});
await check("S10", "without a network Save shows the message and writes nothing, also when the network is back; the input stays", async () => {
  await open(p, DAY);
  const before = await stored(DAY);
  await p.getByLabel("Note (optional)").fill("offline note");
  await context.route(FIRESTORE, (r) => r.abort());
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.locator("#app #s-status", { hasText: "Not saved. Check the connection and try again." }).waitFor({ timeout: 15000 });
  eq(await p.locator("#app .s-alert").innerText(), "", "the top alert stays empty; the message is at the button");
  if (SHOTS) { await p.mouse.move(0, 0); await p.locator("#s-status").scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/session-form-failed-light.png` }); }
  eq(await p.getByLabel("Note (optional)").inputValue(), "offline note", "the input stays");
  await context.unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq(await stored(DAY), before, "nothing written when the network is back");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await stored(DAY)).note, "offline note", "saved at last");
});

await context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
