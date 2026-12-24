// Drives R1 to R5, R25, R26, R27, R28, R29, R7 to R19, R21 and R22 (scenarios/track/routes.md) on a fixture page: the Session view function of
// src/session-view.ts with its routes, a fake session store and a fake route store that the check controls, rendered with the
// stylesheet of the app, without sign-in and without the emulators. Every date is fixed: NOW is the current date of the page,
// and no check reads the real clock. Set ROUTE_VIEW_SHOTS to a folder to write screenshots (375 px).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { fixtureBasecamp, fixturePlan, trackGyms } from "./lib/track-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const real = fixturePlan();
const basecamp = fixtureBasecamp();
const gyms = trackGyms();
const SHOTS = process.env.ROUTE_VIEW_SHOTS;
const NOW = "2026-12-22";
const T = { timeout: 5000 };
const GYM_A = "nl-gym-a-city-a";

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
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
const sessionJs = await bundle("session.ts", "Session", "se");
const routeJs = await bundle("route-log.ts", "RouteLog", "rl");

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
const view = async ({ bc = basecamp, db = {}, routes = [], walls = {}, now = NOW, date = null, visited = [], routeGyms = [], opts = {}, width = Number(process.env.SHOT_WIDTH) || 375, auto = true } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 740 }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="bar"></div><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, routesJs, sessionJs, routeJs]) await p.addScriptTag({ path: f });
  // Sections start closed on an earlier date and the Add route form always (S22, R24); the checks of the fields open them as they appear.
  if (auto) await p.evaluate(() => { const seen = new WeakSet(); const open = () => document.querySelectorAll("details.fold-card").forEach((d) => { if (!seen.has(d)) { seen.add(d); d.open = true; } }); const t = document.getElementById("r-tab-add"); if (t && t.getAttribute("aria-pressed") !== "true") t.click(); new MutationObserver(open).observe(document, { childList: true, subtree: true }); });
  await p.evaluate(([b, g, n, d, v, dt, rs, ws, rg]) => {
    const mk = (t, a) => Object.assign(document.createElement(t), a);
    window.__db = structuredClone(d);
    window.__rdb = Object.fromEntries(rs.map((r) => [r.id, structuredClone(r)]));
    window.__visited = v; window.__routeGyms = rg; window.__walls = ws;
    window.__calls = []; window.__rcalls = [];
    window.__hold = { read: false, save: false }; window.__fail = { read: null, save: null };
    window.__rhold = { read: false, add: false, change: false, remove: false, walls: false }; window.__rfail = { read: null, add: null, change: null, remove: null, walls: null };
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
      change: (date, id, apply) => rcall("change", { date, id, apply }), remove: (date, id) => rcall("remove", { date, id }),
      walls: (slug) => rcall("walls", { slug }), gyms: () => Promise.resolve(window.__routeGyms),
    });
    window.__now = n; window.__state = { date: dt }; window.__drafts = new Map(); window.__routeDrafts = new Map(); window.__inst = null; window.__bc = b; window.__gyms = g;
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Session" });
      window.__inst = window.SessionView.showSession(window.__inst, {
        plan: null, basecamp: window.__bc, gyms: window.__gyms, date: window.__state.date ?? window.__now, now: window.__now, store: window.__store, drafts: window.__drafts,
        routes: window.__routes, routeDrafts: window.__routeDrafts, onDate: (x) => { window.__state.date = x; },
      });
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...window.__inst.kids]);
    };
    window.__leave = () => { window.__inst = null; document.getElementById("app").replaceChildren(); };
    window.__show();
  }, [bc, gyms, now, db, visited, date, routes, walls, routeGyms]);
  return { p, context };
};
const ready = async (p) => { await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready", null, T); await p.waitForFunction(() => ["ready", "gym", "failed", "none"].includes(document.querySelector("#app .routes")?.dataset.state ?? ""), null, T); };
const rready = (p) => p.waitForFunction(() => document.querySelector("#app .routes")?.dataset.state === "ready", null, T);
const rcalls = (p, type) => p.evaluate((t) => window.__rcalls.filter((c) => c.type === t).map((c) => [c.date ?? c.slug ?? null, c.id ?? null]), type);
const rdb = (p) => p.evaluate(() => structuredClone(window.__rdb));
const rstored = async (p, id) => (await rdb(p))[id] ?? null;
const group = (p, name) => p.locator("#app").getByRole("group", { name, exact: true });
const chip = (p, g, name) => group(p, g).getByRole("button", { name, exact: true });
const pressed = (p, g) => group(p, g).locator('button[aria-pressed="true"]').allInnerTexts();
const btn = (p) => p.locator("#r-add");
const rstatus = (p) => p.locator("#r-status").innerText();
const lines = (p) => p.locator("#r-list li.routeli");
const titles = (p) => p.locator("#r-list .rtitle").allInnerTexts();
const ids = (p) => p.locator("#r-list li.routeli").evaluateAll((l) => l.map((x) => x.dataset.id));
const alertText = (p) => p.locator("#app .s-alert").innerText();
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const inView = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
const focused = (p) => p.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute("data-value") ?? a.id ?? a.textContent) + "|" + (a.closest("li")?.dataset.id ?? "") : null; });
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `route-log-view-${name}${process.env.SHOT_WIDTH ? "-w" + process.env.SHOT_WIDTH : ""}.png`) }); } };
const press = async (p, g, ...names) => { for (const n of names) await chip(p, g, n).click(); };
const fillGrade = async (p) => { await press(p, "Grade number", "6"); await press(p, "Grade letter", "a+"); };
const add = async (p) => { await btn(p).click(); };

