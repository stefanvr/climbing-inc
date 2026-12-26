// Drives G1, G3 to G6, G8, G19, G26, G30 and G31 (scenarios/track/helpers.md) in Chromium against `vite preview` of the production
// build, the Auth emulator and the Firestore emulator (emulators:exec sets the hosts). The import is the first
// client write of the app: the check reads the stored document with the Admin SDK. The view itself is checked on a
// fixture page in gym-routes-view.check.mjs. The fixture list is made up; a real list holds the names of setters.
import { spawn } from "node:child_process";
import { previewPort } from "../scripts/ports.mjs";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { signIn } from "./lib/signin.mjs";

const PORT = previewPort(4175);
const URL_ = `http://127.0.0.1:${PORT}/`;
// The app bundles the real gym list of the Catalog, so the list is imported under the first real gym that has a slug8a. The check names no gym:
// slug, name and slug8a come from the data (limit, architecture P1).
const REAL_GYM = JSON.parse(readFileSync(new URL("../../data/catalog/gyms.json", import.meta.url), "utf8")).find((g) => g.slug8a);
const fixture = { ...JSON.parse(readFileSync(new URL("./fixtures/gym-routes-fixture.json", import.meta.url), "utf8")), gym: REAL_GYM.slug8a };
const fixtureText = JSON.stringify(fixture);
const TODAY = "2026-12-20"; // the test hook of B2: ?today=YYYY-MM-DD
const GYM = REAL_GYM.slug;
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("gym routes check refused: run it through npm test (it needs both emulators).");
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
  const uid = (await adminAuth.getUserByEmail(email)).uid;
  return { context, page, uid };
};
let loads = 0;
const show = async (page, hash) => {
  await page.goto(`${URL_}?today=${TODAY}&load=${++loads}${hash}`); // a new query makes a full load, so the page reads the lists again
  await page.getByRole("heading", { level: 1 }).first().waitFor(T);
};
// Available routes is a dialog of the dock of Session and Training (helpers.md): open it from the dock, on Training.
const routesDialog = (page) => page.locator("dialog#helper-routes");
// The dialog starts with "Not sent only" pressed (H6); the older scenarios of this file need all gym routes, so the helper releases the chip once
// the content shows. The dialog shows "Loading…" until the lists and the logs have loaded.
const openRoutes = async (page) => {
  await page.locator(".dock").getByRole("button", { name: "Available routes", exact: true }).click();
  await routesDialog(page).waitFor(T);
  await routesDialog(page).locator(".gr-info, .gr-empty:not([hidden]), .alert").first().waitFor({ timeout: 20000 });
  const chip = routesDialog(page).getByRole("button", { name: "Not sent only", exact: true });
  if ((await chip.count()) && (await chip.getAttribute("aria-pressed")) === "true") await chip.click();
};
const showRoutes = async (page, hash = "#training-log") => { await show(page, hash); await openRoutes(page); };
const listDoc = (uid, gym = GYM) => adminDb.doc(`climbers/${uid}/gymRouteLists/${gym}`);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const paste = async (p, t) => {
  if (!(await p.locator("#gr-text").isVisible())) await p.locator("details.gr-import > summary").click();
  await p.locator("#gr-text").fill(t);
  await p.getByRole("button", { name: "Import", exact: true }).click();
};

const me = await session("Menu Climber", "gym-menu@example.com", { viewport: { width: 375, height: 740 } });
const p = me.page;

