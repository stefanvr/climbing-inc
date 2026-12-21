// Drives N19 (scenarios/track/training.md) in Chromium against `vite preview` of the production build, the Auth emulator and the
// Firestore emulator (emulators:exec sets the hosts): the signed-in page adds, changes and deletes a note, reloads, deletes a route in
// Session and loses the link in the note, and fails offline. The ?today= hook fixes the current date of the page. The rules use the
// real clock, so every stored date is in the past of any later day. No assertion reads the clock. Set TRAINING_APP_SHOTS to a folder
// for screenshots.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const URL_ = "http://127.0.0.1:4177/";
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = process.env.TRAINING_APP_SHOTS;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("training check refused: run it through npm test (it needs both emulators).");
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
const GYM = "nl-ivy-climbing-sittard";

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4177", "--strictPort"], { stdio: "ignore" });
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
await signIn(p, "Training Climber", "training@example.com");
await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
for (const script of ["seed-plan.mjs", "seed-basecamp.mjs"]) {
  const seeded = spawnSync("node", [`scripts/${script}`, "training@example.com"], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
}
const uid = (await adminAuth.getUserByEmail("training@example.com")).uid;
const noteDoc = (id) => adminDb.doc(`climbers/${uid}/notes/${id}`);
const routeDoc = (id) => adminDb.doc(`climbers/${uid}/routes/${id}`);
const stored = async (id) => { const s = await noteDoc(id).get(); return s.exists ? s.data() : null; };
const allNotes = async () => (await adminDb.collection(`climbers/${uid}/notes`).get()).docs.map((d) => d.id).sort();
const seedRoute = (date, n, over = {}) => routeDoc(`${date}-app-${n}`).set({
  id: `${date}-app-${n}`, date, source: "app", source_id: null, kind: "route", grade: "6a", rope: "top_rope", result: "redpoint", repeat: false, tries: 1, name: null, wall: null,
  colour: null, colour2: null, comment: null, gym: "IVY Climbing", gym_slug: GYM, extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: null,
  colour2_chip: null, drills: [], tags: {}, ...over,
});
let loads = 0;
const open = async (page, hash = "training-log", date = DAY) => {
  await page.goto(`${URL_}?today=${date}&load=${++loads}#${hash}`); // a new query makes a full load
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  if (hash === "training-log") await page.waitForFunction(() => ["ready", "none", "failed"].includes(document.querySelector("#app .notes")?.dataset.state ?? ""), null, T);
  else await page.waitForFunction(() => ["ready", "gym", "failed", "none"].includes(document.querySelector("#app .routes")?.dataset.state ?? ""), null, T);
};
const group = (scope, name) => scope.getByRole("group", { name, exact: true });
const chip = (scope, g, name) => group(scope, g).getByRole("button", { name, exact: true });
const FIRESTORE = /^http:\/\/127\.0\.0\.1:8080\//; // VITE_FIRESTORE_EMULATOR_HOST of the test build (scripts/demo-env.mjs)
const form = p.locator("#n-form");
const card = (id) => p.locator(`#n-list article[data-id="${id}"]`);
const shot = async (name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await p.mouse.move(0, 0);
  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme });
    await sleep(200);
    await p.screenshot({ path: `${SHOTS}/training-notes-app-${name}-${scheme}.png`, fullPage: true });
  }
  await p.emulateMedia({ colorScheme: "light" });
};

