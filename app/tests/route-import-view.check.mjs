// I64 to I66, I69 and I71 (scenarios/import.md, Day import) on a fixture page, built like the page of route-log-view.check.mjs: the Session view function of
// src/session-view.ts with its routes, a fake session store and a fake route store that the check controls, rendered with the
// stylesheet of the app, without sign-in and without the emulators. Every date is fixed: NOW is the current date of the page,
// and no check reads the real clock. Set IMPORT_VIEW_SHOTS to a folder to write screenshots (375 px).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { fixtureBasecamp, fixturePlan, trackGyms } from "./lib/track-fixture.mjs";
const dayFile = (n) => readFileSync(new URL(`./fixtures/route-import/${n}`, import.meta.url), "utf8");

const SRC = new URL("../src/", import.meta.url).pathname;
const real = fixturePlan();
const basecamp = fixtureBasecamp();
const gyms = trackGyms();
const SHOTS = process.env.IMPORT_VIEW_SHOTS;
const NOW = "2026-12-22";
const T = { timeout: 5000 };
const GYM_A = "nl-gym-a-city-a";

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); if (process.env.DBG) console.log(e?.stack); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "route-log-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("session-view.ts", "SessionView", "sv");
const keepJs = await bundle("keep-focus.ts", "KeepFocus", "kf");
const routesJs = await bundle("routes.ts", "Routes", "rt");
const maps = JSON.parse(dayFile("maps.json"));
const sessionJs = await bundle("session.ts", "Session", "se");
const routeJs = await bundle("route-log.ts", "RouteLog", "rl");
const notesJs = await bundle("training-notes.ts", "Notes", "nm");

const browser = await launchOffline(chromium);
const SYM = { fingers: "none", ankle: "none", knee: "none", fatigue: "none" };
const rec = (date, over = {}) => ({ date, location: "location-a", gym_slug: GYM_A, focus: "projecting", intensity: "hard", additions: ["bouldering"], feel: 3, lead_confidence: null, symptoms: { ...SYM }, note: "Stored note.", ...over });
const route = (date, n, over = {}) => ({
  id: `${date}-app-${n}`, date, source: "app", source_id: null, kind: "route", grade: "6a+", rope: "top_rope", result: "flash", repeat: false, tries: 1, name: null, wall: null,
  colour: null, colour2: null, comment: null, gym: "Gym A", gym_slug: GYM_A, extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: null, colour2_chip: null,
  drills: [], tags: {}, ...over,
});
const withHome = () => { const b = structuredClone(basecamp); b.setup.locations.push({ id: "location-c", name: "Location C", activities: ["climbing"] }); return b; }; // a climbing location without a gym

