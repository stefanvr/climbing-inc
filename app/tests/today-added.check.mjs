// Drives T37, T42 and T43 (scenarios/track/today.md, Added items) in Chromium against `vite preview` of the production
// build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts). The real store writes the add (a
// transaction) and the remove (deleteField). The ?today= hook fixes the current date of the page. The view itself is
// checked in today-added-view.check.mjs.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const URL_ = "http://127.0.0.1:4178/";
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

const preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", "4178", "--strictPort"], { stdio: "ignore" });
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
await signIn(p, "Added Climber", "today-added@example.com");
await p.getByRole("heading", { name: "Profile", level: 1 }).waitFor(T);
const seeded = spawnSync("node", ["scripts/seed-plan.mjs", "today-added@example.com"], { cwd: ROOT, encoding: "utf8" });
if (seeded.status !== 0) { console.log(`seed failed: ${seeded.stderr}`); process.exit(1); }
const uid = (await adminAuth.getUserByEmail("today-added@example.com")).uid;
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

const FIT = "added:activity:fitness", PLANK_A = "added:habit:core-plank", SQ = "added:exercise:balance:balance-board-squat";
const addBtn = (name) => p.getByRole("button", { name, exact: true });
const option = (key) => p.locator(`#app .add-panel:not([hidden]) button.choice[data-key="${key}"]`);

await check("T37", "an add through the real store writes the item with the key added:, its tick and the time; a reload shows it (T43)", async () => {
  await show(p, DAY);
  await addBtn("Add activity").click();
  await option("added:activity:climbing").click();
  await row(p, "added:activity:climbing").waitFor(T);
  await until(async () => (await stored(DAY))?.items?.["added:activity:climbing"], "stored");
  const it = (await stored(DAY)).items["added:activity:climbing"];
  eq([it.done, it.exercise, it.values, typeof it.added], [true, null, [], "number"], "item");
  await addBtn("Add habit").click();
  await option(PLANK_A).click();
  await row(p, PLANK_A).waitFor(T);
  await show(p, DAY);
  eq((await p.locator("#app li[data-key]").evaluateAll((ls) => ls.map((l) => l.dataset.key))).filter((k) => k.startsWith("added:")), ["added:activity:climbing", PLANK_A], "the reload shows both, in the order of adding");
  eq(await row(p, PLANK_A).getByRole("checkbox").isChecked(), false, "unticked");
  await show(p, PREV);
  eq(await p.locator("#app li[data-key^='added:']").count(), 0, "another date shows none");
});
await check("T42", "a remove through the real store deletes the key from the record and leaves the other items; a reload does not show it", async () => {
  await show(p, DAY);
  await field(p, PLANK_A, "seconds:1:-").fill("40");
  await field(p, PLANK_A, "seconds:1:-").press("Enter");
  await until(async () => (await stored(DAY)).items[PLANK_A].values.length === 1, "value");
  await row(p, PLANK_A).getByRole("button", { name: "Remove Plank" }).click();
  await until(async () => !(PLANK_A in (await stored(DAY)).items), "removed");
  eq(Object.keys((await stored(DAY)).items), ["added:activity:climbing"], "the other item stays");
  await show(p, DAY);
  eq(await row(p, PLANK_A).count(), 0, "gone after a reload");
  await row(p, "added:activity:climbing").getByRole("button", { name: "Remove Climbing" }).click();
  await until(async () => Object.keys((await stored(DAY)).items).length === 0, "empty map");
});

await context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
