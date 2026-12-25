// Drives N1 to N14, N18, N21, N24 to N30, N32 to N37 (scenarios/track/training.md) on a fixture page: the view function of src/training-view.ts with a fake note
// store and a fake route store that the check controls, rendered with the stylesheet of the app, without sign-in and without the
// emulators. Every date is fixed: NOW is the current date of the page, and no check reads the real clock. Set TRAINING_SHOTS to a
// folder to write screenshots (375 px light and dark: empty, cards; failed; 320 px).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { trackTraining } from "./lib/track-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const catalog = trackTraining();
const SHOTS = process.env.TRAINING_SHOTS;
const NOW = "2026-12-22";
const T = { timeout: 5000 };
const SK = catalog.skills.map((s) => s.title), DR = catalog.drills.map((d) => d.title);

let failed = 0;
const check = async (id, msg, fn) => {
  if (process.env.TRAINING_ONLY && !process.env.TRAINING_ONLY.split(",").includes(id)) return;
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); if (process.env.TRAINING_ONLY) console.log(e?.stack); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "training-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("training-view.ts", "TrainingView", "tv");
const keepJs = await bundle("keep-focus.ts", "KeepFocus", "kf");
const notesJs = await bundle("training-notes.ts", "Notes", "nm");
const routeJs = await bundle("route-log.ts", "RouteLog", "rl");

const browser = await launchOffline(chromium);
const route = (date, n, over = {}) => ({
  id: `${date}-app-${n}`, date, source: "app", source_id: null, kind: "route", grade: "6a+", rope: "top_rope", result: "flash", repeat: false, name: null, wall: null,
  colour: null, colour2: null, comment: null, gym: "Gym A", gym_slug: "nl-gym-a-city-a", extra: { project: false, zlaggable_id: null }, wall_chip: null,
  colour_chip: null, colour2_chip: null, drills: [], tags: {}, ...over,
});
const note = (date, n, over = {}) => ({
  id: `${date}-app-${n}`, date, text: "", tags: [], routes: [], created: `${date}T10:0${n}:00.000Z`, skill: null, origin: "app", chips: [], ...over,
});

// A page as the app has it. The fake stores keep the notes in `__ndb` and the routes in `__rdb` (by id), record every call in `__ncalls`
// and `__rcalls`, and settle a call at once unless the check holds it (`__nhold`, `__rhold`) or makes it fail (`__nfail`, `__rfail`,
// an error code).
const view = async ({ maps = null, notes = [], routes = [], now = NOW, date = null, width = 375, height = 740, opts = {} } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="topbar-stand-in" style="height:125px"></div><main class="wrap"><section id="app"></section></main>'); // the stand-in holds the place of the top bar, 125 px high: the sticky date bar (top: 125px) sits below it, as in the app
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, notesJs, routeJs]) await p.addScriptTag({ path: f });
  await p.evaluate(([cat, n, rs, ns, dt, maps]) => {
    const mk = (t, a) => Object.assign(document.createElement(t), a);
    window.__ndb = Object.fromEntries(ns.map((x) => [x.id, structuredClone(x)]));
    window.__rdb = Object.fromEntries(rs.map((r) => [r.id, structuredClone(r)]));
    window.__ncalls = []; window.__rcalls = []; window.__rchanged = [];
    window.__nhold = { read: false, add: false, change: false, remove: false, merge: false }; window.__nfail = { read: null, add: null, change: null, remove: null, merge: null };
    window.__rhold = { read: false }; window.__rfail = { read: null };
    const nsettle = (c) => {
      const code = window.__nfail[c.type];
      if (code) { c.rej(Object.assign(new Error(c.type + " failed"), { code })); return; }
      const db = window.__ndb;
      if (c.type === "read") c.res(Object.entries(db).filter(([, x]) => x.date === c.date).map(([id, x]) => ({ id, data: structuredClone(x) })));
      else if (c.type === "add") { let k = c.hint; while (db[`${c.date}-app-${k}`]) k++; const r = c.build(`${c.date}-app-${k}`); db[r.id] = structuredClone(r); c.res(r); }
      else if (c.type === "change") { if (!db[c.id]) { c.rej(Object.assign(new Error("gone"), { code: "note-gone" })); return; } const r = c.apply(structuredClone(db[c.id])); db[c.id] = structuredClone(r); c.res(r); }
      else if (c.type === "remove") { delete db[c.id]; c.res(undefined); }
      else if (c.type === "merge") { const r = c.apply(db[c.id] ? structuredClone(db[c.id]) : null); db[r.id] = structuredClone(r); c.res(r); }
    };
    window.__nsettle = (type) => { for (const c of window.__ncalls.filter((x) => x.type === type && !x.done)) { c.done = true; nsettle(c); } };
    const ncall = (type, extra) => new Promise((res, rej) => {
      const c = { type, res, rej, done: false, ...extra };
      window.__ncalls.push(c);
      if (!window.__nhold[type]) { c.done = true; nsettle(c); }
    });
    window.__notes = window.Notes.orderedNoteStore({
      read: (date) => ncall("read", { date }), add: (date, hint, build) => ncall("add", { date, hint, build }),
      change: (date, id, apply) => ncall("change", { date, id, apply }), remove: (date, id) => ncall("remove", { date, id }),
      merge: (date, id, apply) => ncall("merge", { date, id, apply }),
    });
    const rsettle = (c) => {
      const code = window.__rfail.read;
      if (code) { c.rej(Object.assign(new Error("read failed"), { code })); return; }
      c.res(Object.entries(window.__rdb).filter(([, x]) => x.date === c.date).map(([id, x]) => ({ id, data: structuredClone(x) })));
    };
    window.__rsettle = () => { for (const c of window.__rcalls.filter((x) => !x.done)) { c.done = true; rsettle(c); } };
    window.__routes = window.RouteLog.orderedRouteStore({
      read: (date) => new Promise((res, rej) => { const c = { type: "read", date, res, rej, done: false }; window.__rcalls.push(c); if (!window.__rhold.read) { c.done = true; rsettle(c); } }),
      add: async () => ({}), change: async (date, id, apply) => { const r = apply(structuredClone(window.__rdb[id])); window.__rdb[id] = structuredClone(r); window.__rchanged.push(id); return r; }, remove: async () => {}, walls: async () => [], gyms: async () => [],
    });
    window.__maps = maps; window.__now = n; window.__state = { date: dt }; window.__drafts = new Map(); window.__inst = null; window.__cat = cat;
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Training" });
      window.__inst = window.TrainingView.showNotes(window.__inst, {
        catalog: window.__cat, date: window.__state.date ?? window.__now, now: window.__now, store: window.__notes, routes: window.__routes, drafts: window.__drafts, maps: window.__maps ?? undefined,
        onDate: (x) => { window.__state.date = x; },
      });
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...window.__inst.kids]);
    };
    window.__leave = () => { window.__inst = null; document.getElementById("app").replaceChildren(); };
    window.__show();
  }, [catalog, now, routes, notes, date, maps]);
  return { p, context };
};
const ready = (p) => p.waitForFunction(() => document.querySelector("#app .notes")?.dataset.state === "ready", null, T);
const settled = (p, state) => p.waitForFunction((s) => document.querySelector("#app .notes")?.dataset.state === s, state, T);
const ndb = (p) => p.evaluate(() => structuredClone(window.__ndb));
const nstored = async (p, id) => (await ndb(p))[id] ?? null;
const ncalls = (p, type) => p.evaluate((t) => window.__ncalls.filter((c) => c.type === t).map((c) => [c.date ?? null, c.id ?? null]), type);
const form = (p) => p.locator("#n-form");
const group = (scope, name) => scope.getByRole("group", { name, exact: true });
const chip = (scope, g, name) => group(scope, g).getByRole("button", { name, exact: true });
const pressed = (scope, g) => group(scope, g).locator('button[aria-pressed="true"]').allInnerTexts();
const tagChip = (scope, id) => scope.locator(`button[data-tag="${id}"]`).first();
const pressedTags = (scope) => scope.locator('.tggroup button[aria-pressed="true"]').evaluateAll((l) => [...new Set(l.map((b) => b.textContent))]);
const blocks = (scope) => scope.locator(".tggroup .tgblock").evaluateAll((l) => l.map((b) => [...b.querySelectorAll(".tgrow")].map((r) => [...r.querySelectorAll("button")].map((x) => x.textContent))));
const saveBtn = (p) => p.locator("#n-save");
const added = (p) => p.waitForFunction(() => document.getElementById("n-form").hidden, null, T);
const chipAdd = (p) => p.locator("#n-tab-add");
const addShown = (p) => form(p).evaluate((f) => !f.hidden);
const fillAdd = async (p, text) => { if ((await chipAdd(p).getAttribute("aria-pressed")) !== "true") await chipAdd(p).click(); await p.locator("#n-text").fill(text); };
const status = (p) => p.locator("#n-status").innerText();
const cardOf = (p, id) => p.locator(`#n-list article[data-id="${id}"]`);
const cardIds = (p) => p.locator("#n-list article").evaluateAll((l) => l.map((x) => x.dataset.id));
const states = (p) => p.locator("#n-list article").evaluateAll((l) => l.map((x) => x.dataset.state));
const alertText = (p) => p.locator("#app .n-alert").innerText();
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const inView = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
const focusedInfo = (p) => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) + "|" + (a.closest("article")?.dataset.id ?? "") : null; });
// The page scrolls smoothly: wait until the element is inside the window.
const inViewSoon = (p, selector) => p.waitForFunction((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth; }, selector, { timeout: 3000 }).then(() => true, () => false);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, name), fullPage: true }); } };
const D2 = "2026-12-21";