// A page as the app has it. The fake stores keep the sessions in `__db` and the routes in `__rdb` (by id), record every call in
// `__calls` and `__rcalls`, and settle a call at once unless the check holds it (`__hold`, `__rhold`) or makes it fail (`__fail`,
// `__rfail`, an error code). `__walls` gives the walls of a gym.
const view = async ({ bc = basecamp, db = {}, routes = [], walls = {}, now = NOW, date = null, visited = [], routeGyms = [], opts = {}, width = Number(process.env.SHOT_WIDTH) || 375, auto = true, noMaps = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 740 }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="bar"></div><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, routesJs, sessionJs, routeJs, notesJs]) await p.addScriptTag({ path: f });
  // Sections start closed on an earlier date and the Add route form always (S22, R24); the checks of the fields open them as they appear.
  if (auto) await p.evaluate(() => { const open = () => document.querySelectorAll("details.fold-card:not([open])").forEach((d) => { d.open = true; }); const t = document.getElementById("r-tab-add"); if (t && t.getAttribute("aria-pressed") !== "true") t.click(); new MutationObserver(open).observe(document, { childList: true, subtree: true }); });
  await p.evaluate(([b, g, n, d, v, dt, rs, ws, rg, maps, nm]) => {
    const mk = (t, a) => Object.assign(document.createElement(t), a);
    window.__db = structuredClone(d);
    window.__rdb = Object.fromEntries(rs.map((r) => [r.id, structuredClone(r)]));
    window.__visited = v; window.__routeGyms = rg; window.__walls = ws;
    window.__calls = []; window.__rcalls = [];
    window.__hold = { read: false, save: false }; window.__fail = { read: null, save: null };
    window.__rhold = { read: false, add: false, change: false, remove: false, walls: false, put: false }; window.__rfail = { read: null, add: null, change: null, remove: null, walls: null, put: null };
    const settle = (c) => {
      const code = window.__fail[c.type];
      if (code) { c.rej(Object.assign(new Error(c.type + " failed"), { code })); return; }
      if (c.type === "read") c.res(structuredClone(window.__db[c.date] ?? null));
      else { window.__db[c.date] = structuredClone(c.session); c.res(undefined); }
    };
    window.__settle = (type) => { for (const c of window.__calls.filter((x) => x.type === type && !x.done)) { c.done = true; settle(c); } };
    const call = (type, date, session) => new Promise((res, rej) => {
      const c = { type, date, session, res, rej, done: false };
      window.__calls.push(c);
      if (!window.__hold[type]) { c.done = true; settle(c); }
    });
    let release = null;
    window.__visitedHold = false;
    window.__visitedRelease = () => release?.();
    window.__store = window.Session.orderedSessionStore({
      read: (date) => call("read", date), save: (date, s) => call("save", date, s),
      visited: () => (window.__visitedHold ? new Promise((r) => { release = () => r(window.__visited); }) : Promise.resolve(window.__visited)),
    });
    const rsettle = (c) => {
      const code = window.__rfail[c.type];
      if (code) { c.rej(Object.assign(new Error(c.type + " failed"), { code })); return; }
      const db = window.__rdb;
      if (c.type === "read") c.res(Object.entries(db).filter(([, x]) => x.date === c.date).map(([id, x]) => ({ id, data: structuredClone(x) })));
      else if (c.type === "add") { let k = c.hint; while (db[`${c.date}-app-${k}`]) k++; const r = c.build(`${c.date}-app-${k}`); db[r.id] = structuredClone(r); c.res(r); }
      else if (c.type === "change") { if (!db[c.id]) { c.rej(Object.assign(new Error("gone"), { code: "route-gone" })); return; } const r = c.apply(structuredClone(db[c.id])); db[c.id] = structuredClone(r); c.res(r); }
      else if (c.type === "remove") { delete db[c.id]; c.res(undefined); }
      else if (c.type === "put") { db[c.rec.id] = structuredClone(c.rec); c.res(undefined); }
      else if (c.type === "walls") c.res(window.__walls[c.slug] ?? []);
    };
    window.__rsettleDate = (type, date) => { for (const c of window.__rcalls.filter((x) => x.type === type && !x.done && x.date === date)) { c.done = true; rsettle(c); } };
    window.__rsettle = (type) => { for (const c of window.__rcalls.filter((x) => x.type === type && !x.done)) { c.done = true; rsettle(c); } };
    const rcall = (type, extra) => new Promise((res, rej) => {
      const c = { type, res, rej, done: false, ...extra };
      window.__rcalls.push(c);
      if (!window.__rhold[type]) { c.done = true; rsettle(c); }
    });
    window.__routes = window.RouteLog.orderedRouteStore({
      read: (date) => rcall("read", { date }), add: (date, hint, build) => rcall("add", { date, hint, build }),
      change: (date, id, apply) => rcall("change", { date, id, apply }), remove: (date, id) => rcall("remove", { date, id }), put: (date, rec) => rcall("put", { date, rec }),
      walls: (slug) => rcall("walls", { slug }), gyms: () => Promise.resolve(window.__routeGyms),
    });
    // The fake note store of the automatic notes (N20, I69): `__ndb` by id, `__ncalls` by id, and `__nfail` makes the merge fail.
    window.__ndb = {}; window.__ncalls = []; window.__nfail = null;
    window.__notes = window.Notes.orderedNoteStore({
      read: async () => [], add: async () => ({}), change: async () => ({}), remove: async () => {},
      merge: async (date, id, apply) => {
        window.__ncalls.push(id);
        if (window.__nfail) throw Object.assign(new Error("merge failed"), { code: window.__nfail });
        const r = apply(window.__ndb[id] ? structuredClone(window.__ndb[id]) : null);
        window.__ndb[id] = structuredClone(r);
        return r;
      },
    });
    window.__auto = { notes: window.__notes, skills: [{ id: "SKILL-X", drills: ["DRILL-001"] }, { id: "SKILL-Y", drills: ["DRILL-002"] }], order: ["SKILL-X", "SKILL-Y", "DRILL-001", "DRILL-002"] };
    window.__maps = maps; window.__noMaps = nm; window.__now = n; window.__state = { date: dt }; window.__drafts = new Map(); window.__routeDrafts = new Map(); window.__inst = null; window.__bc = b; window.__gyms = g;
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Session" });
      window.__inst = window.SessionView.showSession(window.__inst, {
        plan: null, basecamp: window.__bc, gyms: window.__gyms, date: window.__state.date ?? window.__now, now: window.__now, store: window.__store, drafts: window.__drafts,
        routes: window.__routes, routeDrafts: window.__routeDrafts, importMaps: window.__noMaps ? undefined : window.__maps, autoNotes: window.__auto, onDate: (x) => { window.__state.date = x; },
      });
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...window.__inst.kids]);
    };
    window.__leave = () => { window.__inst = null; document.getElementById("app").replaceChildren(); };
    window.__show();
  }, [bc, gyms, now, db, visited, date, routes, walls, routeGyms, maps, noMaps]);
  return { p, context };
};
const ready = async (p) => { await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready", null, T); await p.waitForFunction(() => document.querySelector("#app .routes")?.dataset.state === "ready", null, T); };
const rdb = (p) => p.evaluate(() => structuredClone(window.__rdb));
const ndb = (p) => p.evaluate(() => structuredClone(window.__ndb));
const rcalls = (p, type) => p.evaluate((t) => window.__rcalls.filter((c) => c.type === t).length, type);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.locator("#app .routes").screenshot({ path: join(SHOTS, `b7-route-import-${name}.png`) }); } };
const paste = async (p, text) => { await p.locator("#ri-text").fill(text); await p.locator("#ri-read").click(); };
const openImport = async (p) => { await p.getByRole("button", { name: "Import", exact: true }).click(); };
const rows = (p) => p.locator("#ri-list li.routeli");
const titles = (p) => p.locator("#ri-list .rtitle").allInnerTexts();
const D8 = dayFile("8a-day.json");
const DTL = dayFile("toplogger-day.json");
const withDate = (text, date) => JSON.stringify({ ...JSON.parse(text), date });
const stored = (id, over = {}) => ({
  id, date: "2026-12-22", source: "8a.nu", source_id: id.replace(/^.*-8a/, ""), kind: "route", grade: "6a", rope: "top_rope", result: "flash", repeat: false, tries: 1, name: null, wall: null,
  colour: null, colour2: null, comment: null, gym: "Gym A", gym_slug: GYM_A, extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: null, colour2_chip: null, drills: [], tags: {}, ...over,
});

