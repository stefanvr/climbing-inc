// Drives R6, R8, R11, R12, R14 and R23 (scenarios/track/routes.md) in Chromium against `vite preview` of the production build, the
// Auth emulator and the Firestore emulator (emulators:exec sets the hosts). The ?today= hook fixes the current date of the page.
// The rules use the real clock, so every stored date is in the past of any later day (2026-12-17 and 2026-12-15). No assertion
// reads the clock. The form itself is checked in route-log-view.check.mjs. Set ROUTE_SHOTS to a folder to write screenshots
// (375 px light and dark, and 320 px).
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
import { realSession } from "./lib/real-session.mjs";

const PORT = previewPort(4176);
const URL_ = `http://127.0.0.1:${PORT}/`;
const ROOT = new URL("../", import.meta.url).pathname;
const SHOTS = process.env.ROUTE_SHOTS;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("route check refused: run it through npm test (it needs both emulators).");
  process.exit(1);
}

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { timeout: 8000 };
const DAY = "2026-12-17", EARLIER = "2026-12-15";
const R = await realSession(); // the gym of the base location of the real Basecamp record, worked out from the data (the app bundles the real Catalog)
const GYM = R.base.gym;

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
await signIn(p, "Route Climber", "routes@example.com");
await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
for (const script of ["seed-plan.mjs", "seed-basecamp.mjs"]) {
  const seeded = spawnSync("node", [`scripts/${script}`, "routes@example.com"], { cwd: ROOT, encoding: "utf8" });
  if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
}
const uid = (await adminAuth.getUserByEmail("routes@example.com")).uid;
// The gym route list of the gym of the base location: its walls give the wall chips.
await adminDb.doc(`climbers/${uid}/gymRouteLists/${GYM}`).set({ source: "8a.nu", gym: GYM, extracted_at: "2026-12-10T10:00:00Z", gym_routes: ["Wall C", "Wall 2", "Wall B", "Wall 10"].map((wall, i) => ({ id: i + 1, discipline: "rope", name: `R${i}`, grade: "6a", wall })) });
const routeDoc = (id) => adminDb.doc(`climbers/${uid}/routes/${id}`);
const stored = async (id) => { const s = await routeDoc(id).get(); return s.exists ? s.data() : null; };
const num = (id) => Number(id.split("-app-")[1]);
const all = async () => (await adminDb.collection(`climbers/${uid}/routes`).get()).docs.map((d) => d.id).sort((a, b) => num(a) - num(b));
const seedRoute = (date, n, over = {}) => routeDoc(`${date}-app-${n}`).set({
  id: `${date}-app-${n}`, date, source: "app", source_id: null, kind: "route", grade: "6a", rope: "top_rope", result: "redpoint", repeat: false, tries: 1, name: null, wall: null,
  colour: null, colour2: null, comment: null, gym: R.gymName, gym_slug: GYM, extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: null,
  colour2_chip: null, drills: [], tags: {}, ...over,
});
let loads = 0;
const open = async (page, date = DAY) => {
  await page.goto(`${URL_}?today=${date}&load=${++loads}#session`); // a new query makes a full load
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
  await page.waitForFunction(() => ["ready", "none", "failed"].includes(document.querySelector(".daynav")?.dataset.log ?? ""), null, T);
  await page.waitForFunction(() => ["ready", "gym", "failed", "none"].includes(document.querySelector("#app .routes")?.dataset.state ?? ""), null, T);
  // The Add route form starts closed, and a session of an earlier date too (R24, S22): the checks of the fields open the sections as they appear.
  await page.evaluate(() => { const open = () => document.querySelectorAll("details.fold-card:not([open])").forEach((d) => { d.open = true; }); open(); new MutationObserver(open).observe(document, { childList: true, subtree: true }); });
};
const group = (name) => p.locator("#app").getByRole("group", { name, exact: true });
const chip = (g, name) => group(g).getByRole("button", { name, exact: true });
const pressed = (g) => group(g).locator('button[aria-pressed="true"]').allInnerTexts();
const FIRESTORE = new RegExp(`^http://${process.env.FIRESTORE_EMULATOR_HOST.replace(/\./g, "\\.")}/`); // VITE_FIRESTORE_EMULATOR_HOST of the test build (scripts/demo-env.mjs)
const shot = async (name, schemes = ["light", "dark"], target = "#app .routes") => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await p.mouse.move(0, 0); // no hover look on a chip
  for (const scheme of schemes) {
    await p.emulateMedia({ colorScheme: scheme });
    await p.locator(target).first().scrollIntoViewIfNeeded();
    await sleep(200);
    await p.screenshot({ path: `${SHOTS}/session-routes-${name}-${scheme}.png`, fullPage: true });
  }
  await p.emulateMedia({ colorScheme: "light" });
};