await check("G1", "Track shows Measure, Today, Session, Training in this order; #menu shows no Track view; the group opens on Today; no label is cut off at 375 and 320 px", async () => {
  await show(p, "#today");
  const nav = p.getByRole("navigation");
  eq(await nav.locator(".row.sub a").allInnerTexts(), ["Measure", "Today", "Session", "Training"], "second row");
  eq(await nav.locator(".row.sub a").evaluateAll((as) => as.map((a) => a.getAttribute("href"))), ["#measure", "#today", "#session", "#training-log"], "hrefs");
  // location.hash changes before the hashchange event renders the bar: wait for the marked link, not for the hash.
  const marked = (name) => nav.locator('.row.sub a[aria-current="page"]', { hasText: name });
  await nav.getByRole("link", { name: "Basecamp" }).click();
  await marked("Profile").waitFor(T);
  await nav.getByRole("link", { name: "Track" }).click();
  await marked("Today").waitFor(T);
  await p.evaluate(() => { location.hash = "#menu"; });
  await p.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  eq(await nav.getByRole("link", { name: "Menu", exact: true }).count(), 0, "no link Menu");
  eq(await nav.locator('.row.sub a[aria-current="page"]').innerText(), "Today", "the hash #menu opens the default view");
  await nav.getByRole("link", { name: "Track" }).click();
  await marked("Today").waitFor(T);
  for (const width of [375, 320]) {
    await p.setViewportSize({ width, height: 740 });
    const cut = await nav.locator(".row a").evaluateAll((as) => as.filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent));
    if (cut.length) throw new Error(`cut off at ${width}: ${cut}`);
    const row = await nav.locator(".row.sub").evaluate((r) => r.scrollWidth - r.clientWidth);
    if (row > 0 || (await overflow(p)) > 0) throw new Error(`overflow at ${width}`);
  }
  await p.setViewportSize({ width: 375, height: 740 });
});

await check("G3", "without a stored list Available routes shows one section with \"No gym route list yet.\" and the import control, and no other section", async () => {
  await showRoutes(p);
  await p.getByText("No gym route list yet.", { exact: true }).waitFor(T);
  eq(await routesDialog(p).locator("h2").allTextContents(), ["Available routes"], "the heading of the dialog is the only heading");
  await p.getByLabel("Pasted gym route list").waitFor(T);
  await p.getByRole("button", { name: "Import", exact: true }).waitFor(T);
  const t = await routesDialog(p).innerText();
  for (const w of ["Skills and drills", "later version"]) if (t.includes(w)) throw new Error(`shows "${w}"`);
});

await check("G4", "an import stores the list under the Catalog gym, shows the counts and the list, and the list is there after a reload", async () => {
  await showRoutes(p);
  await p.getByText("No gym route list yet.", { exact: true }).waitFor(T);
  await paste(p, fixtureText);
  await p.locator(".gr-status", { hasText: `Imported ${REAL_GYM.name}: 6 ropes and 4 boulders (2 hidden after their end date).` }).waitFor(T);
  eq(await p.locator(".gr-sum").textContent(), `${REAL_GYM.name} · list of 19 Dec 2026 · 6 ropes · 4 boulders`, "list shows");
  const snap = await listDoc(me.uid).get();
  if (!snap.exists) throw new Error("no document under the Catalog gym");
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  eq(await p.locator(".gr-sum").textContent(), `${REAL_GYM.name} · list of 19 Dec 2026 · 6 ropes · 4 boulders`, "after reload");
  eq(await p.locator(".gr-rows > details .gr-name").allTextContents(), ["Test Alpha", "Test Bravo", "Test Charlie", "Test Delta", "Test Foxtrot", "Test Golf"], "rows");
});

await check("G26", "the stored document has the fields of the list and of each gym route, and no setter", async () => {
  const d = (await listDoc(me.uid).get()).data();
  eq(Object.keys(d).sort(), ["extracted_at", "gym", "gym_routes", "source"], "list keys");
  eq([d.source, d.gym, d.extracted_at, d.gym_routes.length], ["8a.nu", GYM, "2026-12-19T17:50:11Z", 12], "list");
  for (const g of d.gym_routes) eq(Object.keys(g).sort(), ["card_label", "colour", "colour2", "expires_at", "grade", "height", "id", "kind", "name", "sector", "set_at", "wall"], `keys of ${g.id}`);
  if (JSON.stringify(d).includes("Test Setter") || JSON.stringify(d).includes("setter")) throw new Error("a setter is stored");
});