await check("I64", "Session > Routes has the tabs Add and Import above the form; the tab Import shows one paste box with Read; a paste alone saves nothing; Read shows one row per route, oldest first, and a bad text gives one line", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  const order = await p.evaluate(() => { const a = document.getElementById("r-tabs"), b = document.querySelector("#r-form"); return !!(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); });
  eq(order, true, "the tabs are above the form");
  eq(await p.locator("#ri-panel").count(), 0, "closed at the start");
  await openImport(p);
  eq([await p.locator("#ri-text").isVisible(), await p.locator("#ri-read").innerText()], [true, "Read"], "the paste box");
  await shot(p, "paste-box-375");
  await p.locator("#ri-text").fill(D8);
  eq(await rcalls(p, "put"), 0, "a paste alone saves nothing");
  await p.locator("#ri-read").click();
  eq(await p.locator("#ri-text").count(), 0, "the preview replaces the text area");
  eq(await rows(p).count(), 7, "one row per route");
  eq((await titles(p)).slice(0, 3), ["6a+ top-rope", "6b top-rope", "5c lead"], "the oldest ascent id first");
  eq(await rcalls(p, "put"), 0, "Read saves nothing");
  eq(await overflow(p), 0, "no horizontal scroll");
  await shot(p, "preview-375");
  await p.locator("#ri-clear").click();
  await p.locator("#ri-text").fill("not json");
  await p.locator("#ri-read").click();
  eq(await p.locator("#ri-msg").innerText(), "This is not day data of 8a.nu or TopLogger. Copy it again with the bookmarklet.", "error line");
  await p.locator("#ri-text").fill(JSON.stringify({ ...JSON.parse(D8), rows: [] }));
  await p.locator("#ri-read").click();
  eq(await p.locator("#ri-msg").innerText(), "No routes for 2026-12-22.", "no routes");
  eq(await rcalls(p, "put"), 0, "nothing saved");
  await context.close();
});