await check("R1", "Routes shows below the session form: the heading, no routes, the form with the wall chips of the gym route list", async () => {
  await open(p);
  eq(await p.locator("#app .routes h2").innerText(), "Routes", "heading");
  eq(await p.locator("#r-list").innerText(), "No routes on this date.", "empty");
  eq(await group("Wall").getByRole("button").allInnerTexts(), ["Wall 2", "Wall 10", "Wall B", "Wall C"], "walls of the list, in name order");
  eq(await p.locator("#app .s-form legend").innerText(), "Climbing session", "the session form too");
  await shot("empty");
});
await check("R6", "Add stores one route with the shape of routes.md; it is still there after a reload; the session is not stored", async () => {
  await chip("Grade number", "6").click(); await chip("Grade letter", "a+").click(); await chip("Rope", "top-rope").click();
  await chip("Result", "Flash").click(); await chip("Wall", "Wall C").click(); await chip("Hold colour", "green").click();
  await p.locator("#r-name").fill("Route A");
  await p.locator("#r-add").click();
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq(await stored(`${DAY}-app-1`), {
    id: `${DAY}-app-1`, date: DAY, source: "app", source_id: null, kind: "route", grade: "6a+", rope: "top_rope", result: "flash", repeat: false, tries: 1, name: "Route A", wall: "Wall C",
    colour: null, colour2: null, comment: null, gym: R.gymName, gym_slug: GYM, extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: "green", colour2_chip: null, drills: [], tags: {},
  }, "record");
  eq((await adminDb.collection(`climbers/${uid}/sessions`).get()).size, 0, "no session stored");
  await open(p);
  eq(await p.locator("#r-list .rtitle").allInnerTexts(), ["6a+ top-rope"], "after a reload");
  eq(await p.locator("#r-list .rl2").innerText(), "Route A · Wall C · green", "second line");
});
await check("R8", "the next route takes the number after the highest, as a number: a route 9 and a route 10 stored by hand come before it", async () => {
  await seedRoute(DAY, 9, { grade: "5c" }); await seedRoute(DAY, 10, { grade: "7a", result: "attempt", rope: "lead", repeat: true });
  await open(p);
  eq(await p.locator("#r-list li.routeli").evaluateAll((l) => l.map((x) => x.dataset.id.slice(11))), ["app-1", "app-9", "app-10"], "order");
  await chip("Grade number", "4").click(); await chip("Kind", "boulder").click();
  await p.locator("#r-add").click();
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq(await all(), [1, 9, 10, 11].map((n) => `${DAY}-app-${n}`), "ids");
  eq((await stored(`${DAY}-app-11`)).rope, null, "a boulder has no rope");
  await shot("list");
});
await check("R12", "a change keeps the id, the gym and the fields that were not changed; Cancel stores nothing", async () => {
  await routeDoc(`${DAY}-app-1`).update({ colour: "#008000", extra: { project: true, zlaggable_id: "z1" } });
  await open(p);
  await p.locator('#r-list li[data-id$="app-1"] .rsel').click();
  await chip("Hold colour", "More").click();
  if (SHOTS) await shot("change");
  await p.locator("#r-cancel").click();
  await p.locator('#r-list li[data-id$="app-1"] .rsel').click();
  await chip("Result", "Redpoint").click();
  await p.locator("#r-add").click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const r = await stored(`${DAY}-app-1`);
  eq([r.result, r.name, r.wall, r.colour, r.colour_chip, r.gym, r.gym_slug, r.extra], ["redpoint", "Route A", "Wall C", "#008000", "green", R.gymName, GYM, { project: true, zlaggable_id: "z1" }], "record");
  eq(await all(), [1, 9, 10, 11].map((n) => `${DAY}-app-${n}`), "no new document");
});
await check("R14", "Delete removes the document after the server confirms; the other routes stay", async () => {
  await p.locator('#r-list li[data-id$="app-9"] .rdel').click();
  await p.waitForFunction(() => !document.querySelector('#r-list li[data-id$="app-9"]'), null, T);
  eq(await all(), [1, 10, 11].map((n) => `${DAY}-app-${n}`), "documents");
  await open(p);
  eq(await p.locator("#r-list li.routeli").count(), 3, "after a reload");
});
await check("R11", "without a network an add and a delete show their message at the button or in the line, store and remove nothing, also when the network is back; the input stays", async () => {
  const before = await all();
  await chip("Grade number", "5").click();
  await p.locator("#r-name").fill("offline route");
  await context.route(FIRESTORE, (r) => r.abort());
  await p.locator("#r-add").click();
  const t0 = Date.now();
  await p.locator("#app #r-status", { hasText: "Not saved." }).waitFor({ timeout: 40000 });
  console.log(`  status: ${await p.locator("#r-status").innerText()}`);
  console.log(`  (the message of the failed add came after ${Math.round((Date.now() - t0) / 1000)} s)`);
  eq(await p.locator("#app .s-alert").innerText(), "", "the top alert stays empty");
  if (SHOTS) { await p.mouse.move(0, 0); await p.locator("#r-status").scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/session-routes-failed-light.png` }); }
  eq(await p.locator("#r-name").inputValue(), "offline route", "the input stays");
  await p.locator('#r-list li[data-id$="app-10"] .rdel').click();
  await p.locator('#r-list li[data-id$="app-10"]').getByText("Not deleted. Check the connection and try again.", { exact: true }).waitFor({ timeout: 40000 });
  await context.unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq(await all(), before, "nothing written or removed when the network is back");
  await p.locator("#r-add").click();
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await stored(`${DAY}-app-12`)).name, "offline route", "saved at last");
  await p.locator('#r-list li[data-id$="app-10"] .rdel').click();
  await p.waitForFunction(() => !document.querySelector('#r-list li[data-id$="app-10"]'), null, T);
});
await check("R22", "an earlier date shows its own routes; at 320 px nothing scrolls sideways", async () => {
  await seedRoute(EARLIER, 1, { grade: "5b", result: "onsight", name: "Earlier" });
  await open(p, EARLIER);
  eq(await p.locator("#r-list .rtitle").allInnerTexts(), ["5b top-rope"], "the routes of that date only");
  await p.setViewportSize({ width: 320, height: 740 });
  await p.locator('#r-list li[data-id$="app-1"] .rsel').click();
  await chip("Hold colour", "More").click();
  eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "overflow at 320 px");
  await shot("320", ["light"], "#r-form");
  await p.setViewportSize({ width: 375, height: 740 });
});

await context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