await seedRoute(DAY, 1, { grade: "6a+", name: "Series A" });
await seedRoute(DAY, 2, { grade: "5c", result: "attempt" });
await check("N1", "Training shows the heading, the empty line and the form on the signed-in page", async () => {
  await open(p);
  eq(await p.locator("#app .notes h2").innerText(), "Training notes", "heading");
  eq(await p.locator("#n-empty").innerText(), "No training notes on this date.", "empty");
  eq(await form.locator(".nroutepick li").count(), 2, "the two routes of the date");
  await shot("empty");
});
await check("N19", "Add stores the record of training.md; it is still there after a reload; the session and the routes are not touched", async () => {
  await chip(form, "Skills", "Silent feet").click();
  await chip(form, "Drills", "Eyes-on-feet warm-up").click();
  await form.locator('input[type="checkbox"]').first().check();
  await chip(form, "Drill chip", "Ex").click();
  await p.locator("#n-text").fill(" Heel hook ");
  await p.locator("#n-add").click();
  await p.getByText("Added.", { exact: true }).waitFor(T);
  const r = await stored(`${DAY}-app-1`);
  const created = r.created; delete r.created;
  eq(r, { id: `${DAY}-app-1`, date: DAY, text: "Heel hook", tags: ["FOOT-001", "DRILL-004"], routes: [`${DAY}-app-1`], skill: null, origin: "app", chips: ["ex"] }, "record");
  eq(new Date(created).toISOString(), created, "created is an ISO time");
  eq((await adminDb.collection(`climbers/${uid}/sessions`).get()).size, 0, "no session stored");
  await open(p);
  eq(await card(`${DAY}-app-1`).locator(".ntext").innerText(), "Heel hook", "after a reload");
  eq(await card(`${DAY}-app-1`).getAttribute("data-state"), "collapsed", "collapsed");
  eq(await card(`${DAY}-app-1`).locator(".nroutes .rtitle").innerText(), "6a+ top-rope", "the route line");
});
await check("N19", "a second note, a change and a delete store what they show; a reload shows the result", async () => {
  await p.locator("#n-text").fill("Second");
  await chip(form, "Drill chip", "Warmup").click();
  await p.locator("#n-add").click();
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await stored(`${DAY}-app-2`)).chips, ["warmup"], "second note");
  await card(`${DAY}-app-1`).locator(".nedit").click();
  await card(`${DAY}-app-1`).locator("textarea").fill("Heel hook, better");
  await chip(card(`${DAY}-app-1`), "Skills", "Silent feet").click();
  if (SHOTS) await shot("cards");
  await card(`${DAY}-app-1`).locator(".nsave").click();
  await p.waitForFunction(() => document.querySelector('#n-list article[data-state="open"]') === null, null, T);
  const r = await stored(`${DAY}-app-1`);
  eq([r.text, r.tags, r.routes, r.chips, r.origin], ["Heel hook, better", ["DRILL-004"], [`${DAY}-app-1`], ["ex"], "app"], "changed");
  await card(`${DAY}-app-2`).locator(".nedit").click();
  await card(`${DAY}-app-2`).locator(".ndel").click();
  await p.waitForFunction(() => document.querySelectorAll("#n-list article").length === 1, null, T);
  eq(await allNotes(), [`${DAY}-app-1`], "documents");
  await open(p);
  eq(await p.locator("#n-list article").count(), 1, "after a reload");
});
await check("N17", "the delete of a route in Session takes it out of the note that links it; a note with no route and no text goes", async () => {
  await noteDoc(`${DAY}-app-3`).set({ id: `${DAY}-app-3`, date: DAY, text: "", tags: ["MOV-003"], routes: [`${DAY}-app-1`], created: "2026-12-17T10:03:00.000Z", skill: null, origin: "app", chips: [] });
  await noteDoc(`${DAY}-app-4`).set({ id: `${DAY}-app-4`, date: DAY, text: "Keep", tags: [], routes: [`${DAY}-app-1`, `${DAY}-app-2`], created: "2026-12-17T10:04:00.000Z", skill: null, origin: "app", chips: [] });
  await open(p, "session");
  await p.locator(`#r-list li[data-id="${DAY}-app-1"] .rdel`).click();
  await p.waitForFunction((id) => !document.querySelector(`#r-list li[data-id="${id}"]`), `${DAY}-app-1`, T);
  eq((await routeDoc(`${DAY}-app-1`).get()).exists, false, "the route is gone");
  eq((await stored(`${DAY}-app-1`)).routes, [], "the first note keeps its text and loses the route");
  eq(await stored(`${DAY}-app-3`), null, "the note with no route and no text goes");
  eq((await stored(`${DAY}-app-4`)).routes, [`${DAY}-app-2`], "the other note");
  await open(p);
  eq(await p.locator("#n-list article").count(), 2, "Training shows the two notes");
  eq(await card(`${DAY}-app-4`).locator(".nroutes li").count(), 1, "one route line");
});
await check("N9", "without a network an add and a delete show their message at the button or in the card, store and remove nothing, also when the network is back; the input stays", async () => {
  const before = await allNotes();
  await p.locator("#n-text").fill("offline note");
  await context.route(FIRESTORE, (r) => r.abort());
  await p.locator("#n-add").click();
  const t0 = Date.now();
  await p.locator("#app #n-status", { hasText: "Not saved." }).waitFor({ timeout: 40000 });
  console.log(`  status: ${await p.locator("#n-status").innerText()}`);
  console.log(`  (the message of the failed add came after ${Math.round((Date.now() - t0) / 1000)} s)`);
  eq(await p.locator("#app .n-alert").innerText(), "", "the top alert stays empty");
  if (SHOTS) { await p.mouse.move(0, 0); await p.locator("#n-status").scrollIntoViewIfNeeded(); await sleep(800); await p.screenshot({ path: `${SHOTS}/training-notes-app-failed-light.png` }); }
  eq(await p.locator("#n-text").inputValue(), "offline note", "the input stays");
  await card(`${DAY}-app-1`).locator(".nedit").click();
  await card(`${DAY}-app-1`).locator(".ndel").click();
  await card(`${DAY}-app-1`).getByText("Not deleted. Check the connection and try again.", { exact: true }).waitFor({ timeout: 40000 });
  await context.unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq(await allNotes(), before, "nothing written or removed when the network is back");
  await p.locator("#n-add").click();
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await stored(`${DAY}-app-5`)).text, "offline note", "saved at last");
});
await check("N19", "an offline delete of a route keeps the route and the notes as they were", async () => {
  await seedRoute(DAY, 7);
  await noteDoc(`${DAY}-app-6`).set({ id: `${DAY}-app-6`, date: DAY, text: "", tags: [], routes: [`${DAY}-app-7`], created: "2026-12-17T10:06:00.000Z", skill: null, origin: "app", chips: [] });
  await open(p, "session");
  await context.route(FIRESTORE, (r) => r.abort());
  await p.locator(`#r-list li[data-id="${DAY}-app-7"] .rdel`).click();
  await p.locator(`#r-list li[data-id="${DAY}-app-7"]`).getByText("Not deleted.").waitFor({ timeout: 40000 });
  await context.unroute(FIRESTORE);
  await sleep(3000);
  eq([(await routeDoc(`${DAY}-app-7`).get()).exists, (await stored(`${DAY}-app-6`))?.routes], [true, [`${DAY}-app-7`]], "the route and the note stay");
});
await check("N18", "an earlier date shows its own notes; at 320 px nothing scrolls sideways", async () => {
  await noteDoc("2026-12-15-app-1").set({ id: "2026-12-15-app-1", date: "2026-12-15", text: "Earlier", tags: ["FOOT-001"], routes: [], created: "2026-12-15T10:00:00.000Z", skill: null, origin: "app", chips: ["warmup"] });
  await open(p, "training-log", "2026-12-15");
  eq(await p.locator("#n-list .ntext").allInnerTexts(), ["Earlier"], "the notes of that date only");
  await p.setViewportSize({ width: 320, height: 740 });
  await card("2026-12-15-app-1").locator(".nedit").click();
  eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "overflow at 320 px");
  await p.setViewportSize({ width: 375, height: 740 });
});

await context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