await check("I68", "the route logging card has the chips Add and Import: at the start neither is pressed and no form shows; Add shows the form fields at once, a second press hides it; Import shows the paste box and hides the form; Change of a logged route presses Add; a saved import leaves no chip pressed", async () => {
  const { p, context } = await view({ auto: false, routes: [route(NOW, 1)] });
  await ready(p);
  const tabs = p.locator("#r-tabs button.chip");
  const pressedNow = () => tabs.evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-pressed")));
  eq(await tabs.allInnerTexts(), ["Add", "Import"], "two chips");
  eq(await pressedNow(), ["false", "false"], "no chip is pressed at the start");
  eq(await p.locator("#ri-panel").count(), 0, "no paste box at the start");
  eq(await p.locator("#r-form").isVisible(), false, "no form at the start");
  await shot(p, "tab-start-375");
  await p.locator("#r-tab-add").click();
  eq(await pressedNow(), ["true", "false"], "Add is pressed");
  eq(await p.locator("#app .routes details").count(), 0, "no fold in the tab");
  eq(await p.getByRole("button", { name: "Add route" }).count(), 0, "no button Add route");
  eq(await p.locator("#r-name").isVisible(), true, "the form fields show at once");
  await shot(p, "tab-add-375");
  await p.locator("#r-tab-add").click();
  eq(await pressedNow(), ["false", "false"], "a second press unpresses Add");
  eq(await p.locator("#r-form").isVisible(), false, "the form is hidden");
  await p.locator("#r-tab-import").click();
  eq(await pressedNow(), ["false", "true"], "Import is the only pressed chip");
  eq(await p.locator("#ri-text").isVisible(), true, "the paste box shows");
  eq(await p.locator("#r-form").isVisible(), false, "the form is hidden");
  await shot(p, "tab-import-375");
  eq(await overflow(p), 0, "no horizontal scroll at 375 px");
  const h = await tabs.evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
  eq(h.every((x) => x >= 44), true, "44 px touch targets");
  await p.locator("#r-tab-add").click();
  eq(await p.locator("#ri-panel").count(), 0, "the paste box is gone");
  eq(await p.locator("#r-form").isVisible(), true, "the form shows again");
  await p.locator("#r-tab-import").click();
  await p.locator("#app li.routeli button.rsel").click();
  eq(await pressedNow(), ["true", "false"], "Change presses Add");
  eq(await p.locator("#r-form").isVisible(), true, "the form shows the route");
  eq(await p.locator("#r-add").innerText(), "Save", "the form holds the change");
  await context.close();
});

await check("I65", "data of another date says 'This data is of <date>.' with Go to and Cancel; Cancel clears; Go shows that date and the preview", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  await openImport(p);
  await paste(p, withDate(D8, "2026-12-21"));
  eq(await p.locator("#ri-otherline").innerText(), "This data is of Mon 21 Dec 2026.", "the line");
  eq([await p.locator("#ri-go").innerText(), await p.locator("#ri-cancel").innerText()], ["Go to Mon 21 Dec", "Cancel"], "the buttons");
  eq(await rows(p).count(), 0, "no rows yet");
  await shot(p, "other-date-375");
  await p.locator("#ri-cancel").click();
  eq(await p.locator("#ri-text").isVisible(), true, "Cancel clears the preview");
  await paste(p, withDate(D8, "2026-12-21"));
  await p.locator("#ri-go").click();
  await p.waitForFunction(() => document.querySelector(".datetext")?.textContent === "Mon 21 Dec 2026", null, T);
  await p.waitForFunction(() => document.querySelectorAll("#ri-list li.routeli").length === 7, null, T);
  eq(await p.evaluate(() => window.__state.date), "2026-12-21", "the Track date follows");
  eq(await p.locator("#ri-otherline").count(), 0, "no other-date line");
  await context.close();
});