await check("N1", "the date bar, the heading, the empty line and the chip Add; a press on the chip shows the card Training note with the group Text and the button Save", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await p.locator("#app .notes h2").textContent(), "Training notes", "heading");
  eq(await p.locator(".daynav .datetext").innerText(), "Tue 22 Dec 2026", "date bar");
  eq(await p.locator("#n-empty").innerText(), "No training notes on this date.", "empty line");
  eq([await chipAdd(p).innerText(), await chipAdd(p).getAttribute("aria-pressed"), await addShown(p)], ["Add", "false", false], "the chip Add, not pressed; no card");
  await chipAdd(p).click();
  eq(await form(p).locator("legend").innerText(), "Training note", "title");
  eq(await form(p).locator(".field > .lab, .field > label").allInnerTexts(), ["Text", "Skills and drills", "Approach"], "the groups Text, Skills and drills, Approach");
  eq([await form(p).locator(".nroutepick, input[type=checkbox]").count()], [0], "no route list");
  eq(await saveBtn(p).innerText(), "Save", "button");
  eq(await form(p).locator("button:not(.toggle)").allInnerTexts(), ["Save"], "no Cancel and no Delete");
  eq(await form(p).locator(".s-unsaved").textContent(), "", "no unsaved hint");
  eq(p.errors, [], "console errors");
  await shot(p, "training-notes-add-open-light.png");
  await chipAdd(p).click();
  await shot(p, "training-notes-empty-light.png");
  await context.close();
  const d = await view({ opts: { colorScheme: "dark" } });
  await ready(d.p);
  await shot(d.p, "training-notes-empty-dark.png");
  await chipAdd(d.p).click();
  await shot(d.p, "training-notes-add-open-dark.png");
  await d.context.close();
});
await check("N2", "a later date shows the line and no form, no card and no read; a step to it from today shows the same", async () => {
  const { p, context } = await view({ date: "2026-12-23" });
  await settled(p, "none");
  eq(await p.locator("#app .notes").innerText(), "Training notes can be logged on the current date or an earlier date.", "the line");
  eq([await p.locator("#n-form").count(), await p.locator("#n-list").count()], [0, 0], "no form, no card");
  eq(await p.evaluate(() => [window.__ncalls.length, window.__rcalls.length]), [0, 0], "no read");
  await context.close();
  const s = await view();
  await ready(s.p);
  await s.p.getByRole("button", { name: "Next day" }).click();
  await settled(s.p, "none");
  eq(await s.p.evaluate(() => [window.__ncalls.filter((c) => c.date === "2026-12-23").length, window.__state.date]), [0, "2026-12-23"], "no read of the later date; the Track date is set");
  await s.context.close();
});
await check("N3", "Save on the add card stores the record of training.md (text only); the card hides, the chip is unpressed, the note shows last and collapsed, and the focus goes to the chip; the second note has the number 2", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1), route(NOW, 2, { grade: "5c", name: "Second" })] });
  await ready(p);
  await fillAdd(p, " Note text A ");
  eq(await form(p).locator(".s-unsaved").textContent(), "Not saved yet.", "the form says so");
  await saveBtn(p).click();
  await p.waitForFunction(() => document.querySelectorAll("#n-list article").length === 1, null, T);
  const r = await nstored(p, `${NOW}-app-1`);
  const created = r.created;
  eq([r.text, r.tags, r.routes, r.chips, r.skill, r.origin], ["Note text A", [], [], [], null, "app"], "the record of the form");
  eq(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(created), true, "created is an ISO time");
  eq([await addShown(p), await chipAdd(p).getAttribute("aria-pressed")], [false, "false"], "the card is hidden and the chip is unpressed");
  eq([await cardIds(p), await states(p)], [[`${NOW}-app-1`], ["collapsed"]], "one collapsed card");
  eq(await p.locator("#n-empty").isHidden(), true, "the empty line is gone");
  eq(await p.locator("#n-text").inputValue(), "", "the form is at its start");
  eq(await form(p).locator(".s-unsaved").textContent(), "", "no unsaved hint");
  eq(await p.evaluate(() => document.activeElement?.id), "n-tab-add", "the focus goes to the chip Add");
  eq(await p.evaluate(() => window.__drafts.size), 0, "no input kept");
  await fillAdd(p, "Second");
  await saveBtn(p).click();
  await p.waitForFunction(() => Object.keys(window.__ndb).length === 2, null, T);
  eq(await cardIds(p), [`${NOW}-app-1`, `${NOW}-app-2`], "two cards in order");
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("N4", "a collapsed card shows the title, the tags, the mark, the route line and the text; Edit is 44 px and covers nothing; a tag that the catalog lacks shows its id; the order is the order of created", async () => {
  const notes = [
    note(NOW, 1, { text: "Note text A", tags: ["TEST-001", "TEST-104", "ZZZ-9"], routes: [`${NOW}-app-1`, `${NOW}-app-9`], chips: ["warmup"], created: `${NOW}T11:00:00.000Z` }),
    note(NOW, 2, { tags: ["TEST-003"], created: `${NOW}T09:00:00.000Z` }),
  ];
  for (const width of [375, 1200]) {
    const { p, context } = await view({ notes, routes: [route(NOW, 1, { name: "Route A" })], width });
    await ready(p);
    eq(await cardIds(p), [`${NOW}-app-2`, `${NOW}-app-1`], "order of created");
    const c = cardOf(p, `${NOW}-app-1`);
    eq(await c.locator("h3").innerText(), "Training note", "title");
    eq(await c.locator(".ntag").allInnerTexts(), ["Skill A", "Drill D", "ZZZ-9"], "tags, the id for a tag that the catalog lacks");
    eq(await c.locator(".nchip").allInnerTexts(), ["Warmup"], "mark");
    eq(await c.locator(".nroutes li").count(), 1, "the route that exists shows, the one that is gone shows nothing");
    eq(await c.locator(".nroutes .rtitle").innerText(), "6a+ top-rope", "route line");
    eq(await c.locator(".ntext").innerText(), "Note text A", "text");
    eq([await c.locator("textarea, input, .nsave, .ndel").count(), await c.locator("button").count()], [0, 1], "only the Edit button");
    eq(await cardOf(p, `${NOW}-app-2`).locator(".ntext").count(), 0, "a note without text shows no text");
    const box = await c.locator(".nedit").boundingBox();
    if (box.width < 44 || box.height < 44) throw new Error(`Edit is ${box.width}x${box.height}`);
    eq(await c.locator(".nedit").getAttribute("aria-label"), "Edit", "accessible name");
    const covered = await c.evaluate((a) => {
      const e = a.querySelector(".nedit").getBoundingClientRect();
      const hit = (b) => b.width > 0 && !(b.right <= e.left || b.left >= e.right || b.bottom <= e.top || b.top >= e.bottom);
      return [...a.querySelectorAll("h3, .ntag, .nchip, .routetext, .ntext")].filter((x) => { const r = document.createRange(); r.selectNodeContents(x); return [...r.getClientRects()].some(hit); }).map((x) => x.className || x.tagName);
    }, undefined);
    eq(covered, [], `Edit covers no text at ${width} px`);
    eq(p.errors.filter((e) => !/no longer|ZZZ|holds data/.test(e)), [], "console errors");
    if (width === 375) { await p.locator(".nedit").first().click(); await shot(p, "training-notes-cards-light.png"); }
    await context.close();
  }
});
await check("N5", "Edit opens the editor with the Text box only and the focus on it; another card can be open; Cancel keeps the note; Save writes the text, keeps id, created, tags, routes and chips, collapses and focuses Edit", async () => {
  const notes = [note(NOW, 1, { text: "Note text A", tags: ["TEST-001", "TEST-104"], routes: [`${NOW}-app-1`], chips: ["warmup"] }), note(NOW, 2, { text: "Other" })];
  const { p, context } = await view({ notes, routes: [route(NOW, 1), route(NOW, 2, { grade: "5c" })] });
  await ready(p);
  const c = cardOf(p, `${NOW}-app-1`), c2 = cardOf(p, `${NOW}-app-2`);
  await c.locator(".nedit").click();
  eq(await c.getAttribute("data-state"), "open", "open");
  eq([await c.locator("textarea").inputValue(), await c.locator("input[type=checkbox], .nroutepick").count()], ["Note text A", 0], "the stored text, and no route input");
  eq(await c.locator("button.nsave, button.ncancel, button.ndel").allInnerTexts(), ["Save", "Cancel", "Delete"], "the buttons");
  eq(await p.evaluate(() => document.activeElement?.tagName + "|" + document.activeElement?.closest("article")?.dataset.id), `TEXTAREA|${NOW}-app-1`, "focus on the Text box");
  await c2.locator(".nedit").click();
  eq(await states(p), ["open", "open"], "two open at once");
  await c2.locator(".ncancel").click();
  eq(await focusedInfo(p), `ghost nedit|${NOW}-app-2`, "Cancel: the focus is on Edit");
  await c.locator("textarea").fill("changed");
  await c.locator(".ncancel").click();
  eq([await c.getAttribute("data-state"), (await nstored(p, `${NOW}-app-1`)).text, await c.locator(".ntext").innerText()], ["collapsed", "Note text A", "Note text A"], "Cancel keeps the note");
  await c.locator(".nedit").click();
  await c.locator("textarea").fill("Note text B");
  eq(await c.locator(".s-unsaved").innerText(), "Not saved yet.", "the card says so");
  await c.locator(".nsave").click();
  await p.waitForFunction(() => document.querySelector('#n-list article[data-state="collapsed"] .ntext')?.textContent === "Note text B", null, T);
  const s = await nstored(p, `${NOW}-app-1`);
  eq([s.id, s.date, s.created, s.origin, s.skill, s.text, s.tags, s.routes, s.chips], [`${NOW}-app-1`, NOW, `${NOW}T10:01:00.000Z`, "app", null, "Note text B", ["TEST-001", "TEST-104"], [`${NOW}-app-1`], ["warmup"]], "the record");
  eq(await c.getAttribute("data-state"), "collapsed", "collapsed");
  eq(await c.locator(".ntag").allInnerTexts(), ["Skill A", "Drill D"], "the card shows the tags as stored");
  eq(await focusedInfo(p), `ghost nedit|${NOW}-app-1`, "Save: the focus is on Edit");
  eq(await p.evaluate(() => window.__drafts.size), 0, "no input kept");
  await context.close();
});
await check("N6", "a save keeps what the editor does not show: a text with a trailing space, a chip list of two, an unknown tag and a route that is gone", async () => {
  const notes = [note(NOW, 1, { text: "Keep  ", tags: ["TEST-001", "ZZZ-9"], routes: [`${NOW}-app-1`, `${NOW}-app-7`], chips: ["warmup", "ex"] })];
  const { p, context } = await view({ notes, routes: [route(NOW, 1)] });
  await ready(p);
  const c = cardOf(p, `${NOW}-app-1`);
  await c.locator(".nedit").click();
  eq(await c.locator("input[type=checkbox], .nroutepick").count(), 0, "no route input");
  await c.locator("textarea").fill("Keep  ");
  await c.locator(".nsave").click();
  await p.waitForFunction(() => document.querySelector('#n-list article[data-state="collapsed"]'), null, T);
  const s = await nstored(p, `${NOW}-app-1`);
  eq([s.text, s.tags, s.chips, s.routes], ["Keep  ", ["TEST-001", "ZZZ-9"], ["warmup", "ex"], [`${NOW}-app-1`, `${NOW}-app-7`]], "text, tags, chips and routes as stored");
  await context.close();
});
await check("N7", "Delete removes the note after the server confirms; the focus goes to the next Edit, else the previous, else the chip Add; a failed delete stays in the card", async () => {
  const notes = [note(NOW, 1, { text: "a" }), note(NOW, 2, { text: "b" }), note(NOW, 3, { text: "c" })];
  const { p, context } = await view({ notes });
  await ready(p);
  await cardOf(p, `${NOW}-app-2`).locator(".nedit").click();
  await p.evaluate(() => { window.__nhold.remove = true; });
  await cardOf(p, `${NOW}-app-2`).locator(".ndel").click();
  eq(await cardIds(p), [`${NOW}-app-1`, `${NOW}-app-2`, `${NOW}-app-3`], "the card stays until the server answers");
  await p.evaluate(() => { window.__nhold.remove = false; window.__nsettle("remove"); });
  await p.waitForFunction(() => document.querySelectorAll("#n-list article").length === 2, null, T);
  eq([await cardIds(p), Object.keys(await ndb(p))], [[`${NOW}-app-1`, `${NOW}-app-3`], [`${NOW}-app-1`, `${NOW}-app-3`]], "gone from the list and the store");
  eq(await focusedInfo(p), `ghost nedit|${NOW}-app-3`, "the next Edit");
  await cardOf(p, `${NOW}-app-3`).locator(".nedit").click();
  await cardOf(p, `${NOW}-app-3`).locator(".ndel").click();
  await p.waitForFunction(() => document.querySelectorAll("#n-list article").length === 1, null, T);
  eq(await focusedInfo(p), `ghost nedit|${NOW}-app-1`, "else the previous Edit");
  await cardOf(p, `${NOW}-app-1`).locator(".nedit").click();
  await p.evaluate(() => { window.__nfail.remove = "unavailable"; });
  await cardOf(p, `${NOW}-app-1`).locator(".ndel").click();
  await p.waitForFunction(() => document.querySelector("#n-list .nstatus")?.textContent, null, T);
  eq(await cardOf(p, `${NOW}-app-1`).locator(".nstatus").innerText(), "Not deleted. Check the connection and try again.", "the message in the card");
  eq([await cardIds(p), await alertText(p)], [[`${NOW}-app-1`], ""], "the card stays, the alert is empty");
  await p.evaluate(() => { window.__nfail.remove = "internal"; });
  await cardOf(p, `${NOW}-app-1`).locator(".ndel").click();
  await p.waitForFunction(() => /Try again later/.test(document.querySelector("#n-list .nstatus")?.textContent ?? ""), null, T);
  eq(await cardOf(p, `${NOW}-app-1`).locator(".nstatus").innerText(), "Not deleted. Try again later.", "another cause");
  await p.evaluate(() => { window.__nfail.remove = null; });
  await cardOf(p, `${NOW}-app-1`).locator(".ndel").click();
  await p.waitForFunction(() => document.querySelectorAll("#n-list article").length === 0, null, T);
  eq(await p.evaluate(() => document.activeElement?.id), "n-tab-add", "no card is left: the focus goes to the chip Add");
  eq(await p.locator("#n-empty").isVisible(), true, "the empty line is back");
  await context.close();
});
await check("N8", "an empty note says what is missing; the text limit is 5000 characters with a message at the field; nothing is stored", async () => {
  const { p, context } = await view({ routes: [route(NOW, 1)] });
  await ready(p);
  await chipAdd(p).click();
  await saveBtn(p).click();
  eq(await status(p), "Add text first.", "message");
  eq(await p.locator("#n-status").evaluate((s) => s.className), "err", "error style");
  eq(Object.keys(await ndb(p)).length, 0, "nothing stored");
  await fillAdd(p, "a".repeat(5001));
  eq(await p.locator("#n-textmsg").innerText(), "The text is too long: 5001 of 5000 characters.", "the message at the field");
  await saveBtn(p).click();
  eq(await status(p), "The text is too long: 5001 of 5000 characters.", "and at the button");
  eq(Object.keys(await ndb(p)).length, 0, "nothing stored for 5001");
  await fillAdd(p, "a".repeat(5000));
  eq(await p.locator("#n-textmsg").innerText(), "", "the message goes away");
  await saveBtn(p).click();
  await added(p);
  const n = await nstored(p, `${NOW}-app-1`);
  eq(n.id, `${NOW}-app-1`, "first");
  await context.close();
});
await check("N9", "a failed add shows its message at the button, in the view at 375 px, with the alert empty; the input stays; nothing is stored later; the next press works; a failed save in a card shows in the card", async () => {
  const { p, context } = await view({ notes: [note(NOW, 1, { text: "x" })], height: 520 });
  await ready(p);
  await fillAdd(p, "Typed");
  await p.evaluate(() => { window.__nfail.add = "unavailable"; document.getElementById("n-save").scrollIntoView({ block: "end", behavior: "instant" }); }); // the button at the bottom edge: the message grows the line
  await saveBtn(p).click();
  await p.waitForFunction(() => /Not saved/.test(document.querySelector("#n-status")?.textContent ?? ""), null, T);
  eq(await status(p), "Not saved. Check the connection and try again.", "a lost connection");
  eq(await p.locator("#n-status").evaluate((s) => s.className), "err", "error style");
  eq(await inViewSoon(p, "#n-status"), true, "the message is in the view");
  eq(await alertText(p), "", "the alert is empty");
  eq(await p.locator("#n-text").inputValue(), "Typed", "the input stays");
  await shot(p, "training-notes-failed-light.png");
  await p.evaluate(() => { window.__nfail.add = "internal"; });
  await saveBtn(p).click();
  await p.waitForFunction(() => /later/.test(document.querySelector("#n-status")?.textContent ?? ""), null, T);
  eq(await status(p), "Not saved. Try again later.", "another cause");
  eq(Object.keys(await ndb(p)).length, 1, "nothing stored");
  await p.evaluate(() => { window.__nfail.add = null; });
  await saveBtn(p).click();
  await added(p);
  eq(Object.keys(await ndb(p)).length, 2, "the next press works, once");
  await cardOf(p, `${NOW}-app-1`).locator(".nedit").click();
  await p.evaluate(() => { window.__nfail.change = "unavailable"; });
  await cardOf(p, `${NOW}-app-1`).locator(".nsave").click();
  await p.waitForFunction(() => /Not saved/.test(document.querySelector("#n-list .nstatus")?.textContent ?? ""), null, T);
  eq(await cardOf(p, `${NOW}-app-1`).locator(".nstatus").innerText(), "Not saved. Check the connection and try again.", "in the card");
  eq(await inViewSoon(p, `#n-list article[data-id="${NOW}-app-1"] .nstatus`), true, "in the view");
  eq(await cardOf(p, `${NOW}-app-1`).getAttribute("data-state"), "open", "the card stays open");
  await context.close();
});
await check("N10", "two fast presses store one note and the button keeps the focus; the other buttons do nothing while a run goes; a value typed with no input event counts; a step to another date keeps the guard", async () => {
  const { p, context } = await view({ notes: [note(NOW, 1, { text: "x" }), note(NOW, 2, { text: "y" })] });
  await ready(p);
  await fillAdd(p, "Fast");
  await cardOf(p, `${NOW}-app-2`).locator(".nedit").click(); // card 2 is open, so that its Delete shows
  await p.evaluate(() => { window.__nhold.add = true; });
  await saveBtn(p).focus();
  await saveBtn(p).click(); await saveBtn(p).click({ force: true });
  eq((await ncalls(p, "add")).length, 1, "one add call");
  eq(await saveBtn(p).getAttribute("aria-disabled"), "true", "guarded");
  eq(await p.evaluate(() => document.activeElement?.id), "n-save", "the button keeps the focus");
  await cardOf(p, `${NOW}-app-1`).locator(".nedit").click({ force: true });
  eq(await states(p), ["collapsed", "open"], "Edit does nothing while the add runs");
  await cardOf(p, `${NOW}-app-2`).locator(".ndel").click({ force: true });
  await p.waitForTimeout(200); // a guard that failed would call the store within this time
  eq([(await ncalls(p, "remove")).length, await cardIds(p)], [0, [`${NOW}-app-1`, `${NOW}-app-2`]], "Delete does nothing while the add runs: no call, the card stays");
  await p.evaluate(() => { window.__nhold.add = false; window.__nsettle("add"); });
  await added(p);
  eq(Object.keys(await ndb(p)).length, 3, "one note stored");
  eq([(await ncalls(p, "remove")).length, Object.keys(await ndb(p)).includes(`${NOW}-app-2`)], [0, true], "the guarded Delete never reached the store, not even after the add ended");
  // a value set with no input event
  await chipAdd(p).click();
  await p.evaluate(() => { document.getElementById("n-text").value = "Direct"; });
  await saveBtn(p).click();
  await p.waitForFunction(() => Object.keys(window.__ndb).length === 4, null, T);
  eq((await nstored(p, `${NOW}-app-4`)).text, "Direct", "typed with no input event: add");
  await cardOf(p, `${NOW}-app-1`).locator(".nedit").click();
  await p.evaluate(() => { document.querySelector('#n-list article[data-id$="app-1"] textarea').value = "Direct save"; });
  await cardOf(p, `${NOW}-app-1`).locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].text === "Direct save", null, T);
  // a step during a save: the guard belongs to the date of the run; the other date works, and the date of the run shows again after the save
  await fillAdd(p, "Slow");
  await p.evaluate(() => { window.__nhold.add = true; });
  await saveBtn(p).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "ready");
  eq(await saveBtn(p).getAttribute("aria-disabled"), null, "another date: no guard");
  await fillAdd(p, "Other date");
  await saveBtn(p).click();
  eq((await ncalls(p, "add")).map((c) => c[0]), [NOW, NOW, NOW, D2], "the other date runs by itself");
  await p.getByRole("button", { name: "Next day" }).click();
  await settled(p, "loading");
  eq(await p.evaluate(() => window.__ncalls.filter((c) => c.type === "read" && c.date === window.__now).length), 1, "no read of the date while its save runs");
  await p.evaluate(() => { window.__nhold.add = false; window.__nsettle("add"); });
  await ready(p);
  eq((await p.locator("#n-list .ntext").allInnerTexts()).filter((t) => t === "Slow").length, 1, "the slow note shows once");
  await context.close();
});
await check("N30", "a pick in the date input of the date bar shows the notes of the picked date, reads them and reports it as the Track date; a later date shows the line", async () => {
  const { p, context } = await view({ notes: [note(D2, 1, { text: "Picked" })] });
  await ready(p);
  eq(await cardIds(p), [], "no card on the current date");
  const input = p.getByLabel("Choose a date", { exact: true });
  await input.fill(D2);
  await ready(p);
  eq([await cardIds(p), await p.locator(".daynav .datetext").innerText()], [[`${D2}-app-1`], "Mon 21 Dec 2026"], "the notes of the picked date");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "date", "the focus stays on the date control");
  eq(await p.evaluate(() => window.__state.date), D2, "the Track date follows the pick");
  await input.fill("2026-12-23");
  await settled(p, "none");
  eq(await p.locator("#n-form").count(), 0, "a later date has no form");
  eq(await p.evaluate(() => window.__state.date), "2026-12-23", "the later date is the Track date");
  await context.close();
});
await check("N31", "the chip Add: at the start it is unpressed and no card shows; a press shows the card and keeps the focus on the chip; a second press hides it and keeps the typed text; the choice stays across a step; a new show of the view starts unpressed", async () => {
  const { p, context } = await view();
  await ready(p);
  eq([await chipAdd(p).getAttribute("aria-pressed"), await addShown(p)], ["false", false], "the start");
  await chipAdd(p).click();
  eq([await chipAdd(p).getAttribute("aria-pressed"), await addShown(p), await p.evaluate(() => document.activeElement?.id)], ["true", true, "n-tab-add"], "a press shows the card; the focus stays on the chip");
  eq(await chipAdd(p).evaluate((b) => { const r = b.getBoundingClientRect(); return r.height >= 44 && getComputedStyle(b).borderRadius !== "0px"; }), true, "a pill, 44 px high");
  await p.locator("#n-text").fill("Typed");
  await chipAdd(p).click();
  eq([await chipAdd(p).getAttribute("aria-pressed"), await addShown(p)], ["false", false], "a second press hides the card");
  await chipAdd(p).click();
  eq([await p.locator("#n-text").inputValue(), await form(p).locator(".s-unsaved").innerText()], ["Typed", "Not saved yet."], "the text stays; the line shows when the card opens");
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "ready");
  eq([await chipAdd(p).getAttribute("aria-pressed"), await addShown(p)], ["true", true], "the choice stays across a step");
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  eq([await chipAdd(p).getAttribute("aria-pressed"), await addShown(p)], ["false", false], "a new show starts unpressed");
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("N11", "a failed read shows the line in the alert and in place of the cards without the alert role; a late read of an older date shows nothing; a read waits for the save of its date", async () => {
  const { p, context } = await view({ notes: [note(NOW, 1, { text: "x" })] });
  await ready(p);
  await p.evaluate(() => { window.__nfail.read = "unavailable"; });
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "failed");
  const line = "The training notes of this day did not load. Try again later.";
  eq(await alertText(p), line, "alert");
  eq([await p.locator("#n-readfail").innerText(), await p.locator("#n-readfail").getAttribute("role")], [line, null], "the line, no alert role");
  eq([await p.locator("#n-form").count(), await p.locator("#n-list").count()], [0, 0], "no cards, no form");
  await p.evaluate(() => { window.__nfail.read = null; });
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq(await alertText(p), "", "the alert goes with the next date");
  // a failed read of the routes is a failed read
  await p.evaluate(() => { window.__rfail.read = "unavailable"; });
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "failed");
  eq(await alertText(p), line, "a failed read of the routes");
  await p.evaluate(() => { window.__rfail.read = null; });
  await p.getByRole("button", { name: "Today" }).click();
  await ready(p);
  // a late read of an older date: hold the notes of the 21st, go to the 22nd, then settle
  await p.evaluate(() => { window.__nhold.read = true; });
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.evaluate(() => { window.__nfail.read = "unavailable"; });
  await p.getByRole("button", { name: "Next day" }).click();
  await p.evaluate(() => { window.__nhold.read = false; window.__nfail.read = null; window.__nsettle("read"); });
  await p.waitForFunction(() => window.__ncalls.every((c) => c.done), null, T);
  eq(await p.locator(".datetext").innerText(), "Tue 22 Dec 2026", "the date");
  eq(await alertText(p), "", "a late failed read of an older date writes no alert");
  await context.close();
  const w = await view({ notes: [] });
  await ready(w.p);
  await w.p.evaluate(() => { window.__nhold.add = true; });
  await fillAdd(w.p, "A");
  await saveBtn(w.p).click();
  await w.p.getByRole("button", { name: "Previous day" }).click();
  await w.p.getByRole("button", { name: "Today" }).click();
  await w.p.waitForTimeout(150);
  eq(await ncalls(w.p, "read"), [[NOW, null], [D2, null]], "the read of the date waits for the save");
  await w.p.evaluate(() => { window.__nhold.add = false; window.__nsettle("add"); });
  await w.p.waitForFunction(() => document.querySelectorAll("#n-list article").length === 1, null, T);
  await w.context.close();
});
await check("N12", "input stays by date: after a step, after leaving the view, after a render; Not saved yet.; a restored change compares against its start; a deleted note drops its input; a good save clears it", async () => {
  const notes = [note(NOW, 1, { text: "Note text C", tags: ["TEST-001"], chips: ["warmup"] })];
  const { p, context } = await view({ notes, routes: [route(NOW, 1)] });
  await ready(p);
  await fillAdd(p, "Draft add");
  const c = cardOf(p, `${NOW}-app-1`);
  await c.locator(".nedit").click();
  await c.locator("textarea").fill("Draft card");
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "ready");
  eq(await form(p).locator(".s-unsaved").textContent(), "", "another date: a clean form");
  await p.getByRole("button", { name: "Next day" }).click();
  await settled(p, "ready");
  eq([await p.locator("#n-text").inputValue(), await form(p).locator(".s-unsaved").textContent()], ["Draft add", "Not saved yet."], "the add form after a step");
  eq([await c.getAttribute("data-state"), await c.locator("textarea").inputValue(), await c.locator(".s-unsaved").innerText()], ["open", "Draft card", "Not saved yet."], "the card after a step");
  // leave the view and come back
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  eq([await p.locator("#n-text").inputValue(), await c.locator("textarea").inputValue()], ["Draft add", "Draft card"], "after leaving the view");
  // a render that comes from another read: the same nodes
  const same = await p.evaluate(() => { const a = window.__inst; window.__show(); return a === window.__inst; });
  eq(same, true, "the same instance");
  // another device changed the tags meanwhile: the climber's save of the text keeps what they did not touch
  await p.evaluate(() => { window.__ndb[`${window.__now}-app-1`].chips = ["ex"]; window.__ndb[`${window.__now}-app-1`].tags = ["TEST-003"]; });
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  const c2 = cardOf(p, `${NOW}-app-1`);
  eq(await c2.locator("textarea").inputValue(), "Draft card", "the restored text");
  await c2.locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].text === "Draft card", null, T);
  const s = await nstored(p, `${NOW}-app-1`);
  eq([s.chips, s.text, s.tags], [["ex"], "Draft card", ["TEST-003"]], "the fields that the other device changed stay: the restored change compares against its own start");
  eq([await c2.getAttribute("data-state"), await p.evaluate(() => window.__drafts.get(window.__now)?.cards.size ?? 0)], ["collapsed", 0], "a good save clears the input of the card");
  // a good add clears the add input
  await chipAdd(p).click();
  await saveBtn(p).click();
  await added(p);
  eq(await p.evaluate(() => window.__drafts.size), 0, "a good add clears the input");
  // a note that another device deleted drops its input, and a change of it stores nothing
  await cardOf(p, `${NOW}-app-1`).locator(".nedit").click();
  await cardOf(p, `${NOW}-app-1`).locator("textarea").fill("lost?");
  await p.evaluate(() => { delete window.__ndb[`${window.__now}-app-1`]; });
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "ready");
  await p.getByRole("button", { name: "Next day" }).click();
  await settled(p, "ready");
  eq([await cardIds(p), await p.evaluate(() => window.__drafts.size)], [[`${NOW}-app-2`], 0], "the input of a deleted note is dropped");
  await context.close();
  const g = await view({ notes: [note(NOW, 1, { text: "Gone soon" })] });
  await ready(g.p);
  await cardOf(g.p, `${NOW}-app-1`).locator(".nedit").click();
  await g.p.evaluate(() => { delete window.__ndb[`${window.__now}-app-1`]; });
  await cardOf(g.p, `${NOW}-app-1`).locator("textarea").fill("changed");
  await cardOf(g.p, `${NOW}-app-1`).locator(".nsave").click();
  await g.p.waitForFunction(() => /no longer exists/.test(document.querySelector("#n-list .nstatus")?.textContent ?? ""), null, T);
  eq([await cardOf(g.p, `${NOW}-app-1`).locator(".nstatus").innerText(), Object.keys(await ndb(g.p)).length], ["Not saved. This note no longer exists.", 0], "a change of a deleted note stores nothing");
  await g.context.close();
});
await check("N13", "a save that fails after the climber stepped away shows in the alert with the date and the words training note, also in the next view; the input stays", async () => {
  const { p, context } = await view();
  await ready(p);
  await fillAdd(p, "Slow");
  await p.evaluate(() => { window.__nhold.add = true; });
  await saveBtn(p).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "ready");
  await p.evaluate(() => { window.__nhold.add = false; window.__nfail.add = "internal"; window.__nsettle("add"); });
  await p.waitForFunction(() => document.querySelector("#app .n-alert")?.textContent, null, T);
  eq(await alertText(p), "Tue 22 Dec 2026, training note: Not saved. Try again later.", "the alert");
  eq(await p.evaluate(() => window.__drafts.get(window.__now)?.add?.text), "Slow", "the input stays");
  await p.evaluate(() => { window.__nfail.add = null; });
  await p.getByRole("button", { name: "Today" }).click();
  await ready(p);
  eq(await alertText(p), "", "the next date clears the alert");
  await context.close();
  const l = await view();
  await ready(l.p);
  await fillAdd(l.p, "Gone");
  await l.p.evaluate(() => { window.__nhold.add = true; window.__nfail.add = "unavailable"; });
  await saveBtn(l.p).click();
  await l.p.evaluate(() => { window.__leave(); window.__nhold.add = false; window.__nsettle("add"); });
  await l.p.waitForTimeout(100);
  await l.p.evaluate(() => { window.__nfail.add = null; window.__show(); });
  await l.p.waitForFunction(() => document.querySelector("#app .n-alert")?.textContent, null, T);
  eq(await alertText(l.p), "Tue 22 Dec 2026, training note: Not saved. Check the connection and try again.", "in the next view");
  await l.context.close();
});
await check("N14", "a stored note that the app never writes shows what can be read, never undefined, one console error each; the other notes and the form work; a change keeps the unreadable value", async () => {
  const bad = { ...note(NOW, 1), text: 5, chips: ["kayak", "ex"], tags: ["TEST-001", 7], routes: "r", created: `${NOW}T08:00:00.000Z` };
  delete bad.skill;
  const { p, context } = await view({ notes: [bad, note(NOW, 2, { text: "Fine" })] });
  await ready(p);
  eq(await cardIds(p), [`${NOW}-app-1`, `${NOW}-app-2`], "both show");
  eq(await cardOf(p, `${NOW}-app-1`).locator(".ntag").allInnerTexts(), ["Skill A"], "what can be read");
  eq((await p.locator("#app").innerText()).includes("undefined"), false, "no undefined");
  await cardOf(p, `${NOW}-app-1`).locator(".nedit").click();
  await cardOf(p, `${NOW}-app-1`).locator("textarea").fill("Fixed");
  await cardOf(p, `${NOW}-app-1`).locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].text === "Fixed", null, T);
  eq((await nstored(p, `${NOW}-app-1`)).chips, ["kayak", "ex"], "the unreadable value stays as stored");
  await fillAdd(p, "Works");
  await saveBtn(p).click();
  await added(p);
  await context.close();
});
for (const width of [375, 360, 320]) for (const scheme of ["light", "dark"]) {
  await check("N18", `at ${width} px, ${scheme}: no horizontal scroll, controls at least 44 px, every control inside its card, controls with names`, async () => {
    const notes = [
      note(NOW, 1, { text: "A long text for a note that wraps over several lines in the card ".repeat(4), tags: ["TEST-001", "TEST-104", "TEST-002", "ZZZ-LONG-TAG-9"], routes: [`${NOW}-app-1`, `${NOW}-app-2`], chips: ["warmup", "ex"] }),
      note(NOW, 2, { text: "Short" }), note(NOW, 3, { tags: ["TEST-003"], routes: [`${NOW}-app-3`] }),
    ];
    const routes = [route(NOW, 1, { name: "A very long name for a route that wraps ".repeat(3), wall: "Wall F", colour_chip: "mint", repeat: true }), route(NOW, 2, { result: "go", rope: "lead", grade: "5c" }), route(NOW, 3, { kind: "boulder", rope: null, result: null, grade: "4" })];
    const { p, context } = await view({ width, notes, routes, opts: { colorScheme: scheme } });
    await ready(p);
    await chipAdd(p).click();
    await cardOf(p, `${NOW}-app-1`).locator(".nedit").click();
    eq(await overflow(p), 0, "overflow");
    const small = await p.evaluate(() => [...document.querySelectorAll("#app .notes button, #app .notes textarea, #app .notes label.rchk")].filter((e) => e.getBoundingClientRect().height < 44 && e.offsetParent !== null).map((e) => e.tagName + ":" + (e.textContent || e.id).slice(0, 12)));
    eq(small, [], "controls under 44 px");
    const narrow = await p.evaluate(() => [...document.querySelectorAll("#app .notes button")].filter((e) => e.getBoundingClientRect().width < 44).map((e) => e.textContent.slice(0, 8)));
    eq(narrow, [], "buttons under 44 px wide");
    const outside = await p.evaluate(() => {
      const bad = [];
      for (const card of document.querySelectorAll("#n-list article, #n-form")) {
        const r = card.getBoundingClientRect(), cs = getComputedStyle(card);
        const left = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
        for (const e of card.querySelectorAll("button:not(.nedit), input, textarea, .chips, label.rchk")) { const b = e.getBoundingClientRect(); if (b.width > 0 && (b.left < left - 0.5 || b.right > right + 0.5)) bad.push(`${e.tagName}:${(e.textContent || e.id).slice(0, 10)}`); }
      }
      return bad;
    });
    eq(outside, [], "controls outside the content box of a card");
    const editOut = await p.evaluate(() => [...document.querySelectorAll("#n-list .nedit")].filter((e) => { const b = e.getBoundingClientRect(), c = e.closest("article").getBoundingClientRect(); return b.left < c.left || b.right > c.right || b.top < c.top; }).length);
    eq(editOut, 0, "Edit outside its card");
    const unnamed = await p.evaluate(() => [...document.querySelectorAll("#app .notes input, #app .notes textarea, #app .notes button")].filter((e) => !(e.textContent.trim() || e.labels?.length || e.getAttribute("aria-label"))).length);
    eq(unnamed, 0, "controls without a name");
    const dark = await p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; });
    eq(dark, scheme === "dark", "dark tokens");
    if (width === 375) await shot(p, `training-notes-cards-${scheme}.png`);
    if (width === 320 && scheme === "light") await shot(p, "training-notes-320-light.png");
    await context.close();
  });
}
await check("N21", "the automatic note shows with a manual one, with the title and the mark Automatic and no chips at note level; its editor holds the Text box only; Save keeps tags, routes and chips; Delete removes it", async () => {
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", tags: ["TEST-003", "TEST-104"], routes: [`${NOW}-8a1`], chips: ["warmup", "ex"], created: `${NOW}T08:00:00.000Z` });
  const manual = note(NOW, 1, { text: "Mine", created: `${NOW}T09:00:00.000Z` });
  const { p, context } = await view({ notes: [manual, auto], routes: [route(NOW, 1, { id: `${NOW}-8a1`, source: "8a.nu" })] });
  await ready(p);
  eq(await cardIds(p), [auto.id, manual.id], "both cards, in the order of created");
  const c = cardOf(p, auto.id);
  eq(await c.locator("h3").innerText(), "Training note", "title");
  eq([await c.locator(".ntags .ntag").count(), await c.locator(".ntags .nchip").count(), await c.locator(".ntags .mark").allInnerTexts()], [0, 0, ["Automatic"]], "the mark only at note level");
  eq(await cardOf(p, manual.id).locator(".mark").count(), 0, "a manual note has no mark");
  await shot(p, "auto-notes-375-cards.png");
  await c.locator(".nedit").click();
  eq(await c.locator("textarea").count(), 1, "the Text box");
  eq(await c.locator('[role="group"], .nroutepick').count(), 0, "no group of routes, approach, skills or drills");
  eq(await c.locator("button").allInnerTexts(), ["Save", "Cancel", "Delete"], "buttons");
  await c.locator("textarea").fill("Feet were quiet");
  await c.locator(".nsave").click();
  await p.waitForFunction((id) => document.querySelector(`article[data-id="${id}"]`)?.dataset.state === "collapsed", auto.id, T);
  eq(await nstored(p, auto.id), { ...auto, text: "Feet were quiet" }, "only the text changed");
  eq(await c.locator(".ntext").innerText(), "Feet were quiet", "text on the card");
  await c.locator(".nedit").click();
  await c.locator(".ndel").click();
  await p.waitForFunction((id) => !document.querySelector(`article[data-id="${id}"]`), auto.id, T);
  eq(await nstored(p, auto.id), null, "deleted");
  await context.close();
});
const MAPS = {
  m8a: { walls: {}, colours: {}, gyms: {}, crag_slugs: {} }, mtl: { colours: {}, gyms: {} },
  exercises: { "drill a": { drills: ["TEST-101"] }, "drill d": { drills: ["TEST-104"] }, fast: { drills: [] } },
  commentTags: { CL: { field: "lead_confidence", min: 1, max: 5 } },
};
const rdb = (p) => p.evaluate(() => structuredClone(window.__rdb));
await check("N24", "Rebuild notes is an icon button right of the heading Training notes, in its row; a press re-parses the routes, rebuilds the one automatic note with every route, keeps its text, brings back a deleted one, patches the routes, says Rebuilt.; a failure says so and leaves the cards; a later date has none", async () => {
  const r1 = route(NOW, 1, { id: `${NOW}-8a1`, source: "8a.nu", comment: "Warmup: drill a\nCL:3", drills: [] });
  const r2 = route(NOW, 2, { id: `${NOW}-8a2`, source: "8a.nu", comment: "Ex: drill d", drills: ["TEST-104"] });
  const r3 = route(NOW, 3, { id: `${NOW}-8a3`, source: "8a.nu", comment: null });
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", text: "Mine", tags: ["TEST-001", "TEST-102"], routes: [r2.id], chips: ["ex"], created: `${NOW}T08:00:00.000Z` });
  const old = note(NOW, 2, { id: `${NOW}-auto-TEST-002`, skill: "TEST-002", origin: "auto", tags: ["TEST-002"], routes: [r2.id], chips: ["ex"], created: `${NOW}T08:01:00.000Z` });
  const { p, context } = await view({ maps: MAPS, notes: [auto, old, note(NOW, 1, { text: "Manual", created: `${NOW}T09:00:00.000Z` })], routes: [r1, r2, r3] });
  await ready(p);
  const btn = p.getByRole("button", { name: "Rebuild notes", exact: true });
  eq(await btn.evaluate((b) => [b.textContent, b.getAttribute("title"), b.getAttribute("aria-label"), b.closest(".nhead")?.firstElementChild?.tagName, b.previousElementSibling?.textContent]), ["\u21bb", "Rebuild notes", "Rebuild notes", "H2", "Training notes"], "icon, name, title, the row of the heading");
  eq(await p.evaluate(() => { const b = document.querySelector("#n-rebuild").getBoundingClientRect(), h = document.querySelector(".nhead h2"), r = document.createRange(); r.selectNodeContents(h); const t = r.getBoundingClientRect(); return [b.left >= t.right, Math.abs((b.top + b.bottom) / 2 - (t.top + t.bottom) / 2) < 12]; }), [true, true], "right of the heading text, on its row");
  const box = await btn.boundingBox();
  if (box.height < 44 || box.width < 44) throw new Error(`Rebuild is ${box.width} x ${box.height} px`);
  await shot(p, "auto-notes-375-rebuild.png");
  await p.evaluate(() => { window.__nfail.merge = "unavailable"; });
  await btn.click();
  await p.waitForFunction(() => /Not rebuilt/.test(document.getElementById("n-rebuild-status")?.textContent ?? ""), null, T);
  eq(await p.locator("#n-rebuild-status").innerText(), "Not rebuilt. Check the connection and try again.", "failure");
  eq((await nstored(p, auto.id)).routes, [r2.id], "the card stays as it was");
  await p.evaluate(() => { window.__nfail.merge = null; });
  await btn.click();
  await p.waitForFunction(() => document.getElementById("n-rebuild-status")?.textContent === "Rebuilt.", null, T);
  const a = await nstored(p, auto.id);
  eq([a.text, a.created, a.skill, a.tags, a.routes, a.chips], ["Mine", auto.created, null, ["TEST-001", "TEST-003", "TEST-101", "TEST-104"], [r1.id, r2.id, r3.id], ["warmup", "ex"]], "the note: every route, new parse, text kept");
  eq(await nstored(p, old.id), null, "an automatic note with another id and no text goes");
  eq(await nstored(p, `${NOW}-app-1`).then((x) => x.text), "Manual", "the manual note stays");
  const rs = await rdb(p);
  eq([rs[r1.id].drills, rs[r1.id].tags, await p.evaluate(() => window.__rchanged)], [["TEST-101"], { lead_confidence: 3 }, [r1.id]], "the route that differed changed, the others did not");
  eq((await cardIds(p)).includes(old.id), false, "the removed note has no card");
  eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "no horizontal scroll");
  await p.evaluate((id) => { delete window.__ndb[id]; }, auto.id);
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  await btn.click();
  await p.waitForFunction(() => document.getElementById("n-rebuild-status")?.textContent === "Rebuilt.", null, T);
  eq([(await nstored(p, auto.id)).text, (await nstored(p, auto.id)).routes], ["", [r1.id, r2.id, r3.id]], "a deleted note comes back");
  await context.close();
  const later = await view({ maps: MAPS, now: NOW, date: "2026-12-25" });
  await later.p.waitForFunction(() => document.querySelector("#app .notes")?.dataset.state === "none", null, T);
  eq(await later.p.getByRole("button", { name: "Rebuild notes" }).count(), 0, "a later date has none");
  await later.context.close();
});
await check("N25", "the route lines of the automatic note show no raw comment; a manual note card shows none", async () => {
  const r1 = route(NOW, 1, { id: `${NOW}-8a1`, source: "8a.nu", comment: "Warmup: drill a\nCL:3" }), r2 = route(NOW, 2, { id: `${NOW}-8a2`, source: "8a.nu" });
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", routes: [r1.id, r2.id], chips: ["warmup"] });
  const manual = note(NOW, 1, { routes: [r1.id], created: `${NOW}T11:00:00.000Z` });
  const { p, context } = await view({ notes: [auto, manual], routes: [r1, r2] });
  await ready(p);
  const lines = cardOf(p, auto.id).locator(".nroutes li");
  eq(await lines.count(), 2, "two route lines");
  eq([await lines.nth(0).locator(".rcomment").count(), await lines.nth(0).innerText().then((t) => /drill a/.test(t))], [0, false], "no raw comment");
  eq(await lines.nth(1).locator(".rcomment").count(), 0, "no comment, no line");
  eq(await cardOf(p, manual.id).locator(".rcomment").count(), 0, "a manual card shows none");
  await context.close();
});
const lineCard = async (opts = {}) => {
  const rs = [
    route(NOW, 1, { id: `${NOW}-8a1`, source: "8a.nu", name: "Route 2001", wall: "Wall G", colour: "red", comment: "Warmup: drill a CL:3", drills: ["TEST-101"] }),
    route(NOW, 2, { id: `${NOW}-8a2`, source: "8a.nu", grade: "6b", rope: "lead", result: "redpoint", name: "Edges", wall: "Wall F", comment: "Ex: drill a, drill d\nCL:4 FFL:2", drills: ["TEST-101", "TEST-104"] }),
    route(NOW, 3, { id: `${NOW}-8a3`, source: "8a.nu", grade: "6c", result: "go", name: "Third", wall: "Wall F", comment: "slippery start" }),
    route(NOW, 4, { id: `${NOW}-8a4`, source: "8a.nu", grade: "5c", rope: "lead", result: "onsight", wall: "Wall F" }),
  ];
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", text: "Good session.", tags: ["TEST-001", "TEST-003", "TEST-101", "TEST-104"], routes: rs.map((r) => r.id), chips: ["warmup", "ex"] });
  const v = await view({ maps: MAPS, notes: [auto], routes: rs, ...opts });
  await ready(v.p);
  return { ...v, auto, rs };
};
await check("N26", "a route line of the automatic note: the approach mark right-aligned on line 1, name and wall on line 2, the skill chips (solid) and the drill chips (dashed) on line 3, no line 4; no approach, no mark; no drill, no line 3", async () => {
  const { p, context, auto } = await lineCard();
  const li = (n) => cardOf(p, auto.id).locator(`.nroutes li[data-id="${NOW}-8a${n}"]`);
  eq(await li(1).locator(".rl1 .rtitle").innerText(), "6a+ top-rope", "line 1");
  eq(await li(1).locator(".rl1 .appr").innerText(), "Warmup", "the approach is on line 1");
  eq(await li(2).locator(".rl1 .appr").innerText(), "Ex", "Ex");
  eq([await li(3).locator(".appr").count(), await li(4).locator(".appr").count()], [0, 0], "no approach, no mark");
  eq(await li(2).locator(".rl2").innerText(), "Edges · Wall F", "line 2");
  eq([await li(1).locator(".rchips .ntag:not(.drill)").allInnerTexts(), await li(1).locator(".rchips .ntag.drill").allInnerTexts()], [["Skill A"], ["Drill A"]], "line 3 of route 1");
  eq([await li(2).locator(".rchips .ntag:not(.drill)").allInnerTexts(), await li(2).locator(".rchips .ntag.drill").allInnerTexts()], [["Skill A", "Skill C"], ["Drill A", "Drill D"]], "line 3 of route 2: skills, then drills, in catalog order");
  eq([await li(3).locator(".rchips").count(), await li(4).locator(".rchips").count()], [0, 0], "no drill, no line 3");
  eq(await li(2).locator(".rcomment").count(), 0, "no raw comment");
  eq(await li(1).evaluate((e) => [...e.querySelector(".routetext").children].map((c) => c.className.split(" ")[0])), ["rl1", "rl2", "rchips"], "the order of the lines");
  eq([await li(1).locator(".rchips .ntag:not(.drill)").evaluate((e) => getComputedStyle(e).borderTopStyle), await li(1).locator(".rchips .ntag.drill").evaluate((e) => getComputedStyle(e).borderTopStyle)], ["solid", "dashed"], "skill solid, drill dashed");
  const right = await li(1).evaluate((e) => { const m = e.querySelector(".appr").getBoundingClientRect(), r = e.querySelector(".rl1").getBoundingClientRect(); return r.right - m.right; });
  if (right > 2) throw new Error(`the mark is ${right} px from the right end`);
  eq(await cardOf(p, auto.id).locator(".ntags .ntag, .ntags .nchip").count(), 0, "no chip at note level");
  eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "no horizontal scroll");
  await shot(p, "auto-notes-r3-375-light.png");
  eq(p.errors, [], "console errors");
  await context.close();
  const d = await lineCard({ opts: { colorScheme: "dark" } });
  eq(await d.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "dark: no horizontal scroll");
  await shot(d.p, "auto-notes-r3-375-dark.png");
  await d.context.close();
});
await check("N28", "a route line of the automatic note shows the note as line 4 below the chips, in the text colour, two lines at most, the full text as title, and the scores FFL and CL right-aligned under the approach mark; a drill comment shows its Note: line", async () => {
  const rs = [
    route(NOW, 1, { id: `${NOW}-8a1`, source: "8a.nu", name: "Edges", wall: "Wall F", comment: "Warmup: drill a\nNote: wet holds", drills: ["TEST-101"], tags: { lead_confidence: 3, fall_fear: 2 } }),
    route(NOW, 2, { id: `${NOW}-8a2`, source: "8a.nu", comment: "slippery start, the crimp on the left is wet in the morning and the last move is a long reach for the sloper and then some more words" }),
    route(NOW, 3, { id: `${NOW}-8a3`, source: "8a.nu", tags: { lead_confidence: 4 } }),
  ];
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", routes: rs.map((r) => r.id), chips: ["warmup"] });
  const { p, context } = await view({ maps: MAPS, notes: [auto], routes: rs });
  await ready(p);
  const li = (n) => cardOf(p, auto.id).locator(`.nroutes li[data-id="${NOW}-8a${n}"]`);
  eq(await li(1).evaluate((e) => [...e.querySelector(".routetext").children].map((c) => c.className.split(" ")[0])), ["rl1", "rrow", "rchips", "rnote"], "line 4 comes after the chips");
  eq(await li(1).locator(".rrow .rl2").innerText(), "Edges \u00b7 Wall F", "line 2 keeps its text");
  eq(await li(1).locator(".rscores .mark").allInnerTexts(), ["FFL 2", "CL 3"], "FFL, then CL");
  eq(await li(1).locator(".rnote").innerText(), "wet holds", "the note holds no chip");
  eq([await li(1).getByRole("img", { name: "confidence lead 3" }).count(), await li(1).getByRole("img", { name: "fall fear lead 2" }).count()], [1, 1], "accessible names");
  const right = await li(1).evaluate((e) => { const m = e.querySelector(".appr").getBoundingClientRect(), s = e.querySelector(".rscores").getBoundingClientRect(), l1 = e.querySelector(".rl1").getBoundingClientRect(); return [Math.abs(m.right - s.right), s.top >= l1.bottom - 0.5]; });
  eq([right[0] <= 2, right[1]], [true, true], "the chips are right-aligned under the approach mark");
  eq(await li(1).locator(".rnote").getAttribute("title"), "wet holds", "title");
  eq(await li(2).locator(".rnote").getAttribute("title") !== null, true, "plain comment: title");
  eq(await li(2).locator(".rnote").evaluate((e) => { const cs = getComputedStyle(e); return Math.round(e.getBoundingClientRect().height / parseFloat(cs.lineHeight === "normal" ? parseFloat(cs.fontSize) * 1.2 : cs.lineHeight)) <= 2; }), true, "two lines at most");
  eq(await li(2).locator(".rnote").evaluate((e) => getComputedStyle(e).color === getComputedStyle(document.body).color), true, "the text colour");
  eq([await li(3).locator(".rscores .mark").allInnerTexts(), await li(3).locator(".rnote").count()], [["CL 4"], 0], "chips only");
  eq(await cardOf(p, auto.id).locator(".rcomment").count(), 0, "no raw comment");
  eq(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0, "no horizontal scroll");
  await shot(p, "auto-notes-note-375-light.png");
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("N29", "a route line of the automatic note without a note and without a score has no line 4 and keeps its layout", async () => {
  const rs = [route(NOW, 1, { id: `${NOW}-8a1`, source: "8a.nu", comment: "Warmup: drill a", drills: ["TEST-101"], tags: { lead_confidence: 6 } }), route(NOW, 2, { id: `${NOW}-8a2`, source: "8a.nu", comment: "CL:3" }), route(NOW, 3, { id: `${NOW}-8a3`, source: "8a.nu" })];
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", routes: rs.map((r) => r.id), chips: ["warmup"] });
  const { p, context } = await view({ maps: MAPS, notes: [auto], routes: rs });
  await ready(p);
  for (const n of [1, 2, 3]) eq(await cardOf(p, auto.id).locator(`.nroutes li[data-id="${NOW}-8a${n}"] .rnote`).count(), 0, `no line 4 on ${n}`);
  eq(await cardOf(p, auto.id).locator(`.nroutes li[data-id="${NOW}-8a1"]`).evaluate((e) => [...e.querySelector(".routetext").children].map((c) => c.className.split(" ")[0])), ["rl1", "rchips"], "line 3 stays, no line 4");
  await context.close();
});
await check("N27", "a manual note stored with tags, routes and chips shows them and its editor holds the Text box only; Save keeps them", async () => {
  const n = note(NOW, 1, { text: "Old", tags: ["TEST-001", "TEST-104"], routes: [`${NOW}-app-1`], chips: ["ex"] });
  const { p, context } = await view({ notes: [n], routes: [route(NOW, 1)] });
  await ready(p);
  const c = cardOf(p, n.id);
  eq([await c.locator(".ntag").allInnerTexts(), await c.locator(".nchip").allInnerTexts(), await c.locator(".nroutes li").count()], [["Skill A", "Drill D"], ["Ex"], 1], "the stored values show");
  await c.locator(".nedit").click();
  eq(await c.locator("textarea").count(), 1, "the editor holds the Text box");
  eq([await pressedTags(c), await pressed(c, "Approach")], [["Skill A", "Drill D"], ["Ex"]], "N34: the stored tags and approaches are pressed");
  await c.locator("textarea").fill("New");
  await c.locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].text === "New", null, T);
  eq(await nstored(p, n.id), { ...n, text: "New" }, "tags, routes and chips stay");
  await context.close();
});
// N32 to N36: the skills, drills and approaches of a manual note.
await check("N32", "the add card shows the toggle chips of every skill with its drills on the row under it, in catalog order, skill solid and drill dashed, and the approaches Warmup and Ex; none is pressed", async () => {
  const { p, context } = await view();
  await ready(p);
  await chipAdd(p).click();
  const f = form(p);
  eq(await blocks(f), [[["Skill A"], ["Drill A", "Drill B"]], [["Skill B"], ["Drill B"]], [["Skill C"], ["Drill C", "Drill D"]], [["Drill E"]]], "the chips by skill; a drill that no skill lists comes last");
  eq(await f.locator(".tggroup button").evaluateAll((l) => l.every((b) => b.classList.contains("toggle") && b.getAttribute("aria-pressed") === "false")), true, "toggle chips, none pressed");
  eq(await f.locator(".tggroup").getAttribute("role"), "group", "a group");
  eq(await f.locator(".tggroup").getAttribute("aria-label"), "Skills and drills", "its name");
  const outline = await f.locator(".tggroup button").evaluateAll((l) => l.map((b) => [b.textContent, getComputedStyle(b).outlineStyle]));
  eq(outline.filter(([t]) => /^Skill/.test(t)).map((x) => x[1]), ["solid", "solid", "solid"], "skill chips: solid outline");
  eq(outline.filter(([t]) => /^Drill/.test(t)).map((x) => x[1]), ["dashed", "dashed", "dashed", "dashed", "dashed", "dashed"], "drill chips: dashed outline");
  eq(await group(f, "Approach").getByRole("button").allInnerTexts(), ["Warmup", "Ex"], "the approaches in order");
  eq(await f.locator(".nroutepick").count(), 0, "no route input");
  eq(await f.locator(".tggroup button, [aria-label=Approach] button").evaluateAll((l) => l.every((b) => b.getBoundingClientRect().height >= 44)), true, "chips at least 44 px high");
  eq(await overflow(p), 0, "no horizontal scroll");
  await shot(p, "training-notes-add-tags-light.png");
  eq(p.errors, [], "console errors");
  await context.close();
  const d = await view({ opts: { colorScheme: "dark" } });
  await ready(d.p);
  await chipAdd(d.p).click();
  eq(await overflow(d.p), 0, "dark: no horizontal scroll");
  await shot(d.p, "training-notes-add-tags-dark.png");
  await d.context.close();
});
await check("N33", "Save stores the pressed tags (skills first, each in catalog order) and chips (warmup, ex), whatever the order of the presses; a tag alone is saved, an approach alone is not", async () => {
  const { p, context } = await view();
  await ready(p);
  await chipAdd(p).click();
  await chip(form(p), "Approach", "Ex").click();
  await saveBtn(p).click();
  eq(await status(p), "Add text first.", "an approach alone is no content");
  eq(Object.keys(await ndb(p)), [], "nothing stored");
  for (const id of ["TEST-104", "TEST-003", "TEST-101"]) await tagChip(form(p), id).click();
  await chip(form(p), "Approach", "Warmup").click();
  eq(await form(p).locator(".s-unsaved").textContent(), "Not saved yet.", "the form says so");
  await saveBtn(p).click();
  await p.waitForFunction(() => Object.keys(window.__ndb).length === 1, null, T);
  const r = await nstored(p, `${NOW}-app-1`);
  eq([r.text, r.tags, r.chips, r.routes, r.origin, r.skill], ["", ["TEST-003", "TEST-101", "TEST-104"], ["warmup", "ex"], [], "app", null], "the record");
  eq([await pressedTags(form(p)), await pressed(form(p), "Approach")], [[], []], "the form is at its start");
  eq(await cardOf(p, r.id).locator(".ntag").allInnerTexts(), ["Skill C", "Drill A", "Drill D"], "the card shows the tags");
  await context.close();
});
await check("N33", "the pressed chips stay when the add card hides and opens again", async () => {
  const { p, context } = await view();
  await ready(p);
  await chipAdd(p).click();
  await tagChip(form(p), "TEST-002").click();
  await chip(form(p), "Approach", "Ex").click();
  await chipAdd(p).click();
  await chipAdd(p).click();
  eq([await pressedTags(form(p)), await pressed(form(p), "Approach"), await form(p).locator(".s-unsaved").textContent()], [["Skill B"], ["Ex"], "Not saved yet."], "kept");
  await context.close();
});
await check("N34", "the editor of a manual note presets its tags and approaches; a change saves in record order, keeps the routes and a tag that the catalog lacks; Cancel keeps the note", async () => {
  const n = note(NOW, 1, { text: "Old", tags: ["TEST-001", "TEST-104", "ZZZ-9"], routes: [`${NOW}-app-1`], chips: ["ex"] });
  const { p, context } = await view({ notes: [n], routes: [route(NOW, 1)] });
  await ready(p);
  const c = cardOf(p, n.id);
  await c.locator(".nedit").click();
  eq(await c.locator(".field > .lab, .field > label").allInnerTexts(), ["Text", "Skills and drills", "Approach"], "the same groups as the add card");
  eq([await pressedTags(c), await pressed(c, "Approach"), await c.locator(".s-unsaved").textContent()], [["Skill A", "Drill D"], ["Ex"], ""], "preset from the note");
  await tagChip(c, "TEST-002").click();
  await tagChip(c, "TEST-104").click();
  await chip(c, "Approach", "Warmup").click();
  eq(await c.locator(".s-unsaved").textContent(), "Not saved yet.", "a chip is a change");
  await c.locator(".ncancel").click();
  eq([await nstored(p, n.id), await c.getAttribute("data-state")], [n, "collapsed"], "Cancel keeps the note");
  await c.locator(".nedit").click();
  eq([await pressedTags(c), await pressed(c, "Approach")], [["Skill A", "Drill D"], ["Ex"]], "the editor starts from the stored note again");
  await tagChip(c, "TEST-103").click();
  await tagChip(c, "TEST-002").click();
  await tagChip(c, "TEST-104").click();
  await chip(c, "Approach", "Warmup").click();
  await c.locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].chips.length === 2, null, T);
  eq(await nstored(p, n.id), { ...n, tags: ["TEST-001", "TEST-002", "TEST-103", "ZZZ-9"], chips: ["warmup", "ex"] }, "tags in record order, the unknown tag and the route stay");
  eq(await c.locator(".ntag").allInnerTexts(), ["Skill A", "Skill B", "Drill C", "ZZZ-9"], "the card shows them");
  eq(await focusedInfo(p), `ghost nedit|${n.id}`, "the focus is on Edit");
  await context.close();
});
await check("N34", "a manual note with a tag and no text saves; with no text, no tag and no route it does not", async () => {
  const n = note(NOW, 1, { text: "Old", tags: ["TEST-001"] });
  const { p, context } = await view({ notes: [n] });
  await ready(p);
  const c = cardOf(p, n.id);
  await c.locator(".nedit").click();
  await c.locator("textarea").fill("");
  await c.locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].text === "", null, T);
  eq((await nstored(p, n.id)).tags, ["TEST-001"], "saved with a tag and no text");
  await c.locator(".nedit").click();
  await tagChip(c, "TEST-001").click();
  await c.locator(".nsave").click();
  eq(await c.locator(".nstatus").innerText(), "Add text first.", "no content");
  await context.close();
});
await check("N35", "the editor of an automatic note holds the Text box only", async () => {
  const auto = note(NOW, 1, { id: `${NOW}-auto`, origin: "auto", tags: ["TEST-001"], chips: ["ex"] });
  const { p, context } = await view({ notes: [auto] });
  await ready(p);
  const c = cardOf(p, auto.id);
  await c.locator(".nedit").click();
  eq([await c.locator("textarea").count(), await c.locator("button.toggle, .tggroup, [role=group]").count()], [1, 0], "the Text box, no chip");
  await context.close();
});
await check("N36", "a drill chip and a skill chip are independent: each toggles only itself", async () => {
  const { p, context } = await view();
  await ready(p);
  await chipAdd(p).click();
  const f = form(p);
  await tagChip(f, "TEST-101").click();
  eq(await pressedTags(f), ["Drill A"], "a drill alone");
  await tagChip(f, "TEST-001").click();
  eq(await pressedTags(f), ["Skill A", "Drill A"], "its skill, then both");
  await tagChip(f, "TEST-101").click();
  eq(await pressedTags(f), ["Skill A"], "the drill off, the skill stays");
  await tagChip(f, "TEST-001").click();
  eq(await pressedTags(f), [], "none");
  await tagChip(f, "TEST-102").click();
  eq(await f.locator('button[data-tag="TEST-102"][aria-pressed="true"]').count(), 2, "a drill that two skills list shows pressed in both rows");
  await context.close();
});
await check("N37", "a note that would hold more than 16 tags is not saved: the message stands in the status line, the input stays, nothing is stored; the message goes at the next change", async () => {
  const unknown = Array.from({ length: 9 }, (_, i) => `ZZ-${i + 1}`);
  const n = note(NOW, 1, { text: "Old", tags: unknown });
  const { p, context } = await view({ notes: [n] });
  await ready(p);
  const c = cardOf(p, n.id);
  await c.locator(".nedit").click();
  const ids = ["TEST-001", "TEST-002", "TEST-003", "TEST-101", "TEST-102", "TEST-103", "TEST-104", "TEST-105"];
  for (const id of ids) await tagChip(c, id).click();
  await c.locator(".nsave").click();
  eq(await c.locator(".nstatus").innerText(), "A note holds at most 16 skills and drills. Release one first.", "the message");
  eq(await c.locator(".nstatus").getAttribute("class"), "nstatus err", "the error style");
  eq([await ncalls(p, "change"), await nstored(p, n.id), (await pressedTags(c)).length, await c.getAttribute("data-state")], [[], n, 8, "open"], "nothing sent, nothing stored, the input stays");
  await tagChip(c, "TEST-105").click();
  eq(await c.locator(".nstatus").innerText(), "", "the message goes at the next change");
  await c.locator(".nsave").click();
  await p.waitForFunction(() => window.__ndb[`${window.__now}-app-1`].tags.length === 16, null, T);
  await context.close();
  const add = await view({ notes: [] });
  await ready(add.p);
  await chipAdd(add.p).click();
  for (const id of ids) await tagChip(form(add.p), id).click();
  await saveBtn(add.p).click();
  eq(await status(add.p), "", "8 tags save on the add card");
  await add.context.close();
});
await browser.close();
process.exit(failed ? 1 : 0);