await check("G31", "Available routes reads the logs of all dates each time the dialog opens, matches them by the 8a.nu id, and writes nothing to the routes", async () => {
  const col = adminDb.collection(`climbers/${me.uid}/routes`);
  const log = (date, n, id, result, rope = "top_rope") => col.doc(`${date}-app-${n}`).set({ id: `${date}-app-${n}`, date, kind: "route", rope, result, extra: { project: false, zlaggable_id: id } });
  await log("2026-12-01", 1, 900001, "flash");
  await log("2026-12-10", 1, 900001, "go", "lead");
  await log("2026-12-11", 1, 900002, "go");
  await log("2026-12-12", 1, null, "onsight"); // no id: belongs to no gym route
  const snapshot = async () => JSON.stringify((await col.get()).docs.map((d) => [d.id, d.updateTime.toMillis()]).sort());
  const before = await snapshot();
  const cols = async (name) => p.locator(".gr-rows > details", { hasText: name }).first().evaluate((d) => [d.querySelector(".gr-logs").textContent, [...d.querySelectorAll(".gr-best .res")].map((x) => x.textContent)]);
  await showRoutes(p);
  await p.locator(".gr-rows > details").first().waitFor(T);
  eq(await cols("Test Alpha"), ["2", ["FL", "Go"]], "logs of two dates");
  eq(await cols("Test Bravo"), ["1", ["Go"]], "second gym route");
  eq((await cols("Test Charlie"))[0], "0", "no log");
  await log("2026-12-13", 1, 900003, "onsight"); // a log that is added while the dialog is closed
  await routesDialog(p).getByRole("button", { name: "Close", exact: true }).click();
  await routesDialog(p).waitFor({ state: "hidden", ...T });
  await openRoutes(p); // no full load: the same page opens the dialog again
  await p.locator(".gr-rows > details", { hasText: "Test Charlie" }).first().locator(".gr-logs", { hasText: /^1$/ }).waitFor(T);
  eq(await cols("Test Charlie"), ["1", ["OS"]], "the log that came in while the dialog was closed shows");
  const after = await snapshot();
  const added = JSON.parse(after).length - JSON.parse(before).length;
  eq(added, 1, "only the added log is new");
  eq(JSON.parse(after).filter(([id, t]) => JSON.parse(before).some(([i, u]) => i === id && u !== t)).length, 0, "Available routes changed no stored route");
});

await check("G30", "when the read of the logs fails the list shows without Logs and Best, without the chip, with the message", async () => {
  await showRoutes(p);
  await p.locator(".gr-rows > details").first().waitFor(T);
  await routesDialog(p).getByRole("button", { name: "Close", exact: true }).click();
  await routesDialog(p).waitFor({ state: "hidden", ...T });
  await me.context.setOffline(true); // the lists are in the page; only the read of the logs on the next opening fails
  try {
    await openRoutes(p);
    await p.getByText("The logs did not load. Try again later.").waitFor({ timeout: 20000 });
    eq(await p.locator(".gr-head, .gr-logs, .gr-best").count(), 0, "no columns");
    eq(await p.getByRole("button", { name: "Not sent only", exact: true }).count(), 0, "no chip");
    eq((await p.locator(".gr-rows > details").count()) > 0, true, "the list shows");
  } finally { await me.context.setOffline(false); }
});

await check("G4", "a render that comes from another read keeps the pasted text and the open import card", async () => {
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  await p.locator("details.gr-import > summary").click();
  await p.locator("#gr-text").fill("half pasted text");
  await p.evaluate(() => window.dispatchEvent(new Event("hashchange"))); // main.ts renders again, as when the read of the plan or of the record ends
  await sleep(300);
  eq(await p.locator("#gr-text").inputValue(), "half pasted text", "pasted text");
  eq(await p.locator("details.gr-import").evaluate((d) => d.open), true, "card open");
  await p.locator("#gr-text").fill("");
});

await check("G5", "an import replaces the whole list of the gym", async () => {
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  const d = structuredClone(fixture);
  d.extracted_at = "2026-12-19T18:00:00Z"; // a fixed date in the past: after the fixture (19 Dec 17:50:11), never later than the real clock
  d.routes = d.routes.slice(0, 3);
  await paste(p, JSON.stringify(d));
  await p.locator(".gr-status", { hasText: `Imported ${REAL_GYM.name}: 3 ropes and 0 boulders.` }).waitFor(T);
  eq((await listDoc(me.uid).get()).data().gym_routes.length, 3, "stored rows");
  eq(await p.locator(".gr-rows > details .gr-name").allTextContents(), ["Test Alpha", "Test Bravo", "Test Charlie"], "rows");
});

await check("G6", "a refused import shows its reason and leaves the stored list", async () => {
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  const before = (await listDoc(me.uid).get()).data();
  await paste(p, "not json");
  await p.locator(".gr-alert", { hasText: "The text is not JSON." }).waitFor(T);
  eq((await listDoc(me.uid).get()).data(), before, "stored list");
});