await check("I66", "a row has a tick Import (on), a row without result has four result buttons and holds the save; Save writes the ticked routes with their picks and closes; a re-import writes the same docs; a TopLogger day replaces the 8a.nu routes and stores a boulder as a route", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  await openImport(p);
  await paste(p, D8);
  const ticks = p.locator('#ri-list input[type="checkbox"]');
  eq(await ticks.count(), 7, "a tick for each row");
  eq(await ticks.evaluateAll((l) => l.map((x) => [x.checked, x.disabled])), [[true, false], [true, false], [true, false], [true, false], [false, true], [false, true], [true, false]], "on, off and disabled for a row that cannot import");
  eq(await p.locator("#ri-list .rimsg.err").allInnerTexts(), ["8c is not a grade of the app. Not imported.", "Gym Gym Z is not known."], "the problem lines");
  eq(await rows(p).nth(0).locator(".rimsg.hint").innerText(), "warm-up: silent feet", "the tag on the row");
  eq(await rows(p).nth(0).getByRole("group", { name: "Result" }).getByRole("button").allInnerTexts(), ["Onsight", "Flash", "Redpoint", "Attempt"], "result buttons");
  eq(await rows(p).nth(1).getByRole("group", { name: "Result" }).count(), 0, "a route with a result has no buttons");
  eq([await p.locator("#ri-save").innerText(), await p.locator("#ri-save").getAttribute("aria-disabled"), await p.locator("#ri-pick").innerText()], ["Save 5 routes", "true", "Pick a result for each route (2 left)."], "the save waits");
  await p.locator("#ri-save").click({ force: true });
  eq(await rcalls(p, "put"), 0, "a disabled save writes nothing");
  await rows(p).nth(0).getByRole("button", { name: "Flash", exact: true }).click();
  await ticks.nth(6).uncheck();
  eq([await p.locator("#ri-save").innerText(), await p.locator("#ri-save").getAttribute("aria-disabled")], ["Save 4 routes", null], "the save is ready, without the unticked row");
  await shot(p, "ready-375");
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 4 routes.", null, T);
  eq(await p.locator("#ri-panel").count(), 0, "the box closes");
  eq(await p.locator("#r-tabs button.chip").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-pressed"))), ["false", "false"], "I68: a saved import leaves no chip pressed");
  const db = await rdb(p);
  eq(Object.keys(db).sort(), ["2026-12-22-8a2001", "2026-12-22-8a2002", "2026-12-22-8a2003", "2026-12-22-8a2004"], "the docs");
  eq([db["2026-12-22-8a2001"].result, db["2026-12-22-8a2001"].gym_slug, db["2026-12-22-8a2001"].drills, db["2026-12-22-8a2002"].colour_chip], ["flash", GYM_A, ["DRILL-001"], "white/yellow"], "the fields");
  await p.waitForFunction(() => document.querySelectorAll("#r-list li.routeli").length === 4, null, T);
  // a re-import writes the same docs and says "saved"
  await openImport(p);
  await paste(p, D8);
  eq(await p.locator("#ri-list .rimsg.hint").allInnerTexts(), ["warm-up: silent feet · saved", "saved", "saved", "exercise: fast · no drill link · saved"], "saved rows");
  eq(await rows(p).nth(0).getByRole("group", { name: "Result" }).locator('[aria-pressed="true"]').allInnerTexts(), ["Flash"], "the kept result");
  await ticks.nth(6).uncheck(); // the row that has no result
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 4 routes.", null, T);
  eq(Object.keys(await rdb(p)).sort(), Object.keys(db).sort(), "the same docs");
  // a TopLogger day: replaces the 8a.nu routes; a boulder is a route of kind boulder
  await openImport(p);
  await paste(p, DTL);
  eq(await p.locator("#ri-replaces").innerText(), "Replaces 4 8a.nu routes of this date.", "the replace line");
  eq(await rows(p).nth(0).getByRole("group", { name: "Rope" }).locator('[aria-pressed="true"]').allInnerTexts(), ["lead"], "the rope starts at the lead mark");
  eq(await rows(p).nth(0).getByRole("group", { name: "Result" }).count(), 0, "no result buttons");
  await rows(p).nth(0).getByRole("group", { name: "Rope" }).getByRole("button", { name: "top-rope", exact: true }).click();
  eq(await rows(p).nth(3).getByRole("group", { name: "Result" }).getByRole("button").allInnerTexts(), ["Onsight", "Flash", "Redpoint", "Attempt"], "a TopLogger row without result has the four buttons");
  eq([await p.locator("#ri-save").innerText(), await p.locator("#ri-save").getAttribute("aria-disabled")], ["Save 4 routes", "true"], "the save waits for that result");
  await rows(p).nth(3).getByRole("button", { name: "Redpoint", exact: true }).click();
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 4 routes.", null, T);
  const db2 = await rdb(p);
  eq(Object.keys(db2).sort(), ["2026-12-22-tla", "2026-12-22-tlb", "2026-12-22-tld", "2026-12-22-tlz"], "the 8a.nu routes are gone");
  eq([db2["2026-12-22-tla"].rope, db2["2026-12-22-tlz"].kind, db2["2026-12-22-tlz"].rope, db2["2026-12-22-tla"].wall], ["top_rope", "boulder", null, "Wall T"], "rope and boulder");
  // an 8a.nu day on a date that holds TopLogger routes gives no rows
  await openImport(p);
  await paste(p, D8);
  eq([await rows(p).count(), await p.locator("#ri-leftout").innerText()], [0, "4 TopLogger routes of this date. The 8a.nu routes are left out."], "left out");
  eq(await overflow(p), 0, "no horizontal scroll");
  await context.close();
});