await check("R25", "a route with a note shows it as a line under the name line of the text, in the text colour, two lines at most with the full text as title; a drill comment, tags only and no comment show none", async () => {
  const long = "Slippery start, the crimp on the left is wet in the morning and the last move is a long reach for the sloper";
  const { p, context } = await view({ routes: [route(NOW, 1, { comment: long }), route(NOW, 2, { comment: "Ex: fast" }), route(NOW, 3), route(NOW, 4, { comment: "CL:3" }), route(NOW, 5, { comment: "CL:2 short note" })] });
  await ready(p); await rready(p);
  const li = (n) => p.locator(`#r-list li[data-id="${NOW}-app-${n}"]`);
  eq(await p.locator("#r-list .rnote").allInnerTexts(), [long, "short note"], "the notes");
  for (const n of [2, 3, 4]) eq(await li(n).locator(".rnote").count(), 0, `no note on ${n}`);
  eq(await li(1).locator(".rnote").getAttribute("title"), long, "the full text is the title");
  eq(await li(1).locator(".rsel .rnote").count(), 1, "the note is a line of the text");
  eq(await li(1).locator(".rscores").count(), 0, "no middle column without a score");
  eq(await li(1).locator(".rnote").evaluate((e) => { const cs = getComputedStyle(e); return Math.round((e.getBoundingClientRect().height) / parseFloat(cs.lineHeight === "normal" ? parseFloat(cs.fontSize) * 1.2 : cs.lineHeight)) <= 2; }), true, "two lines at most");
  eq(await li(1).locator(".rnote").evaluate((e) => getComputedStyle(e).color === getComputedStyle(document.body).color), true, "the text colour");
  eq(await overflow(p) <= 0, true, "no horizontal scroll");
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.locator("#r-list").screenshot({ path: join(SHOTS, "route-log-view-note-375.png") }); }
  await context.close();
});
await check("R27", "a drill comment with a Note: line shows that note in the middle column; a plain comment with a Note: line shows both; an empty Note: line shows none", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1, { comment: "Warmup: free\nNote: wet holds" }), route(NOW, 2, { comment: "slippery start\nNote: long reach" }), route(NOW, 3, { comment: "Ex: fast\nNote:" }), route(NOW, 4, { comment: "Warmup: free\nCL:5" })] });
  await ready(p); await rready(p);
  const li = (n) => p.locator(`#r-list li[data-id="${NOW}-app-${n}"]`);
  eq(await li(1).locator(".rnote").innerText(), "wet holds", "the note of a drill comment");
  eq(await li(1).locator(".rsel .rnote").count(), 1, "in the text");
  eq(await li(2).locator(".rnote").innerText(), "slippery start long reach", "text and Note: line");
  eq(await li(2).locator(".rnote").getAttribute("title"), "slippery start long reach", "the full text is the title");
  for (const n of [3, 4]) eq(await li(n).locator(".rnote").count(), 0, `no note on ${n}`);
  await context.close();
});
await check("R28", "line 2 shows the hold colour as a colour dot with the colour as its name and title; a pair shows a split dot; a colour with no swatch keeps its word", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1, { name: "A", wall: "W", colour_chip: "green" }), route(NOW, 2, { colour_chip: "white/yellow" }), route(NOW, 3, { name: "C", colour_chip: "teal" }), route(NOW, 4, { name: "D" })] });
  await ready(p); await rready(p);
  const li = (n) => p.locator(`#r-list li[data-id="${NOW}-app-${n}"]`);
  eq((await li(1).locator(".rl2").innerText()).trim(), "A · W ·", "the word is gone");
  eq(await li(1).getByRole("img", { name: "Hold colour: green" }).getAttribute("title"), "green", "name and title");
  eq([await li(2).locator(".rl2 .swatch.split").count(), await li(2).locator(".rcolour").getAttribute("aria-label"), (await li(2).locator(".rl2").innerText()).trim()], [1, "Hold colour: white/yellow", ""], "split dot, no word");
  eq([await li(3).locator(".rl2").innerText(), await li(3).locator(".rcolour").count()], ["C · teal", 0], "no swatch keeps the word");
  eq([await li(4).locator(".rcolour").count(), await li(4).locator(".rl2").innerText()], [0, "D"], "no colour, no dot");
  eq(await overflow(p) <= 0, true, "no horizontal scroll");
  await context.close();
});
await check("R29", "a route with hex colours and no colour chip shows the hex as text on line 2, no dot; a chip keeps the dot", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1, { name: "A", colour: "#FF0000" }), route(NOW, 2, { colour: "#FF0000", colour2: "#FFFFFF" }), route(NOW, 3, { name: "C", colour: "#FF0000", colour_chip: "green" }), route(NOW, 4, { colour2: "#FFFFFF" })] });
  await ready(p); await rready(p);
  const li = (n) => p.locator(`#r-list li[data-id="${NOW}-app-${n}"]`);
  eq(await li(4).locator(".rl2").innerText(), "#FFFFFF", "the second hex alone");
  eq([await li(1).locator(".rl2").innerText(), await li(1).locator(".rcolour").count()], ["A · #FF0000", 0], "hex text");
  eq(await li(2).locator(".rl2").innerText(), "#FF0000/#FFFFFF", "pair");
  eq([(await li(3).locator(".rl2").innerText()).trim(), await li(3).locator(".rcolour").count()], ["C ·", 1], "the chip keeps the dot");
  eq(await overflow(p) <= 0, true, "no horizontal scroll");
  await context.close();
});
await check("R26", "the scores CL and FFL show as two chips, CL above FFL, right-aligned in the middle column, the note is a line of the text; a score without note shows the chips only; a bad value shows no chip; no score keeps the layout", async () => {
  const { p, context } = await view({ routes: [
    route(NOW, 1, { comment: "Slippery start", tags: { lead_confidence: 3, fall_fear: 2 } }),
    route(NOW, 2, { tags: { lead_confidence: 4, fall_fear: 1 } }),
    route(NOW, 3, { tags: { lead_confidence: 6, fall_fear: 2.5 } }),
    route(NOW, 4, { tags: { lead_confidence: "3" } }),
    route(NOW, 5),
  ] });
  await ready(p); await rready(p);
  const li = (n) => p.locator(`#r-list li[data-id="${NOW}-app-${n}"]`);
  const chips = (n) => li(n).locator(".rscores .mark");
  eq(await chips(1).allInnerTexts(), ["CL 3", "FFL 2"], "chips of 1, CL first");
  eq([await li(1).getByRole("img", { name: "confidence lead 3" }).count(), await li(1).getByRole("img", { name: "fall fear lead 2" }).count()], [1, 1], "names");
  eq(await li(1).locator(".rnote").innerText(), "Slippery start", "the note is not in the middle column");
  const edge = async (n) => li(n).evaluate((e) => [e.querySelector(".rscores").getBoundingClientRect().right, e.querySelector(".rdel").getBoundingClientRect().left, e.querySelector(".rsel").getBoundingClientRect().right]);
  const [sr, dl, tr] = await edge(1);
  eq([sr <= dl + 0.5, sr >= tr - 0.5], [true, true], "the chips sit between the text and Delete, to the right");
  eq(await chips(2).allInnerTexts(), ["CL 4", "FFL 1"], "chips only");
  eq(await li(2).locator(".rnote").count(), 0, "no note text");
  for (const n of [3, 4, 5]) eq([await chips(n).count(), await li(n).locator(".rscores").count()], [0, 0], `no chip on ${n}`);
  const w = (n) => li(n).locator(".rsel").evaluate((e) => e.getBoundingClientRect().width);
  eq((await w(1)) > 120, true, "route text keeps its width");
  eq(await overflow(p) <= 0, true, "no horizontal scroll");
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.locator("#r-list").screenshot({ path: join(SHOTS, "route-log-view-clffl-375.png") }); }
  await context.close();
  if (SHOTS) { // the dark screenshot of the same lines
    const d = await view({ routes: [route(NOW, 1, { comment: "Slippery start", tags: { lead_confidence: 3, fall_fear: 2 } }), route(NOW, 2, { tags: { lead_confidence: 4, fall_fear: 1 } })], opts: { colorScheme: "dark" } });
    await ready(d.p); await rready(d.p);
    await d.p.locator("#r-list").screenshot({ path: join(SHOTS, "route-log-view-clffl-375-dark.png") });
    await d.context.close();
  }
});
await check("R24", "the heading and the list always show; the Add route form is no fold: its fields show at once (the tab Add of I68 shows or hides the whole form); a route line shows the route in the form; Cancel leaves it", async () => {
  const { p, context } = await view({ auto: false, routes: [route(NOW, 1)] });
  await ready(p);
  eq([await p.locator("#app .routes h2").isVisible(), await p.locator("#r-list").isVisible()], [true, true], "heading and list show");
  eq(await p.locator("#app details.r-fold").count(), 0, "no fold");
  eq(await p.getByRole("button", { name: "Add route" }).count(), 0, "no button Add route");
  eq(await chip(p, "Kind", "route").isVisible(), true, "fields show at once");
  await shot(p, "add-open-375");
  await p.locator("#r-list .rsel").first().click();
  eq(await chip(p, "Kind", "route").isVisible(), true, "the form shows");
  eq(await pressed(p, "Grade number"), ["6"], "the route is in the form");
  await p.locator("#r-cancel").click();
  eq(await chip(p, "Kind", "route").isVisible(), true, "Cancel leaves it");
  await context.close();
});
await check("R1", "below the session form: the heading Routes, the empty line and the form with the legend, the fields in order and the button Add", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await p.locator("#app .routes h2").textContent(), "Routes", "heading");
  eq(await p.locator("#r-list").innerText(), "No routes on this date.", "empty line");
  eq(await p.locator("#r-form legend").innerText(), "Add route", "legend");
  const labels = await p.locator("#r-form .field > .lab, #r-form .field > label").allInnerTexts();
  eq(labels, ["Kind", "Name (optional)", "Grade", "Rope", "Result", "Repeat", "Tries", "Wall (optional)", "Hold colour (optional)", "Comment (optional)"], "field order");
  eq(await btn(p).innerText(), "Add", "button");
  const y = await p.evaluate(() => [document.querySelector("#app .s-form").getBoundingClientRect().bottom, document.querySelector("#app .routes").getBoundingClientRect().top]);
  if (!(y[1] >= y[0])) throw new Error(`Routes is not below the session form: ${y}`);
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("R2", "a session location without a gym shows the note in place of the list and the form; a location with a gym shows them, also before Save; a later date shows nothing", async () => {
  const { p, context } = await view({ bc: withHome() });
  await ready(p);
  await rready(p);
  await chip(p, "Location", "Location C").click();
  eq(await p.locator("#r-nogym").innerText(), "Routes belong to a gym. Pick a gym location.", "the note");
  eq(await p.locator("#app .routes").getAttribute("data-state"), "gym", "state");
  eq([await p.locator("#r-list").count(), await p.locator("#r-form").count()], [0, 0], "no list, no form");
  await chip(p, "Location", "Location A").click();
  await rready(p);
  eq(await p.locator("#r-form").count(), 1, "the form is back");
  await p.getByLabel("Other gym").selectOption("nl-gym-b-city-b");
  await rready(p);
  eq(await p.locator("#r-form").count(), 1, "a gym of the select");
  await p.evaluate(() => { window.__state.date = "2026-12-23"; window.__inst = null; window.__show(); });
  await p.waitForFunction(() => document.querySelector("#app .routes")?.dataset.state === "none", null, T);
  eq(await p.locator("#app .routes").innerText(), "", "nothing on a later date");
  eq(await p.evaluate(() => window.__rcalls.filter((c) => c.type === "read" && c.date === "2026-12-23").length), 0, "no read");
  await context.close();
  const n = await view({ bc: null });
  await ready(n.p);
  eq(await n.p.locator("#r-nogym").innerText(), "Routes belong to a gym. Pick a gym location.", "no Basecamp record: no gym");
  await n.p.getByLabel("Other gym").selectOption("nl-gym-b-city-b");
  await rready(n.p);
  await n.context.close();
});
await check("R3", "the form starts as route; grade, rope and result empty; repeat off; tries 1; the grade value; a second press clears; a boulder hides Rope", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  eq(await pressed(p, "Kind"), ["route"], "kind");
  eq(await group(p, "Kind").getByRole("button").allInnerTexts(), ["route", "boulder"], "kinds");
  eq(await group(p, "Grade number").getByRole("button").allInnerTexts(), ["2", "3", "4", "5", "6", "7"], "numbers");
  eq(await group(p, "Grade letter").getByRole("button").allInnerTexts(), ["a", "a+", "b", "b+", "c", "c+"], "letters");
  eq(await group(p, "Rope").getByRole("button").allInnerTexts(), ["top-rope", "lead"], "ropes");
  eq(await group(p, "Result").getByRole("button").allInnerTexts(), ["Onsight", "Flash", "Redpoint", "Attempt"], "results");
  for (const g of ["Grade number", "Grade letter", "Rope", "Result", "Repeat"]) eq(await pressed(p, g), [], `${g} none`);
  eq(await p.locator("#r-tries").inputValue(), "1", "tries");
  eq(await p.locator("#r-grade-val").innerText(), "", "no grade value");
  await press(p, "Grade letter", "a");
  eq(await p.locator("#r-grade-val").innerText(), "", "a letter alone is no grade");
  await press(p, "Grade number", "6", "6", "6");
  await press(p, "Grade letter", "a+");
  eq([await pressed(p, "Grade number"), await pressed(p, "Grade letter"), await p.locator("#r-grade-val").innerText()], [["6"], ["a+"], "6a+"], "6a+");
  await press(p, "Grade letter", "a+");
  eq(await p.locator("#r-grade-val").innerText(), "6", "the letter cleared");
  await press(p, "Grade number", "4");
  eq(await p.locator("#r-grade-val").innerText(), "4", "4 alone");
  await press(p, "Rope", "lead", "lead"); eq(await pressed(p, "Rope"), [], "rope cleared");
  await press(p, "Result", "Flash", "Attempt"); eq(await pressed(p, "Result"), ["Attempt"], "one result");
  await press(p, "Result", "Attempt"); eq(await pressed(p, "Result"), [], "result cleared");
  await press(p, "Repeat", "Repeat"); eq(await pressed(p, "Repeat"), ["Repeat"], "repeat on");
  await press(p, "Repeat", "Repeat"); eq(await pressed(p, "Repeat"), [], "repeat off");
  await press(p, "Rope", "lead");
  await press(p, "Kind", "boulder");
  eq([await pressed(p, "Kind"), await group(p, "Rope").isVisible().catch(() => false)], [["boulder"], false], "boulder: no Rope");
  await press(p, "Kind", "route");
  eq(await group(p, "Rope").isVisible(), true, "route: Rope again");
  await context.close();
});
await check("R4", "Wall is chips of the gym route list in name order, one at most; text without a list; a stored wall that no chip offers shows as one extra chip, pressed, and a save keeps it", async () => {
  const { p, context } = await view({ walls: { [GYM_A]: ["Wall 2", "Wall B", "Wall C"] }, routes: [route(NOW, 1, { wall: "Wall E", gym_slug: GYM_A })] });
  await ready(p); await rready(p);
  eq(await group(p, "Wall").getByRole("button").allInnerTexts(), ["Wall 2", "Wall B", "Wall C"], "chips");
  eq(await p.locator("#r-wall").count(), 0, "no text field");
  await press(p, "Wall", "Wall B", "Wall C");
  eq(await pressed(p, "Wall"), ["Wall C"], "one pressed");
  await press(p, "Wall", "Wall C");
  eq(await pressed(p, "Wall"), [], "cleared");
  await p.locator("#r-list .rsel").first().click();
  eq(await group(p, "Wall").getByRole("button").allInnerTexts(), ["Wall 2", "Wall B", "Wall C", "Wall E"], "one extra chip");
  eq(await pressed(p, "Wall"), ["Wall E"], "pressed");
  await press(p, "Result", "Attempt");
  await add(p);
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await rstored(p, `${NOW}-app-1`)).wall, "Wall E", "kept");
  await context.close();
  const t = await view({ walls: {} });
  await ready(t.p); await rready(t.p);
  eq([await t.p.locator("#r-wall").count(), await t.p.locator('#app [aria-label="Wall"]').count()], [1, 0], "text without a list");
  await t.p.locator("#r-wall").fill("  Wall B  ");
  await fillGrade(t.p); await add(t.p);
  await t.p.getByText("Added.", { exact: true }).waitFor(T);
  eq([(await rstored(t.p, `${NOW}-app-1`)).wall, (await rstored(t.p, `${NOW}-app-1`)).wall_chip], ["Wall B", null], "typed wall");
  await t.context.close();
  const o = await view({ walls: { "nl-gym-b-city-b": ["X"] } });
  await ready(o.p); await rready(o.p);
  eq(await o.p.locator("#r-wall").count(), 1, "the list of another gym does not count");
  await o.p.getByLabel("Other gym").selectOption("nl-gym-b-city-b");
  await o.p.locator('#app [aria-label="Wall"]').waitFor(T);
  eq(await group(o.p, "Wall").getByRole("button").allInnerTexts(), ["X"], "the walls follow the gym of the session form");
  await o.context.close();
});
await check("R5", "Hold colour is the fixed list and More; More shows four more and moves the focus; a second press clears; Add collapses; an unknown stored colour is one extra chip", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1, { colour_chip: "teal" }), route(NOW, 2, { colour_chip: "mint" })] });
  await ready(p); await rready(p);
  const colours = () => group(p, "Hold colour").getByRole("button").allInnerTexts();
  eq(await colours(), ["yellow", "blue", "green", "pink", "white", "purple", "red", "black", "orange", "grey", "More"], "ten and More");
  eq(await chip(p, "Hold colour", "More").getAttribute("aria-expanded"), "false", "More is no choice");
  eq(await chip(p, "Hold colour", "More").getAttribute("aria-pressed"), null, "More has no pressed state");
  await chip(p, "Hold colour", "More").click();
  eq(await colours(), ["yellow", "blue", "green", "pink", "white", "purple", "red", "black", "orange", "grey", "mint", "pink/white", "white/yellow", "black/white"], "More gives way to four");
  eq(await focused(p), "mint|", "the focus moves to mint");
  await press(p, "Hold colour", "white/yellow");
  eq(await pressed(p, "Hold colour"), ["white/yellow"], "pressed");
  await press(p, "Hold colour", "red");
  eq(await pressed(p, "Hold colour"), ["red"], "one at most");
  await press(p, "Hold colour", "red");
  eq(await pressed(p, "Hold colour"), [], "cleared");
  eq((await colours()).length, 14, "still expanded after a press");
  await press(p, "Hold colour", "grey"); await fillGrade(p); await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await colours()).length, 11, "Add collapses");
  eq((await rstored(p, `${NOW}-app-3`)).colour_chip, "grey", "stored chip");
  eq([(await rstored(p, `${NOW}-app-3`)).colour, (await rstored(p, `${NOW}-app-3`)).colour2], [null, null], "hex null");
  await p.locator("#r-list .rsel").nth(0).click();
  eq(await colours(), ["yellow", "blue", "green", "pink", "white", "purple", "red", "black", "orange", "grey", "teal", "More"], "one extra chip before More");
  eq(await pressed(p, "Hold colour"), ["teal"], "extra pressed");
  await p.locator("#r-cancel").click();
  await p.locator("#r-list .rsel").nth(1).click();
  eq((await colours()).length, 14, "a stored mint shows the list expanded");
  eq(await pressed(p, "Hold colour"), ["mint"], "mint pressed");
  await p.locator("#r-cancel").click();
  eq((await colours()).length, 11, "Cancel collapses");
  await context.close();
});
await check("R6", "Add stores the record of routes.md with the gym of the session form, also before its Save; Added.; the list; the form back to its start; the session is not stored", async () => {
  const { p, context } = await view({ walls: { [GYM_A]: ["Wall C"] } });
  await ready(p); await rready(p);
  await press(p, "Grade number", "6"); await press(p, "Grade letter", "a+"); await press(p, "Rope", "top-rope"); await press(p, "Result", "Flash");
  await press(p, "Wall", "Wall C"); await press(p, "Hold colour", "green");
  await p.locator("#r-name").fill(" Route A ");
  await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  const rec = await rstored(p, `${NOW}-app-1`); // the whole shape of the record is route-log-data R6; here the form reaches it
  eq([rec.grade, rec.rope, rec.result, rec.name, rec.wall, rec.colour_chip, rec.gym_slug], ["6a+", "top_rope", "flash", "Route A", "Wall C", "green", GYM_A], "the form reaches the record");
  eq(await rstatus(p), "Added.", "status");
  eq(await p.locator("#r-status").evaluate((s) => s.className), "good", "good style");
  eq(await titles(p), ["6a+ top-rope"], "list");
  eq((await p.locator("#r-list .rl2").innerText()).trim(), "Route A · Wall C ·", "second line: the colour is a dot, not a word");
  eq(await p.locator("#r-list .rl2 .rcolour").evaluate((e) => [e.getAttribute("role"), e.getAttribute("aria-label"), e.title, e.querySelectorAll(".swatch").length, getComputedStyle(e.querySelector(".swatch")).width]), ["img", "Hold colour: green", "green", 1, "14px"], "the colour dot R28");
  eq(await p.locator("#r-list .dot").getAttribute("aria-label"), "flash, top-rope", "dot");
  eq([await pressed(p, "Grade number"), await pressed(p, "Result"), await pressed(p, "Wall"), await p.locator("#r-name").inputValue(), await p.locator("#r-grade-val").innerText()], [[], [], [], "", ""], "the form is at its start");
  eq(await p.evaluate(() => window.__db[window.__now] ?? null), null, "no session stored");
  // a boulder and the gym of the select
  await p.getByLabel("Other gym").selectOption("nl-gym-b-city-b");
  await rready(p);
  await press(p, "Kind", "boulder"); await press(p, "Grade number", "4"); await press(p, "Repeat", "Repeat");
  await p.locator("#r-tries").fill("3");
  await add(p);
  await p.waitForFunction(() => Object.keys(window.__rdb).length === 2, null, T);
  const b = await rstored(p, `${NOW}-app-2`);
  eq([b.gym, b.gym_slug], ["Gym B", "nl-gym-b-city-b"], "the gym of the select"); // the shape of a boulder record is route-log-data R6
  eq(await titles(p), ["6a+ top-rope", "4 boulder"], "list order");
  eq(await p.locator("#r-list .rep").count(), 1, "the repeat sign");
  await context.close();
});
await check("R7", "Add without a grade number says Choose a grade.; tries and the lengths give a message at the field and store nothing; the limits store", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  await add(p);
  eq(await rstatus(p), "Choose a grade.", "message");
  eq(await p.locator("#r-status").evaluate((s) => s.className), "err", "error style");
  await press(p, "Grade letter", "a"); await add(p);
  eq(await rstatus(p), "Choose a grade.", "a letter alone");
  eq(Object.keys(await rdb(p)).length, 0, "nothing stored");
  await press(p, "Grade number", "5");
  // The limits are route-log-data R7; here one bad value shows the message at the field and at the button.
  await p.locator("#r-tries").fill("0");
  await add(p);
  eq(await p.locator("#r-triesmsg").innerText(), "Tries must be a whole number from 1 to 999.", "the message at the field");
  eq(await rstatus(p), "Tries must be a whole number from 1 to 999.", "and at the button");
  eq(Object.keys(await rdb(p)).length, 0, "nothing stored for bad tries");
  await p.locator("#r-tries").fill("999");
  eq(await p.locator("#r-triesmsg").innerText(), "", "the message goes away");
  await p.locator("#r-tries").fill("1");
  await p.locator("#r-name").fill("a".repeat(201));
  await add(p);
  eq(await p.locator("#r-namemsg").innerText(), "The name is too long: 201 of 200 characters.", "message at the name");
  eq(Object.keys(await rdb(p)).length, 0, "nothing stored");
  await p.locator("#r-name").fill("a".repeat(200));
  await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  await context.close();
});
await check("R8", "the list is in the order of adding by the number of the id (10 after 9); a new route takes the number after the highest", async () => {
  const { p, context } = await view({ routes: [route(NOW, 10, { grade: "5c" }), route(NOW, 2, { grade: "4" }), route(NOW, 9, { grade: "6b" }), route("2026-12-21", 1, { grade: "7a" })] });
  await ready(p); await rready(p);
  await fillGrade(p); await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq(await ids(p), [`${NOW}-app-2`, `${NOW}-app-9`, `${NOW}-app-10`, `${NOW}-app-11`], "the new route is last");
  await context.close();
});
await check("R9", "Add stores no session and keeps the session input; Save of the session stores no route and keeps the route input", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  await p.getByLabel("Note (optional)").fill("session note");
  await fillGrade(p); await p.locator("#r-name").fill("route name");
  await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await p.evaluate(() => window.__calls.filter((c) => c.type === "save").length)), 0, "no session save");
  eq(await p.getByLabel("Note (optional)").inputValue(), "session note", "the session input stays");
  await press(p, "Grade number", "5"); await p.locator("#r-name").fill("second");
  await p.locator("#s-save").click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(Object.keys(await rdb(p)).length, 1, "no route stored by the session save");
  eq([await pressed(p, "Grade number"), await p.locator("#r-name").inputValue()], [["5"], "second"], "the route input stays");
  await context.close();
});
await check("R10", "two fast presses on Add store one route; the button keeps the focus; a press on Delete or on a line does nothing while it runs; a name typed directly before the press is stored", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await ready(p); await rready(p);
  await fillGrade(p);
  await p.evaluate(() => { window.__rhold.add = true; });
  await p.locator("#r-name").fill("typed just before");
  await add(p);
  await btn(p).click({ force: true });
  await btn(p).press("Enter");
  eq(await p.evaluate(() => document.activeElement?.id), "r-add", "focus on the button");
  eq(await p.locator("#r-add").getAttribute("aria-disabled"), "true", "aria-disabled while it runs");
  await p.locator("#r-list .rdel").first().click({ force: true });
  await p.locator("#r-list .rsel").first().click({ force: true });
  eq((await rcalls(p, "add")).length, 1, "one add");
  eq((await rcalls(p, "remove")).length, 0, "no delete");
  eq(await btn(p).innerText(), "Add", "still the Add button: the line did not load");
  await btn(p).focus();
  await p.evaluate(() => { window.__rhold.add = false; window.__rsettle("add"); });
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await rstored(p, `${NOW}-app-2`)).name, "typed just before", "the name");
  eq(Object.keys(await rdb(p)).length, 2, "two routes in all");
  eq(await p.evaluate(() => document.activeElement?.id), "r-add", "the focus stays on the button after the add");
  await context.close();
});
await check("R11", "a failed add keeps the input, shows the message at the button inside the view, leaves the top alert empty, writes nothing later; the next press works", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  await fillGrade(p); await press(p, "Result", "Flash"); await p.locator("#r-name").fill("keep me");
  await p.evaluate(() => { window.__rfail.add = "unavailable"; });
  await add(p);
  await p.getByText("Not saved. Check the connection and try again.", { exact: true }).waitFor(T);
  eq(await p.locator("#r-status").evaluate((s) => s.className), "err", "error style");
  eq(await alertText(p), "", "the top alert stays empty");
  eq(await inView(p.locator("#r-status")), true, "the message is inside the view at 375 px");
  eq([await pressed(p, "Result"), await p.locator("#r-name").inputValue(), await p.locator("#r-grade-val").innerText()], [["Flash"], "keep me", "6a+"], "input stays");
  eq(Object.keys(await rdb(p)).length, 0, "nothing written");
  await p.evaluate(() => { window.__rfail.add = "internal"; });
  await add(p);
  await p.getByText("Not saved. Try again later.", { exact: true }).waitFor(T);
  await p.locator("#r-name").fill("keep me!");
  eq(await rstatus(p), "", "the next change clears the message");
  await p.evaluate(() => { window.__rfail.add = null; });
  eq((await rcalls(p, "add")).length, 2, "no retry by itself");
  await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq((await rstored(p, `${NOW}-app-1`)).name, "keep me!", "saved at last");
  await context.close();
});
await check("R12", "a change loads the route, keeps its id, gym, hex colours and every field not changed; Cancel returns the focus to the line; Saved. returns the form to its start", async () => {
  const stored = route(NOW, 1, { name: "Route A ", colour: "#008000", colour_chip: "green", wall: "Wall C", comment: "c ", tries: 4, extra: { project: true, zlaggable_id: "z" }, gym: "Old Name", gym_slug: "nl-gym-b-city-b" });
  const { p, context } = await view({ routes: [stored, route(NOW, 2, { grade: "5c", result: null, rope: null, kind: "boulder" })], walls: { "nl-gym-b-city-b": ["Wall B", "Wall C"], [GYM_A]: ["Other"] } });
  await ready(p); await rready(p);
  await p.locator("#r-list .rsel").first().click();
  eq(await btn(p).innerText(), "Save", "button Save");
  eq(await p.locator("#r-cancel").count(), 1, "button Cancel");
  eq([await pressed(p, "Grade number"), await pressed(p, "Grade letter"), await pressed(p, "Result"), await pressed(p, "Hold colour"), await p.locator("#r-tries").inputValue(), await p.locator("#r-name").inputValue()], [["6"], ["a+"], ["Flash"], ["green"], "4", "Route A "], "loaded");
  eq(await group(p, "Wall").getByRole("button").allInnerTexts(), ["Wall B", "Wall C"], "the wall chips of the gym of the route, not of the session form");
  eq(await pressed(p, "Wall"), ["Wall C"], "wall pressed");
  await p.locator("#r-cancel").click();
  eq([await btn(p).innerText(), await p.locator("#r-cancel").count()], ["Add", 0], "Cancel: start form");
  eq(await p.evaluate(() => document.activeElement?.classList.contains("rsel")), true, "the focus is on the line");
  eq(Object.keys(await rdb(p)).length, 2, "nothing changed");
  await p.locator("#r-list .rsel").first().click();
  await press(p, "Result", "Redpoint");
  await btn(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await rstored(p, `${NOW}-app-1`)).result, "redpoint", "the change reaches the store"); // what stays as stored is route-log-data R12
  eq(await ids(p), [`${NOW}-app-1`, `${NOW}-app-2`], "the same place");
  eq([await btn(p).innerText(), await pressed(p, "Result")], ["Add", []], "start form");
  eq(await p.evaluate(() => document.activeElement?.id), "r-add", "focus stays on the button after Save");
  eq((await p.locator("#r-list .dot").first().getAttribute("class")), "dot RP", "the dot follows");
  await context.close();
});
await check("R13", "a change keeps the gym of the route when the session form shows another location", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await ready(p); await rready(p);
  await p.getByLabel("Other gym").selectOption("nl-gym-b-city-b");
  await p.locator("#r-list .rsel").first().click();
  await press(p, "Result", "Attempt");
  await btn(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const r = await rstored(p, `${NOW}-app-1`);
  eq([r.gym, r.gym_slug, r.result], ["Gym A", GYM_A, "attempt"], "gym kept");
  await context.close();
});
await check("R14", "Delete removes the route after the server confirms, without a question; the focus goes to the next line, else the previous, else the first Kind chip; a failed delete keeps the route and says so in its line", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1), route(NOW, 2), route(NOW, 3)] });
  await ready(p); await rready(p);
  await p.evaluate(() => { window.__rhold.remove = true; });
  const li = (n) => p.locator(`#r-list li[data-id="${NOW}-app-${n}"]`);
  await li(2).locator(".rdel").click();
  eq(await ids(p), [`${NOW}-app-1`, `${NOW}-app-2`, `${NOW}-app-3`], "the route stays until the server confirms");
  await p.evaluate(() => { window.__rhold.remove = false; window.__rsettle("remove"); });
  await p.waitForFunction(() => document.querySelectorAll("#r-list li.routeli").length === 2, null, T);
  eq(await ids(p), [`${NOW}-app-1`, `${NOW}-app-3`], "gone");
  eq(await p.evaluate(() => document.activeElement?.closest("li")?.dataset.id), `${NOW}-app-3`, "focus on the next line");
  await li(3).locator(".rdel").click();
  await p.waitForFunction(() => document.querySelectorAll("#r-list li.routeli").length === 1, null, T);
  eq(await p.evaluate(() => document.activeElement?.closest("li")?.dataset.id), `${NOW}-app-1`, "focus on the previous line");
  await p.evaluate(() => { window.__rfail.remove = "unavailable"; });
  await li(1).locator(".rdel").click();
  await li(1).getByText("Not deleted. Check the connection and try again.", { exact: true }).waitFor(T);
  eq(await ids(p), [`${NOW}-app-1`], "the route stays");
  eq(await inView(li(1).locator(".err")), true, "the message is in view");
  await p.evaluate(() => { window.__rfail.remove = "internal"; });
  await li(1).locator(".rdel").click();
  await li(1).getByText("Not deleted. Try again later.", { exact: true }).waitFor(T);
  await p.evaluate(() => { window.__rfail.remove = null; });
  await li(1).locator(".rdel").click();
  await p.getByText("No routes on this date.", { exact: true }).waitFor(T);
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-value")), "route", "the first Kind chip");
  await context.close();
});
await check("R14", "Delete of the route that the form holds returns the form to its start", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1), route(NOW, 2)] });
  await ready(p); await rready(p);
  await p.locator("#r-list .rsel").first().click();
  await p.locator("#r-list li").first().locator(".rdel").click();
  await p.waitForFunction(() => document.querySelectorAll("#r-list li.routeli").length === 1, null, T);
  eq([await btn(p).innerText(), await pressed(p, "Grade number")], ["Add", []], "start");
  await context.close();
});
await check("R15", "a change of a route that another device deleted stores nothing and says so", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await ready(p); await rready(p);
  await p.locator("#r-list .rsel").first().click();
  await p.evaluate(() => { delete window.__rdb[`${window.__now}-app-1`]; });
  await press(p, "Result", "Attempt");
  await btn(p).click();
  await p.getByText("Not saved. This route no longer exists.", { exact: true }).waitFor(T);
  eq(Object.keys(await rdb(p)).length, 0, "nothing stored");
  await context.close();
});
await check("R16", "a failed read shows the message in place of list and form while the session form works; a failed session read leaves the routes working", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await p.evaluate(() => { window.__rfail.read = "unavailable"; window.__inst = null; window.__show(); });
  await ready(p);
  eq(await p.locator("#r-readfail").innerText(), "The routes of this day did not load. Try again later.", "message");
  eq([await p.locator("#r-list").count(), await p.locator("#r-form").count()], [0, 0], "no list, no form");
  eq(await p.locator("#s-save").isVisible(), true, "the session form shows");
  await p.locator("#s-save").click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  await context.close();
  const s = await view({ routes: [route(NOW, 1)] });
  await s.p.evaluate(() => { window.__fail.read = "unavailable"; window.__inst = null; window.__show(); });
  await s.p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "failed", null, T);
  await rready(s.p);
  eq(await ids(s.p), [`${NOW}-app-1`], "the routes show");
  await fillGrade(s.p); await add(s.p);
  await s.p.getByText("Added.", { exact: true }).waitFor(T);
  const added = await rstored(s.p, `${NOW}-app-2`);
  eq(added.gym_slug, GYM_A, "the gym of the default location");
  await s.context.close();
});
await check("R16", "the read waits for an add of its date; a late read or add never lands in another date after a quick step", async () => {
  const { p, context } = await view({ routes: [route("2026-12-21", 1, { grade: "7a" })] });
  await ready(p); await rready(p);
  await fillGrade(p);
  await p.evaluate(() => { window.__rhold.add = true; });
  await add(p);
  await p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav .datetext")?.textContent?.includes("21 Dec"), null, T);
  await p.evaluate(() => { window.__rhold.read = true; });
  await p.locator(".daynav").getByRole("button", { name: "Next day" }).click();
  await p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await p.waitForTimeout(100);
  eq((await rcalls(p, "read")).map((c) => c[0]), [NOW, "2026-12-21", "2026-12-21"], "the read of the date with the pending add has not started");
  await p.evaluate(() => { window.__rhold.read = false; window.__rhold.add = false; window.__rsettle("add"); window.__rsettle("read"); });
  await rready(p);
  eq(await ids(p), ["2026-12-21-app-1"], "only the routes of the shown date");
  await p.waitForTimeout(100);
  eq(await ids(p), ["2026-12-21-app-1"], "still");
  await p.locator(".daynav").getByRole("button", { name: "Next day" }).click();
  await rready(p);
  eq(await ids(p), [`${NOW}-app-1`], "the add landed on its own date");
  await context.close();
});
await check("R17", "the input stays across a date step, a leave and a render, also a change in progress; a route that is gone turns the change into an add; a good add clears it", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1, { name: "Route A" })] });
  await ready(p); await rready(p);
  await press(p, "Grade number", "5"); await p.locator("#r-name").fill("half");
  await p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await rready(p);
  eq([await pressed(p, "Grade number"), await p.locator("#r-name").inputValue()], [[], ""], "another date: its own form");
  await p.locator(".daynav").getByRole("button", { name: "Next day" }).click();
  await rready(p);
  eq([await pressed(p, "Grade number"), await p.locator("#r-name").inputValue()], [["5"], "half"], "back: the input is there");
  await p.evaluate(() => window.__leave());
  await p.evaluate(() => window.__show());
  await ready(p); await rready(p);
  eq([await pressed(p, "Grade number"), await p.locator("#r-name").inputValue()], [["5"], "half"], "after a leave");
  await p.locator("#r-cancel").count();
  await p.locator("#r-list .rsel").first().click();
  await p.locator("#r-name").fill("changed name");
  await p.evaluate(() => window.__leave()); await p.evaluate(() => window.__show());
  await ready(p); await rready(p);
  eq([await btn(p).innerText(), await p.locator("#r-name").inputValue(), await pressed(p, "Grade number")], ["Save", "changed name", ["6"]], "a change in progress");
  await p.locator("#r-cancel").click();
  eq([await btn(p).innerText(), await p.locator("#r-name").inputValue()], ["Add", ""], "Cancel clears the input");
  await p.locator("#r-list .rsel").first().click();
  await p.evaluate(() => { delete window.__rdb[`${window.__now}-app-1`]; window.__leave(); window.__show(); });
  await ready(p); await rready(p);
  eq([await btn(p).innerText(), await p.locator("#r-name").inputValue()], ["Add", "Route A"], "the change turned into an add");
  await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p); await rready(p);
  eq(await p.locator("#r-name").inputValue(), "", "a good add clears the input");
  await context.close();
});
await check("R18", "an add that fails after the climber left the date shows the alert with the date and the word route, also in the next view; the input stays", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  await fillGrade(p); await p.locator("#r-name").fill("slow one");
  await p.evaluate(() => { window.__rhold.add = true; });
  await add(p);
  await p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await rready(p);
  await p.evaluate(() => { window.__rfail.add = "internal"; window.__rhold.add = false; window.__rsettle("add"); });
  await p.waitForFunction(() => document.querySelector("#app .s-alert")?.textContent?.includes("route"), null, T);
  eq(await alertText(p), "Tue 22 Dec 2026, route: Not saved. Try again later.", "alert");
  await p.locator(".daynav").getByRole("button", { name: "Next day" }).click();
  await rready(p);
  eq([await p.locator("#r-name").inputValue(), await pressed(p, "Grade number")], ["slow one", ["6"]], "input stays");
  await p.evaluate(() => { window.__rhold.add = true; window.__rfail.add = "unavailable"; });
  await add(p);
  await p.evaluate(() => window.__leave());
  await p.evaluate(() => { window.__rhold.add = false; window.__rsettle("add"); });
  await p.waitForTimeout(100);
  await p.evaluate(() => window.__show());
  await ready(p);
  await p.waitForFunction(() => document.querySelector("#app .s-alert")?.textContent?.includes("route"), null, T);
  eq(await alertText(p), "Tue 22 Dec 2026, route: Not saved. Check the connection and try again.", "the next view");
  await context.close();
});
await check("R19", "a malformed stored route shows what can be read, writes one console error, never says undefined; the other routes and the form work; a change keeps what it cannot read", async () => {
  const bad = route(NOW, 1, { rope: "kayak", grade: "17", tries: "many", result: 5, name: "Odd one" });
  delete bad.drills;
  const { p, context } = await view({ routes: [bad, route(NOW, 2, { grade: "5c" })] });
  await ready(p); await rready(p);
  const text = await p.locator("#r-list").innerText();
  if (text.includes("undefined") || text.includes("null")) throw new Error(`the list says ${text}`);
  eq(await ids(p), [`${NOW}-app-1`, `${NOW}-app-2`], "both routes show");
  await p.locator("#r-list .rsel").first().click();
  await press(p, "Grade number", "6");
  await p.locator("#r-name").fill("Fixed name");
  await btn(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const r = await rstored(p, `${NOW}-app-1`);
  eq([r.name, r.grade], ["Fixed name", "6"], "touched ones change"); // what stays unread is route-log-data R19
  await fillGrade(p); await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  await context.close();
});
await check("R16", "a failed read of the routes shows in the alert at the top too, and in place of the list as a plain line without role alert; both failed reads show both messages; a late read of an older date never writes the alert", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await p.evaluate(() => { window.__rfail.read = "unavailable"; window.__inst = null; window.__show(); });
  await ready(p);
  eq(await alertText(p), "The routes of this day did not load. Try again later.", "the top alert");
  eq(await p.locator("#r-readfail").innerText(), "The routes of this day did not load. Try again later.", "the line in place");
  eq(await p.locator("#r-readfail").getAttribute("role"), null, "no role alert on the line");
  await p.evaluate(() => window.scrollTo(0, 0));
  eq(await inView(p.locator("#app .s-alert")), true, "the alert is in view at the top");
  await shot(p, "readfail");
  await p.locator("#s-save").click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await alertText(p), "The routes of this day did not load. Try again later.", "a session save does not clear it");
  await context.close();
  const b = await view({ routes: [route(NOW, 1)] });
  await b.p.evaluate(() => { window.__rfail.read = "unavailable"; window.__fail.read = "unavailable"; window.__inst = null; window.__show(); });
  await b.p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "failed", null, T);
  await b.p.waitForFunction(() => document.querySelector("#app .routes")?.dataset.state === "failed", null, T);
  eq(await alertText(b.p), "The session of this day did not load. Try again later. The routes of this day did not load. Try again later.", "both messages");
  await b.context.close();
  const l = await view({ routes: [route(NOW, 1)] });
  await ready(l.p); await rready(l.p);
  await l.p.evaluate(() => { window.__rhold.read = true; window.__rfail.read = "unavailable"; });
  await l.p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await l.p.waitForFunction(() => window.__rcalls.some((c) => c.type === "read" && c.date === "2026-12-21"), null, T);
  await l.p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await l.p.evaluate(() => { window.__rhold.read = false; window.__rsettle("read"); });
  await l.p.waitForTimeout(150);
  eq(await alertText(l.p), "The routes of this day did not load. Try again later.", "only the shown date (20 Dec) writes the alert");
  await l.p.evaluate(() => { window.__rfail.read = null; });
  await l.p.locator(".daynav").getByRole("button", { name: "Next day" }).click();
  await rready(l.p);
  eq(await alertText(l.p), "", "a good date has no alert");
  await l.context.close();
});
await check("R17", "a change that a draft restores compares against the row that it started from: a field that another device changed meanwhile stays as the server holds it", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1, { result: "flash", tries: 2 })] });
  await ready(p); await rready(p);
  await p.locator("#r-list .rsel").first().click();
  await p.evaluate(() => { window.__leave(); });
  await p.evaluate(() => { window.__rdb[`${window.__now}-app-1`].result = "redpoint"; window.__show(); });
  await ready(p); await rready(p);
  eq([await btn(p).innerText(), await pressed(p, "Result")], ["Save", ["Flash"]], "the draft shows the old value");
  await p.locator("#r-tries").fill("5");
  await btn(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const r = await rstored(p, `${NOW}-app-1`);
  eq([r.result, r.tries], ["redpoint", 5], "the untouched field stays as the server holds it");
  await context.close();
});
await check("R10", "values set directly before the press, with no input event, are stored by Add and by Save (name, tries, wall, comment)", async () => {
  const set = (p, v) => p.evaluate((x) => { for (const [id, val] of Object.entries(x)) document.getElementById(id).value = val; }, v);
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await ready(p); await rready(p);
  await fillGrade(p);
  await set(p, { "r-name": "Quick", "r-tries": "4", "r-wall": "Muur", "r-comment": "Note" });
  await add(p);
  await p.getByText("Added.", { exact: true }).waitFor(T);
  const a = await rstored(p, `${NOW}-app-2`);
  eq([a.name, a.tries, a.wall, a.comment], ["Quick", 4, "Muur", "Note"], "Add");
  await p.locator("#r-list .rsel").first().click();
  await set(p, { "r-name": "Changed", "r-tries": "7", "r-wall": "Wall B", "r-comment": "More" });
  await btn(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const c = await rstored(p, `${NOW}-app-1`);
  eq([c.name, c.tries, c.wall, c.comment], ["Changed", 7, "Wall B", "More"], "Save");
  await context.close();
});
await check("R10", "a date step does not clear the guard of a save that runs for another date: a second press during a save of the new date stores nothing twice", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  await fillGrade(p);
  await p.evaluate(() => { window.__rhold.add = true; });
  await add(p);
  await p.locator(".daynav").getByRole("button", { name: "Previous day" }).click();
  await rready(p);
  await fillGrade(p);
  await add(p);
  await p.evaluate((d) => window.__rsettleDate("add", d), NOW); // the save of the older date ends while the new one runs
  await p.waitForFunction(() => window.__rcalls.some((c) => c.type === "add" && c.done), null, T);
  await btn(p).click({ force: true });
  await btn(p).press("Enter");
  eq((await rcalls(p, "add")).map((c) => c[0]), [NOW, "2026-12-21"], "two adds in all: one for each date");
  await p.evaluate(() => { window.__rhold.add = false; window.__rsettle("add"); });
  await p.getByText("Added.", { exact: true }).waitFor(T);
  eq(Object.keys(await rdb(p)).length, 2, "two routes stored");
  await context.close();
});
await check("R21", "the session form shows before the read of the visited gyms ends; then the groups fill and the choice, the typed note and the focus stay; routes and sessions both count", async () => {
  const { p, context } = await view({ visited: ["nl-gym-b-city-b"], routeGyms: ["be-gym-c-city-c"] });
  await p.evaluate(() => { window.__visitedHold = true; window.__inst = null; window.__show(); });
  await ready(p);
  const sel = p.getByLabel("Other gym");
  eq(await sel.locator("optgroup").evaluateAll((l) => l.map((o) => o.label)), ["More gyms"], "no visited group yet");
  await sel.selectOption("nl-gym-a-city-a");
  await p.getByLabel("Note (optional)").fill("typed while waiting");
  await p.locator("#s-gym").focus();
  await sel.selectOption("nl-gym-d-city-d");
  await p.evaluate(() => window.__visitedRelease());
  await p.waitForFunction(() => document.querySelectorAll("#s-gym optgroup").length === 2, null, T);
  const groups = await sel.evaluate((s) => [...s.querySelectorAll("optgroup")].map((g) => [g.label, [...g.children].map((o) => o.textContent)]));
  eq(groups[0], ["Visited gyms", ["Gym B", "Gym C"]], "the visited group holds the gyms of sessions and routes");
  eq(await sel.inputValue(), "nl-gym-d-city-d", "the choice stays");
  eq(await p.getByLabel("Note (optional)").inputValue(), "typed while waiting", "the note stays");
  eq(await p.evaluate(() => document.activeElement?.id), "s-gym", "the focus stays");
  await context.close();
});
for (const width of [375, 360, 320]) for (const scheme of ["light", "dark"]) {
  await check("R22", `at ${width} px, ${scheme}: no horizontal scroll, controls at least 44 px high, every control inside the card, the groups have names`, async () => {
    const routes = [route(NOW, 1, { name: "A very long name for a route that wraps ".repeat(3), wall: "Wall F", colour_chip: "mint", repeat: true }), route(NOW, 2, { result: "attempt", rope: "lead", grade: "5c" }), route(NOW, 3, { kind: "boulder", rope: null, result: null, grade: "4" })];
    const { p, context } = await view({ width, routes, walls: { [GYM_A]: ["Wall 2", "Wall B", "Wall C", "Wall 10", "Wall D"] }, opts: { colorScheme: scheme } });
    await ready(p); await rready(p);
    await chip(p, "Hold colour", "More").click();
    await p.locator("#r-list .rsel").first().click();
    eq(await overflow(p), 0, "overflow");
    const small = await p.evaluate(() => [...document.querySelectorAll("#app .routes button, #app .routes input")].filter((e) => e.getBoundingClientRect().height < 44 && e.offsetParent !== null).map((e) => e.tagName + ":" + (e.textContent || e.id).slice(0, 12)));
    eq(small, [], "controls under 44 px");
    const outside = await p.evaluate(() => {
      const card = document.querySelector("#r-form"), r = card.getBoundingClientRect(), cs = getComputedStyle(card);
      const left = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
      return [...card.querySelectorAll("button, input, .chips")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.left < left - 0.5 || b.right > right + 0.5); }).map((e) => `${e.tagName}:${(e.textContent || e.id).slice(0, 10)}`);
    });
    eq(outside, [], "controls outside the content box of the card");
    const lineOut = await p.evaluate(() => { const l = document.querySelector("#r-list").getBoundingClientRect(); return [...document.querySelectorAll("#r-list button")].filter((e) => { const b = e.getBoundingClientRect(); return b.left < l.left - 0.5 || b.right > l.right + 0.5; }).length; });
    eq(lineOut, 0, "buttons outside the list");
    for (const g of ["Kind", "Grade number", "Grade letter", "Rope", "Result", "Repeat", "Wall", "Hold colour"]) if ((await group(p, g).count()) !== 1) throw new Error(`group ${g}`);
    const unnamed = await p.evaluate(() => [...document.querySelectorAll("#r-form input, #r-form button")].filter((e) => !(e.textContent.trim() || e.labels?.length || e.getAttribute("aria-label"))).length);
    eq(unnamed, 0, "controls without a name");
    const dark = await p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; });
    eq(dark, scheme === "dark", "dark tokens");
    if (width === 375) await shot(p, `change-${scheme}`);
    await context.close();
  });
}
await check("R22", "the groups work by keyboard: Tab reaches a chip, Enter and Space press it, the focus stays on it", async () => {
  const { p, context } = await view();
  await ready(p); await rready(p);
  await chip(p, "Grade number", "5").focus();
  await p.keyboard.press("Enter");
  eq(await pressed(p, "Grade number"), ["5"], "Enter");
  await p.keyboard.press("Tab"); await p.keyboard.press("Space");
  eq(await pressed(p, "Grade number"), ["6"], "Tab, then Space: one pressed at most");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-value")), "6", "the focus stays on the chip");
  await context.close();
});
await browser.close();
process.exit(failed ? 1 : 0);