await check("G8", "a newer stored list shows \"The list was not saved. A newer list of this gym is stored.\" and the stored list stays", async () => {
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  // A newer list arrives from elsewhere after the page has read the lists: the page does not know it, the rules do.
  const elsewhere = { ...(await listDoc(me.uid).get()).data(), extracted_at: "2027-01-01T00:00:00Z" };
  await listDoc(me.uid).set(elsewhere);
  const d = structuredClone(fixture);
  d.extracted_at = "2026-12-19T19:00:00Z";
  await paste(p, JSON.stringify(d));
  await p.locator(".gr-alert", { hasText: "The list was not saved. A newer list of this gym is stored." }).waitFor(T);
  eq((await listDoc(me.uid).get()).data().extracted_at, "2027-01-01T00:00:00Z", "stored list");
  if (!(await p.getByRole("button", { name: "Import", exact: true }).isEnabled())) throw new Error("Import stays disabled");
});

// No network: the page cannot reach the Firestore emulator (its host is blocked), as with a browser that is offline.
const FIRESTORE = new RegExp(`^http://${process.env.FIRESTORE_EMULATOR_HOST.replace(/\./g, "\\.")}/`); // VITE_FIRESTORE_EMULATOR_HOST of the test build (scripts/demo-env.mjs)
await check("G8", "without a network a write shows the message within 15 seconds, the button works again, and nothing is written later", async () => {
  await listDoc(me.uid).set({ ...(await listDoc(me.uid).get()).data(), extracted_at: "2026-12-19T17:50:11Z" });
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  const before = (await listDoc(me.uid).get()).data();
  await p.context().route(FIRESTORE, (r) => r.abort());
  const d = structuredClone(fixture);
  d.extracted_at = "2026-12-19T20:00:00Z";
  d.routes = d.routes.slice(0, 2);
  const t0 = Date.now();
  await paste(p, JSON.stringify(d));
  await p.locator(".gr-alert", { hasText: "The list was not saved. Check the connection and try again." }).waitFor({ timeout: 15000 });
  if (Date.now() - t0 > 15000) throw new Error("the message came too late");
  if (!(await p.getByRole("button", { name: "Import", exact: true }).isEnabled())) throw new Error("Import stays disabled");
  await p.context().unroute(FIRESTORE);
  await sleep(4000); // a queued write would land now
  eq((await listDoc(me.uid).get()).data(), before, "stored list after the network is back");
});

await check("G8", "without a network the read shows \"The gym route lists did not load. Try again later.\" and not the empty state", async () => {
  await p.context().route(FIRESTORE, (r) => r.abort());
  await showRoutes(p);
  await p.locator(".alert", { hasText: "The gym route lists did not load. Try again later." }).waitFor({ timeout: 15000 });
  const t = await p.locator("#app").innerText();
  if (t.includes("No gym route list yet.")) throw new Error("the empty state shows");
  if (await p.locator("textarea").count()) throw new Error("an import control after a failed read");
  await p.context().unroute(FIRESTORE);
});

await check("G19", "Available routes has no horizontal scroll at 375 px and shows the dark tokens with a dark system", async () => {
  await showRoutes(p);
  await p.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  await p.locator(".gr-rows > details").first().locator("summary").click();
  const o = await overflow(p);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  const c = await browser.newContext({ colorScheme: "dark", viewport: { width: 375, height: 740 } });
  const q = await c.newPage();
  c.setDefaultTimeout(8000);
  await q.goto(URL_);
  await signIn(q, "Dark Menu", "gym-dark@example.com");
  await q.getByRole("heading", { name: "Today", level: 1 }).waitFor(T);
  const uid = (await adminAuth.getUserByEmail("gym-dark@example.com")).uid;
  await listDoc(uid).set((await listDoc(me.uid).get()).data());
  await showRoutes(q);
  await q.locator(".gr-sum").waitFor({ ...T, state: "attached" });
  const r = await q.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, row: getComputedStyle(document.querySelector(".gr-rows > details")).backgroundColor }));
  if (r.bg !== "rgb(26, 26, 26)" || r.row === "rgb(255, 255, 255)") throw new Error(JSON.stringify(r));
  eq(await overflow(q), 0, "dark overflow");
  await c.close();
});

await me.context.close();
await browser.close();
stop();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