await check("I69", "a save writes the routes, then the one automatic note of the date with every saved route; a saved row adds nothing; a later import adds to the same note; a deleted note stays gone; a failed note write is said", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  await openImport(p);
  await paste(p, D8);
  await rows(p).nth(0).getByRole("button", { name: "Flash", exact: true }).click();
  await p.locator('#ri-list input[type="checkbox"]').nth(6).uncheck();
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 4 routes.", null, T);
  const note = "2026-12-22-auto";
  const n1 = (await ndb(p))[note];
  eq(Object.keys(await ndb(p)), [note], "one note");
  eq({ ...n1, created: "x" }, { id: note, date: NOW, text: "", tags: ["SKILL-X", "DRILL-001"], routes: Object.keys(await rdb(p)).sort(), created: "x", skill: null, origin: "auto", chips: ["warmup", "ex"] }, "the note lists every saved route, also one without a drill; the tags come from the drill of 2001, the chips from every comment (Ex: fast too)");
  // a re-import of the same routes adds nothing; a deleted note stays gone
  await p.evaluate((id) => { delete window.__ndb[id]; window.__ncalls = []; }, note);
  await p.waitForFunction(() => document.querySelectorAll("#r-list li.routeli").length === 4, null, T);
  await openImport(p);
  await paste(p, D8);
  await p.locator('#ri-list input[type="checkbox"]').nth(6).uncheck();
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent?.startsWith("Saved"), null, T);
  eq([await p.evaluate(() => window.__ncalls), await ndb(p)], [[], {}], "a saved row adds no note");
  // a new route with a drill extends or creates, also after the delete; a failed note write is said
  const more = JSON.parse(D8); more.rows = more.rows.filter((r) => ["2001", "2003"].includes(r.source_id)).map((r) => ({ ...r, source_id: String(Number(r.source_id) + 100), comment: "Ex: silent feet", result: "flash" }));
  await openImport(p);
  await p.evaluate(() => { window.__nfail = "unavailable"; });
  await paste(p, JSON.stringify(more));
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent?.includes("The training notes are not all written."), null, T);
  eq(await p.locator("#ri-done").getAttribute("class"), "err", "the failure style");
  eq(Object.keys(await rdb(p)).filter((id) => id.endsWith("2101") || id.endsWith("2103")).length, 2, "the routes stay saved");
  await p.evaluate(() => { window.__nfail = null; });
  const again = JSON.parse(D8); again.rows = again.rows.filter((r) => r.source_id === "2003").map((r) => ({ ...r, source_id: "2200", comment: "Ex: silent feet", result: "flash" }));
  await openImport(p);
  await paste(p, JSON.stringify(again));
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 1 route.", null, T);
  eq((await ndb(p))[note].routes, ["2026-12-22-8a2200"], "a new route creates the note again, also after a delete");
  eq((await ndb(p))[note].chips, ["ex"], "its chip");
  const plain = JSON.parse(D8); plain.rows = plain.rows.filter((r) => r.source_id === "2004").map((r) => ({ ...r, source_id: "2300", comment: "slippery", result: "flash" }));
  await openImport(p);
  await paste(p, JSON.stringify(plain));
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 1 route.", null, T);
  eq([(await ndb(p))[note].routes, (await ndb(p))[note].chips], [["2026-12-22-8a2200", "2026-12-22-8a2300"], ["ex"]], "a later import adds its route, also with no drill, to the same note");
  // a saved row before a new route with other drills: the new route keeps its own approach and drills (the saved row's index must not shift them)
  await p.evaluate((id) => { delete window.__ndb[id]; }, note);
  const mixed = JSON.parse(D8); mixed.rows = mixed.rows.filter((r) => r.source_id === "2001").concat(mixed.rows.filter((r) => r.source_id === "2004").map((r) => ({ ...r, source_id: "2400", comment: "Ex: fast", result: "flash" })));
  await openImport(p);
  await paste(p, JSON.stringify(mixed));
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 2 routes.", null, T);
  const n4 = (await ndb(p))[note];
  eq([n4.routes, n4.chips, n4.tags], [["2026-12-22-8a2400"], ["ex"], []], "a saved row (Warmup, DRILL-001) before a new route (Ex, no drill): the note holds the new route with its own approach and drills");
  await context.close();
});

await check("I66", "a failed write says how many routes were saved and keeps the preview; a second save writes the same docs", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  await openImport(p);
  await paste(p, D8);
  await rows(p).nth(0).getByRole("button", { name: "Flash", exact: true }).click();
  await rows(p).nth(6).getByRole("button", { name: "Attempt", exact: true }).click();
  await p.evaluate(() => { window.__rfail.put = "unavailable"; });
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent?.startsWith("Saved 0 of 5"), null, T);
  eq(await p.locator("#ri-done").innerText(), "Saved 0 of 5 routes. Save again to retry.", "the line");
  eq(await rows(p).count(), 7, "the preview stays");
  await p.evaluate(() => { window.__rfail.put = null; });
  await p.locator("#ri-save").click();
  await p.waitForFunction(() => document.querySelector("#ri-done")?.textContent === "Saved 5 routes.", null, T);
  eq(Object.keys(await rdb(p)).length, 5, "five docs");
  await context.close();
});
await check("I71", "a row with a note says \"note: <text>\" in the hint line, after the tag; a row without text or with a tag-only comment has none; at 375 px the page does not scroll", async () => {
  const { p, context } = await view({ auto: false });
  await ready(p);
  await openImport(p);
  const d = JSON.parse(D8);
  d.rows = d.rows.map((r) => (r.comment === "Warmup: silent feet" ? { ...r, comment: "CL:3 slippery start, long note that goes on and on" } : r));
  await paste(p, JSON.stringify(d));
  eq(await rows(p).nth(0).locator(".rimsg.hint").innerText(), "note: slippery start, long note that goes on and on", "the note on the row");
  eq(await p.locator("#ri-list .rimsg.hint").allInnerTexts(), ["note: slippery start, long note that goes on and on", "exercise: fast · no drill link"], "only that row has a note");
  eq(await overflow(p) <= 0, true, "no horizontal scroll");
  await shot(p, "note-375");
  await context.close();
});

await browser.close();
process.exit(failed ? 1 : 0);
