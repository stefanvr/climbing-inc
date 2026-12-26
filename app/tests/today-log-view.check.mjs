// Drives T9 (announcement), T10 (half-typed value), T16 and T17 to T26 and T29 (scenarios/track/) on a fixture page:
// the Today view function of src/today-view.ts with a fake day store that the check controls, rendered with the
// stylesheet of the app, without sign-in and without the emulators. Every date is fixed: NOW is the current date of
// the page, and no check reads the real clock. Set TODAY_SHOTS to a folder to write screenshots (375 px).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
import { fixtureCatalog, fixturePlan } from "./lib/plan-fixture.mjs";

// P1 (architecture.md): the checks run on the plan fixture, with generic items (fixtures/plan/), not on the content data.
const real = fixturePlan();
const cat = fixtureCatalog();
const SHOTS = process.env.TODAY_SHOTS;
const NOW = "2026-12-25"; // a Friday with an exercise of seconds, an edge and a weight
const T = { timeout: 5000 };

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "today-log-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("today-view.ts", "TodayView", "tv");
const keepJs = await bundle("keep-focus.ts", "KeepFocus", "kf");
const routesJs = await bundle("routes.ts", "Routes", "rt");
const logJs = await bundle("today-log.ts", "TodayLog", "tl");

const browser = await launchOffline(chromium);
// A page as the app has it. The fake store keeps the days in `__db`, records every call in `__calls`, and settles a call
// at once unless the check holds it (`__hold`) or makes it fail (`__fail`, an error code).
const view = async ({ plan = real, db = {}, now = NOW, date = null, opts = {}, catalog = cat, width = 375, noStore = false } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 740 }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="bar"></div><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, routesJs, logJs]) await p.addScriptTag({ path: f });
  await p.evaluate(([pl, c, n, d, store0, dt]) => {
    const mk = (t, a) => Object.assign(document.createElement(t), a);
    const { GROUPS } = window.Routes;
    const track = GROUPS.find((g) => g.id === "track");
    const main = mk("div", { className: "row main" });
    for (const g of GROUPS) main.append(mk("a", { href: "#" + g.id, textContent: g.label, className: g === track ? "in-group" : "" }));
    const sub = mk("div", { className: "row sub" });
    for (const v of track.views) { const a = mk("a", { href: "#" + v.id, textContent: v.label }); if (v.id === "today") a.setAttribute("aria-current", "page"); sub.append(a); }
    const nav = mk("nav", { className: "top" });
    nav.append(main, sub);
    document.getElementById("bar").append(nav);
    window.__db = structuredClone(d);
    window.__calls = [];
    window.__hold = { read: false, save: false, range: false };
    window.__fail = { read: null, save: null, range: false };
    const settle = (c) => {
      if (c.type === "read") { if (window.__fail.read) c.rej(Object.assign(new Error("read failed"), { code: window.__fail.read })); else c.res(structuredClone(window.__db[c.date] ?? null)); return; }
      if (window.__fail.save) { c.rej(Object.assign(new Error("save failed"), { code: window.__fail.save })); return; }
      // As the real store does: the change applies to the item that the server holds now.
      const day = window.__db[c.date] ?? (window.__db[c.date] = { date: c.date, items: {} });
      c.item = c.change(structuredClone(day.items[c.key] ?? null));
      day.items[c.key] = structuredClone(c.item);
      c.res(structuredClone(c.item));
    };
    window.__settle = (type) => { for (const c of window.__calls.filter((x) => x.type === type && !x.done)) { c.done = true; settle(c); } };
    const call = (type, date, key, change) => new Promise((res, rej) => {
      const c = { type, date, key, change, res, rej, done: false };
      if (change) c.item = change(structuredClone(window.__db[date]?.items[key] ?? null)); // a preview until the save settles
      window.__calls.push(c);
      if (!window.__hold[type]) { c.done = true; settle(c); }
    });
    // The order of saves and reads lives in the store, as in main.ts (orderedStore).
    window.__store = store0 ? null : window.TodayLog.orderedStore({ readRange: (from, to) => new Promise((res, rej) => {
      // T64: one read of the window; `__hold.range` keeps it open and `__fail.range` makes it fail.
      const c = { type: "range", from, to, done: false, res, rej };
      window.__calls.push(c);
      const go = () => { c.done = true; if (window.__fail.range) rej(new Error("range failed")); else res(Object.values(structuredClone(window.__db)).filter((d) => d.date >= from && d.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1))); };
      c.go = go;
      if (!window.__hold.range) go();
    }), read: (date) => call("read", date), save: (date, key, change) => call("save", date, key, change) });
    window.__now = n;
    window.__state = { date: dt };
    window.__inst = null;
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Today" });
      window.__inst = window.TodayView.showToday(window.__inst, { plan: pl, cat: c, date: window.__state.date ?? window.__now, now: window.__now, store: window.__store, onDate: (x) => { window.__state.date = x; } });
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...window.__inst.kids]);
    };
    window.__show();
  }, [plan, catalog, now, db, noStore, date]);
  return { p, context };
};
const ready = (p) => p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "ready", null, T);
const state = (p) => p.locator(".daynav").getAttribute("data-log");
const dateText = (p) => p.locator(".daynav .datetext").innerText();
const calls = (p, type) => p.evaluate((t) => window.__calls.filter((c) => c.type === t).map((c) => [c.date, c.key ?? null, c.item ?? null]), type);
const saved = (p) => calls(p, "save");
const stored = (p, date = NOW) => p.evaluate((d) => window.__db[d] ?? null, date);
const waitSaves = (p, n) => p.waitForFunction((k) => window.__calls.filter((c) => c.type === "save" && c.done).length >= k, n, T);
const row = (p, key) => p.locator(`#app li[data-key="${key}"]`);
const FB = "exercise:set-a:exercise-b", PLANK = "habit:habit-b", ONE = "habit:habit-a", SQ = "habit:habit-c";
const field = (p, key, id) => row(p, key).locator(`input.val[data-field="${id}"]`);
const folded = (p, key) => row(p, key).getByRole("button", { name: /^Values of / });
const alertText = (p) => p.locator("#app .t-alert").innerText();
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `today-log-${name}.png`), fullPage: true }); } };
const typeIn = async (loc, text) => { await loc.fill(text); await loc.press("Enter"); };

await check("T17", "every row has a checkbox named after its row, except No activity; two micro rows have two ticks; Test has one", async () => {
  const { p, context } = await view({ now: "2027-01-29", date: "2027-01-29" });
  await ready(p);
  eq(await p.locator("#app li[data-key]").evaluateAll((ls) => ls.map((l) => l.dataset.key)), ["activity:test", ONE, PLANK, SQ, "exercise:set-c:exercise-e", "exercise:set-c:exercise-f", "exercise:set-d:exercise-j"], "keys");
  eq(await p.getByRole("checkbox").count(), 7, "7 ticks");
  for (const n of ["Test", "Exercise H", "Exercise E", "Exercise F", "Exercise J"]) await p.getByRole("checkbox", { name: n }).first().waitFor(T);
  await context.close();
  const n = await view({ now: "2026-12-21", date: "2026-12-21" }); // Monday: no activity
  await ready(n.p);
  eq(await n.p.locator("#app > ul.ticks").first().locator("input").count(), 0, "no tick on No activity");
  eq(await n.p.locator("#app > ul.ticks").first().innerText(), "No activity", "text");
  await n.context.close();
});
await check("T17", "a later date shows its plan only: no checkbox, no field, no read, also with a stored day record", async () => {
  const { p, context } = await view({ db: { "2026-12-26": { date: "2026-12-26", items: { [PLANK]: { done: true, exercise: "exercise-h", values: [] } } } } });
  await ready(p);
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await dateText(p), "Sat 26 Dec 2026", "date");
  eq(await state(p), "none", "state");
  eq(await p.locator("#app input:not([type=date]), #app select, #app textarea").count(), 0, "no control");
  eq((await calls(p, "read")).map((c) => c[0]), [NOW], "only the current date was read");
  eq(await p.locator("#app li").count() > 3, true, "the plan shows");
  await p.getByRole("button", { name: "Today", exact: true }).click();
  await ready(p);
  eq(await p.getByRole("checkbox").count(), 4, "ticks again on today");
  await context.close();
});
await check("T21", "an earlier date has ticks and fields, as today has", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await dateText(p), "Thu 24 Dec 2026", "date");
  eq(await p.getByRole("checkbox").count() > 0 && await p.locator("input.val").count() > 0, true, "controls");
  await context.close();
});

await check("T18", "a tick saves at once, only that item; no save button; unticking keeps the values", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await waitSaves(p, 1);
  eq(await saved(p), [[NOW, PLANK, { done: true, exercise: "exercise-h", values: [] }]], "the save");
  await folded(p, PLANK).click();
  await field(p, PLANK, "seconds:1:-").fill("30");
  await field(p, PLANK, "seconds:1:-").press("Enter");
  await waitSaves(p, 2);
  eq((await saved(p))[1][2], { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] }, "value save");
  await p.getByRole("checkbox", { name: "Exercise H" }).uncheck();
  await waitSaves(p, 3);
  eq(await field(p, PLANK, "seconds:1:-").inputValue(), "30", "field keeps its text");
  eq(await p.locator("#app button:not(.choice):not(.fold):not(.t-info)").allTextContents(), ["‹", "›", "Today", "Add activity", "Add habit", "Add micro exercise"], "no save button; only the add buttons");
  await context.close();
});
await check("T18", "a value does not tick its item; emptying the field keeps the tick and drops the value; a change on blur saves", async () => {
  const { p, context } = await view();
  await ready(p);
  await field(p, PLANK, "seconds:1:-").fill("25");
  await p.mouse.click(2, 2); /* the page margin: the hidden view title takes no click (L3) */ // the field loses the focus: a change
  await waitSaves(p, 1);
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "not ticked by the value");
  eq((await stored(p)).items[PLANK], { done: false, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 25 }] }, "the value is stored, unticked");
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await waitSaves(p, 2);
  await row(p, PLANK).getByRole("button", { name: "Values of Exercise H" }).click();
  await field(p, PLANK, "seconds:1:-").fill("");
  await field(p, PLANK, "seconds:1:-").press("Enter");
  await waitSaves(p, 3);
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), true, "still ticked");
  await context.close();
});
await check("T18", "a stored day shows its ticks and values", async () => {
  const db = { [NOW]: { date: NOW, items: { [PLANK]: { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 31.5 }] } } } };
  const { p, context } = await view({ db });
  await ready(p);
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), true, "tick");
  eq(await field(p, PLANK, "seconds:1:-").inputValue(), "31.5", "value");
  eq(await p.getByRole("checkbox", { name: "Exercise I" }).isChecked(), false, "another item");
  await context.close();
});

await check("T19", "fields per rep, per side, and none for an activity or an exercise without a unit", async () => {
  const { p, context } = await view({ now: "2027-01-06", date: "2027-01-06" });
  await ready(p);
  eq(await row(p, "activity:fitness").locator("input.val").count(), 0, "activity");
  eq(await row(p, ONE).locator("input.val").count(), 0, "no unit");
  eq(await row(p, ONE).locator("input[type=checkbox]").count(), 1, "tick only");
  eq(await row(p, "exercise:set-b:exercise-a").locator("input.val").evaluateAll((is) => is.map((i) => i.getAttribute("aria-label"))), ["Exercise A, rep 1 (seconds)", "Exercise A, rep 2 (seconds)", "Exercise A, rep 3 (seconds)"], "Exercise A");
  eq(await row(p, "exercise:set-c:exercise-f").locator(".side-label").allTextContents(), ["Left (s)", "Right (s)"], "visible side and unit labels");
  eq(await row(p, "exercise:set-b:exercise-a").locator(".side-label").allTextContents(), ["seconds"], "a line of reps names its unit before the fields");
  eq(await row(p, "habit:habit-b").locator(".unit").allTextContents(), ["s"], "one field: the unit after it");
  await context.close();
});
await check("T20", "an exercise with seconds, an edge and a weight: six seconds fields grouped by hand, one edge, one weight; empty without a planned value", async () => {
  const { p, context } = await view();
  await ready(p);
  const r = row(p, FB);
  eq(await r.locator(".vgroup").evaluateAll((gs) => gs.map((g) => [g.dataset.side, [...g.querySelectorAll("input")].map((i) => i.dataset.field)])), [
    ["left", ["seconds:1:left", "seconds:2:left", "seconds:3:left"]], ["right", ["seconds:1:right", "seconds:2:right", "seconds:3:right"]], ["whole", ["mm-edge:-:-", "kg:-:-"]]], "groups");
  eq(await r.locator("input.val").evaluateAll((is) => is.map((i) => i.value).join("")), "", "all start empty");
  await field(p, FB, "seconds:2:right").fill("7,5");
  await field(p, FB, "seconds:2:right").press("Enter");
  await field(p, FB, "kg:-:-").fill("10");
  await field(p, FB, "kg:-:-").press("Enter");
  await waitSaves(p, 2);
  eq((await stored(p)).items[FB], { done: false, exercise: "exercise-b", values: [{ unit: "seconds", rep: 2, side: "right", value: 7.5 }, { unit: "kg", rep: null, side: null, value: 10 }] }, "stored");
  await context.close();
});
await check("T20", "the edge and the weight start with the value of the dose, until the day holds a log of the item", async () => {
  const plan = structuredClone(real);
  plan.planning.activations.find((a) => a.id === "start-d").dose = { reps: 3, edge_mm: 20, kg: 10 };
  const a = await view({ plan });
  await ready(a.p);
  eq(await field(a.p, FB, "mm-edge:-:-").inputValue(), "20", "edge");
  eq(await field(a.p, FB, "kg:-:-").inputValue(), "10", "kg");
  eq(await a.p.locator("#app li", { hasText: "Exercise B" }).locator(".t-dose").innerText(), "3 reps, 20 mm edge, 10 kg per hand", "dose text");
  await a.p.getByRole("checkbox", { name: "Exercise B" }).check();
  await waitSaves(a.p, 1);
  eq((await saved(a.p))[0][2].values.map((v) => [v.unit, v.value]), [["mm-edge", 20], ["kg", 10]], "the tick keeps the planned values");
  await a.context.close();
  const b = await view({ plan, db: { [NOW]: { date: NOW, items: { [FB]: { done: true, exercise: "exercise-b", values: [{ unit: "kg", rep: null, side: null, value: 12 }] } } } } });
  await ready(b.p);
  eq([await field(b.p, FB, "mm-edge:-:-").inputValue(), await field(b.p, FB, "kg:-:-").inputValue()], ["", "12"], "a stored log wins over the dose");
  await b.context.close();
});

await check("T22", "a comma is a number; a bad text is not saved and the field says why; a fixed text saves", async () => {
  const { p, context } = await view();
  await ready(p);
  const f = field(p, PLANK, "seconds:1:-");
  await typeIn(f, "abc");
  eq(await f.getAttribute("aria-invalid"), "true", "invalid");
  eq(await row(p, PLANK).locator(".t-msg").innerText(), "Enter a number from 0 to 3600.", "message");
  eq(await saved(p), [], "nothing saved");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "no tick");
  eq(await f.inputValue(), "abc", "the text stays");
  await typeIn(f, "12,5");
  await waitSaves(p, 1);
  eq(await f.getAttribute("aria-invalid"), null, "valid again");
  eq(await row(p, PLANK).locator(".t-msg").count() === 0 || await row(p, PLANK).locator(".t-msg").innerText() === "", true, "message gone");
  eq((await saved(p))[0][2].values, [{ unit: "seconds", rep: 1, side: null, value: 12.5 }], "12.5");
  await context.close();
});

await check("T24", "an item with a log that the plan does not ask still shows, with its log and a note", async () => {
  const db = { "2026-12-22": { date: "2026-12-22", items: {
    "exercise:set-b:exercise-a": { done: true, exercise: "exercise-a", values: [{ unit: "seconds", rep: 1, side: null, value: 21 }] },
    "activity:fitness": { done: true, exercise: null, values: [] },
  } } };
  const { p, context } = await view({ db, now: "2026-12-22", date: "2026-12-22" });
  await ready(p);
  const r = row(p, "exercise:set-b:exercise-a");
  eq(await r.locator(".t-name").innerText(), "Exercise A", "title");
  eq(await r.locator(".t-note").allInnerTexts(), ["Set B", "Not in the plan on this date."], "notes");
  eq(await r.getByRole("checkbox").isChecked(), true, "tick");
  eq(await r.locator("input.val").inputValue(), "21", "value");
  eq(await p.locator("#app > h2").allTextContents(), ["Activity", "Habits", "Micro exercises"], "parts");
  await context.close();
});

await check("T25", "a failed tick goes back; the alert names a lost connection; a failed save writes nothing later", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await p.getByRole("checkbox", { name: "Exercise H" }).click(); // check() would refuse: the tick goes back at once
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq(await alertText(p), "Not saved. Check the connection and try again.", "alert");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "back to the stored state");
  eq(await stored(p), null, "nothing stored");
  await p.evaluate(() => { window.__fail.save = null; });
  await p.waitForTimeout(300);
  eq(await stored(p), null, "nothing lands later");
  await p.getByRole("checkbox", { name: "Exercise H" }).check(); // the climber tries again
  await waitSaves(p, 2);
  eq((await stored(p)).items[PLANK].done, true, "saved on the second try");
  eq(await alertText(p), "", "the alert is gone after a good save");
  await context.close();
});
await check("T25", "a failed value stays in its field, marked Not saved, and Enter tries again; another cause has its own text", async () => {
  const { p, context } = await view();
  await ready(p);
  const f = field(p, PLANK, "seconds:1:-");
  await p.evaluate(() => { window.__fail.save = "permission-denied"; });
  await typeIn(f, "30");
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq(await alertText(p), "Not saved. Try again later.", "alert");
  eq(await f.inputValue(), "30", "text stays");
  eq(await f.getAttribute("aria-invalid"), "true", "marked");
  eq(await row(p, PLANK).locator(".t-msg").innerText(), "Not saved", "visible mark");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "tick back");
  await p.evaluate(() => { window.__fail.save = null; });
  await f.press("Enter"); // same text, a retry
  await waitSaves(p, 2);
  eq((await stored(p)).items[PLANK], { done: false, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] }, "saved");
  eq(await f.getAttribute("aria-invalid"), null, "mark gone");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "not ticked by a value");
  await context.close();
});
await check("T25", "saves of one day run in order; a quick double tap ends in the state that the climber sees", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  const cb = p.getByRole("checkbox", { name: "Exercise H" });
  await cb.check();
  await cb.uncheck();
  await cb.check();
  eq(await cb.isChecked(), true, "shows ticked");
  eq((await saved(p)).map((c) => c[2].done), [true], "the next save waits for the first");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save").length === 3 && window.__calls.every((c) => c.done), null, T);
  eq((await saved(p)).map((c) => c[2].done), [true, false, true], "in order");
  eq((await stored(p)).items[PLANK].done, true, "ends ticked");
  eq(await cb.isChecked(), true, "still ticked");
  await context.close();
});

await check("T26", "while the day loads the planned rows show at once with disabled controls, and the layout does not move", async () => {
  const { p, context } = await view({ opts: {} , db: {} });
  // The first read settled at once in the helper, so hold the reads and show again.
  await p.evaluate(() => { window.__hold.read = true; window.__state.date = null; window.__inst = null; window.__show(); });
  eq(await state(p), "loading", "state");
  eq(await p.locator("#app li[data-key]").count() >= 4, true, "planned rows show");
  eq(await p.locator("#app input:not([type=date])").evaluateAll((is) => is.every((i) => i.disabled)), true, "disabled");
  const before = await p.locator("#app > ul.ticks").last().boundingBox();
  await p.evaluate(() => window.__settle("read"));
  await ready(p);
  const after = await p.locator("#app > ul.ticks").last().boundingBox();
  eq([before.y, before.height], [after.y, after.height], "no jump");
  eq(await p.locator("#app input:not([type=date])").evaluateAll((is) => is.some((i) => i.disabled)), false, "enabled");
  await context.close();
});
await check("T26", "a failed read shows an alert and no tick and no log field; the next date still reads", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__fail.read = "unavailable"; });
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "failed", null, T);
  eq(await alertText(p), "The log of this day did not load. Try again later.", "alert");
  eq(await p.locator("#app input:not([type=date])").count(), 0, "no control that logs");
  eq(await p.locator("#app li").count() > 3, true, "the plan shows");
  await p.evaluate(() => { window.__fail.read = null; });
  await p.getByRole("button", { name: "Today", exact: true }).click();
  await ready(p);
  eq(await alertText(p), "", "the alert is gone");
  eq(await p.getByRole("checkbox").count(), 4, "controls again");
  await context.close();
});
await check("T26", "a quick step over several dates never shows the log of another date", async () => {
  const mk = (d) => ({ date: d, items: { [PLANK]: { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: Number(d.slice(8)) }] } } });
  const { p, context } = await view({ db: { "2026-12-24": mk("2026-12-24"), "2026-12-23": mk("2026-12-23") } });
  await ready(p);
  await p.evaluate(() => { window.__hold.read = true; });
  await p.getByRole("button", { name: "Previous day" }).click(); // 24
  await p.getByRole("button", { name: "Previous day" }).click(); // 23
  eq(await dateText(p), "Wed 23 Dec 2026", "date");
  // The read of the 23rd ends first, then the late read of the 24th.
  await p.evaluate(() => { const rs = window.__calls.filter((c) => c.type === "read" && !c.done); rs.reverse().forEach((c) => { c.done = true; c.res(structuredClone(window.__db[c.date] ?? null)); }); });
  await ready(p);
  eq(await field(p, PLANK, "seconds:1:-").inputValue(), "23", "the log of the 23rd");
  eq(await dateText(p), "Wed 23 Dec 2026", "still the 23rd");
  await context.close();
});
await check("T26", "a step during a save keeps the save for its own date: a late failure names the date, and the other day is untouched", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "the 24th is not ticked");
  await p.evaluate(() => { window.__hold.save = false; window.__fail.save = "unavailable"; window.__settle("save"); });
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq(await alertText(p), "Fri 25 Dec 2026: Not saved. Check the connection and try again.", "alert with the date");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "the 24th stays unticked");
  await p.evaluate(() => { window.__fail.save = null; window.__hold.save = true; });
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await p.waitForFunction(() => window.__db["2026-12-24"], null, T);
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "a late good save does not tick the 25th");
  eq(await alertText(p), "", "no alert after a good late save");
  await context.close();
});

await check("T23", "a save applies its change to the item that the server holds: two devices that fill different reps do not overwrite each other", async () => {
  const { p, context } = await view();
  await ready(p);
  await field(p, FB, "seconds:1:left").fill("8");
  await field(p, FB, "seconds:1:left").press("Enter");
  await waitSaves(p, 1);
  // Another device fills rep 2 of the left hand; this page does not know.
  await p.evaluate((k) => { window.__db["2026-12-25"].items[k].values.push({ unit: "seconds", rep: 2, side: "left", value: 7 }); }, FB);
  await field(p, FB, "seconds:3:right").fill("6");
  await field(p, FB, "seconds:3:right").press("Enter");
  await waitSaves(p, 2);
  eq((await stored(p)).items[FB].values.map((v) => [v.unit, v.rep, v.side, v.value]), [["seconds", 1, "left", 8], ["seconds", 2, "left", 7], ["seconds", 3, "right", 6]], "both devices' reps");
  await p.evaluate((k) => { window.__db["2026-12-25"].items[k].done = false; }, FB); // another device unticks
  await field(p, FB, "kg:-:-").fill("10");
  await field(p, FB, "kg:-:-").press("Enter");
  await waitSaves(p, 3);
  eq((await stored(p)).items[FB].values.length, 4, "the value joins, nothing is lost");
  await context.close();
});

await check("T32", "a read waits for the saves of its date that still run, also after a step away and back; the fields stay disabled; no rep is lost", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await field(p, FB, "seconds:1:left").fill("8");
  await field(p, FB, "seconds:1:left").press("Enter");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await p.getByRole("button", { name: "Next day" }).click(); // back to the day with the slow save
  eq(await state(p), "loading", "the read waits");
  eq(await p.locator("#app input:not([type=date])").evaluateAll((is) => is.every((i) => i.disabled)), true, "disabled while it waits");
  eq((await calls(p, "read")).filter((c) => c[0] === NOW).length, 1, "no second read of the day yet");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await ready(p);
  eq(await field(p, FB, "seconds:1:left").inputValue(), "8", "rep 1 is there");
  await field(p, FB, "seconds:2:left").fill("7");
  await field(p, FB, "seconds:2:left").press("Enter");
  await waitSaves(p, 2);
  eq((await stored(p)).items[FB].values.map((v) => v.value), [8, 7], "rep 1 and rep 2");
  await context.close();
});
await check("T32", "a read also waits when the view is new (the climber left Today and came back); a failed save ends the wait", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await p.evaluate(() => { window.__state.date = null; window.__inst = null; window.__show(); }); // a new view, the same store
  eq(await state(p), "loading", "the read waits");
  await p.evaluate(() => { window.__hold.save = false; window.__fail.save = "unavailable"; window.__settle("save"); });
  await ready(p);
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "the failed save is not shown as stored");
  await context.close();
});

const SAVED_DAY = (items) => ({ [NOW]: { date: NOW, items } });
await check("T18", "a value typed, then a press on the tick (mouse on the box, mouse on the label, touch): the value is saved, the item ends ticked and closed; a later press unticks and opens", async () => {
  for (const how of ["box", "label", "touch"]) {
    const { p, context } = await view({ opts: how === "touch" ? { hasTouch: true } : {} });
    await ready(p);
    const f = field(p, PLANK, "seconds:1:-");
    await f.click();
    await p.keyboard.type("30");
    const target = how === "label" ? row(p, PLANK).locator(".t-name") : p.getByRole("checkbox", { name: "Exercise H" });
    if (how === "touch") await target.tap(); else await target.click();
    await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save").length >= 2 && window.__calls.every((c) => c.type !== "save" || c.done), null, T);
    await p.waitForTimeout(150);
    eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), true, `${how}: ticked`);
    eq((await stored(p)).items[PLANK], { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] }, `${how}: stored`);
    eq(await f.isVisible(), false, `${how}: the row is closed`);
    if (how === "touch") await p.getByRole("checkbox", { name: "Exercise H" }).tap(); else await p.getByRole("checkbox", { name: "Exercise H" }).click();
    await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save" && c.done).length >= 3, null, T);
    eq((await stored(p)).items[PLANK].done, false, `${how}: a separate press unticks`);
    eq((await stored(p)).items[PLANK].values.length, 1, `${how}: the value stays`);
    eq(await f.isVisible(), true, `${how}: an untick opens the row`);
    await context.close();
  }
});

await check("T58", "a tick closes the row (fields hidden, a fold arrow shown); the arrow opens it again and the item stays ticked; an untick opens it; the focus stays on the tick", async () => {
  const { p, context } = await view();
  await ready(p);
  const tick = p.getByRole("checkbox", { name: "Exercise H" });
  eq(await folded(p, PLANK).isVisible(), false, "an unticked row has no fold arrow");
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), true, "an unticked row is open");
  await tick.check();
  await waitSaves(p, 1);
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), false, "closed after the tick");
  eq(await folded(p, PLANK).isVisible(), true, "fold arrow");
  eq(await folded(p, PLANK).getAttribute("aria-expanded"), "false", "collapsed");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("type")), "checkbox", "focus stays on the tick");
  await folded(p, PLANK).click();
  eq(await folded(p, PLANK).getAttribute("aria-expanded"), "true", "expanded");
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), true, "open again");
  eq(await tick.isChecked(), true, "still ticked");
  await typeIn(field(p, PLANK, "seconds:1:-"), "30");
  await waitSaves(p, 2);
  eq(await tick.isChecked(), true, "ticked after a value");
  eq((await saved(p)).length, 2, "no save for the arrow");
  await folded(p, PLANK).click();
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), false, "the arrow closes it");
  await tick.uncheck();
  await waitSaves(p, 3);
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), true, "an untick opens the row");
  eq(await field(p, PLANK, "seconds:1:-").inputValue(), "30", "values stay");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("type")), "checkbox", "focus stays on the tick");
  await context.close();
});
await check("T58", "a row without value fields has a tick and no fold arrow", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.getByRole("checkbox", { name: "Exercise G" }).check();
  await waitSaves(p, 1);
  eq(await row(p, ONE).locator("button:not(.t-info)").count(), 0, "no button in the row");
  await context.close();
});
await check("T58", "ticked rows start closed on every show: a reload, another date, back to Today; unticked rows start open", async () => {
  const items = { [PLANK]: { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] }, [SQ]: { done: false, exercise: "exercise-i", values: [{ unit: "seconds", rep: 1, side: null, value: 12 }] } };
  const { p, context } = await view({ db: { [NOW]: { date: NOW, items }, "2026-12-24": { date: "2026-12-24", items: { [PLANK]: { done: true, exercise: "exercise-h", values: [] } } } } });
  await ready(p);
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), false, "ticked: closed");
  eq(await field(p, SQ, "seconds:1:-").isVisible(), true, "unticked: open");
  await folded(p, PLANK).click();
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), true, "opened by the arrow");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), false, "another date: closed");
  await p.getByRole("button", { name: "Today", exact: true }).click();
  await ready(p);
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), false, "back on the date: closed again");
  await context.close();
});
await check("T62", "on an earlier date a row with a stored value starts closed with its summary, ticked or not; a row with no stored value starts open; the arrow opens a row; on the current date an unticked row starts open", async () => {
  const E = "2026-12-24";
  const vals = (n) => [{ unit: "seconds", rep: 1, side: null, value: n }];
  const items = { [PLANK]: { done: false, exercise: "exercise-h", values: vals(30) }, [SQ]: { done: true, exercise: "exercise-i", values: vals(12) } };
  const { p, context } = await view({ db: { [E]: { date: E, items }, [NOW]: { date: NOW, items: { [PLANK]: items[PLANK] } } } });
  await ready(p);
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), true, "current date, unticked: open");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await p.evaluate(() => document.querySelector(".daynav .datetext")?.textContent.includes("24 Dec")), true, "on the earlier date");
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), false, "earlier, unticked with a value: closed");
  eq(await row(p, PLANK).locator(".t-sum").innerText(), "30 s", "summary of the unticked row");
  eq(await row(p, SQ).locator(".t-sum").innerText(), "12 s", "summary of the ticked row");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "still unticked");
  await folded(p, PLANK).click();
  eq(await field(p, PLANK, "seconds:1:-").isVisible(), true, "opened by the arrow");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "the arrow ticks nothing");
  await context.close();
  const none = await view({ db: { [E]: { date: E, items: {} } } });
  await ready(none.p);
  await none.p.getByRole("button", { name: "Previous day" }).click();
  await ready(none.p);
  eq(await field(none.p, PLANK, "seconds:1:-").isVisible(), true, "earlier, no stored value: open");
  await none.context.close();
});
await check("T59", "a closed ticked row shows its title and a summary of its values; an empty field is left out; the summary follows a change of a value", async () => {
  const fbValues = [...[[1, "left", 30], [2, "left", 30], [3, "left", 28], [1, "right", 30], [2, "right", 29], [3, "right", 27]].map(([rep, side, value]) => ({ unit: "seconds", rep, side, value })), { unit: "mm-edge", rep: null, side: null, value: 20 }, { unit: "kg", rep: null, side: null, value: 10 }];
  const plan = structuredClone(real);
  plan.planning.activations.find((a) => a.id === "start-d").dose = { reps: 3, edge_mm: 20, kg: 10 };
  const { p, context } = await view({ plan, db: { [NOW]: { date: NOW, items: { [FB]: { done: true, exercise: "exercise-b", values: fbValues }, [PLANK]: { done: true, exercise: "exercise-h", values: [] } } } } });
  await ready(p);
  const sum = (key) => row(p, key).locator(".t-sum");
  const dose = (key) => row(p, key).locator(".t-dose");
  const near = async (key) => { const a = await sum(key).boundingBox(), n = await row(p, key).locator(".t-name").boundingBox(); return a.x >= n.x - 1 && a.y < n.y + n.height + 40; };
  eq(await dose(FB).isVisible(), false, "closed with a summary: the dose is hidden");
  eq(await row(p, FB).locator("label.t-check .t-sum").count(), 1, "the summary stands in the dose's place, in the tick row");
  eq(await near(FB), true, "the summary sits at the title");
  eq(await row(p, FB).locator(".t-sum").evaluate((e) => e.getBoundingClientRect().height < 80), true, "the closed row stays short");
  eq(await sum(FB).innerText(), "Left 30, 30, 28 s \u00b7 Right 30, 29, 27 s \u00b7 20 mm \u00b7 10 kg", "summary");
  eq(await row(p, FB).locator(".t-name").innerText(), "Exercise B", "title");
  eq(await sum(PLANK).isVisible(), false, "no values: no summary");
  await folded(p, FB).click();
  eq(await sum(FB).isVisible(), false, "no summary while open");
  eq(await dose(FB).isVisible(), true, "the dose shows again while open");
  await typeIn(field(p, FB, "seconds:2:left"), "");
  await waitSaves(p, 1);
  await folded(p, FB).click();
  eq(await sum(FB).innerText(), "Left 30, 28 s \u00b7 Right 30, 29, 27 s \u00b7 20 mm \u00b7 10 kg", "an empty field is left out");
  eq(await dose(FB).isVisible(), false, "closed again: the dose is hidden");
  eq(await p.getByRole("checkbox", { name: "Exercise B" }).count(), 1, "the summary is no part of the tick name");
  eq(await p.getByRole("checkbox", { name: /Left 30/ }).count(), 0, "the tick name holds no summary text");
  await context.close();
});
await check("T59", "at 500 px and 800 px the title keeps its words whole and the summary stands right of it or below it, never over it", async () => {
  const fbValues = [...[[1, "left", 30], [2, "left", 30], [3, "left", 28], [1, "right", 30], [2, "right", 29], [3, "right", 27]].map(([rep, side, value]) => ({ unit: "seconds", rep, side, value })), { unit: "mm-edge", rep: null, side: null, value: 20 }, { unit: "kg", rep: null, side: null, value: 10 }];
  for (const width of [500, 800]) {
    const plan = structuredClone(real);
    plan.planning.activations.find((a) => a.id === "start-d").dose = { reps: 3, edge_mm: 20, kg: 10 };
    const { p, context } = await view({ width, plan, db: { [NOW]: { date: NOW, items: { [FB]: { done: true, exercise: "exercise-b", values: fbValues } } } } });
    await ready(p);
    const name = await row(p, FB).locator(".t-name").boundingBox(), sum = await row(p, FB).locator(".t-sum").boundingBox();
    const word = await row(p, FB).locator(".t-name").evaluate((e) => { const c = document.createElement("span"); c.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:" + getComputedStyle(e).font; c.textContent = e.textContent.split(/\s+/).sort((a, b) => b.length - a.length)[0]; document.body.append(c); const w = c.getBoundingClientRect().width; c.remove(); return w; });
    eq(name.width >= word - 1, true, `${width}: the title is ${name.width}px wide, its longest word ${word}px`);
    eq(sum.x >= name.x + name.width - 1 || sum.y >= name.y + name.height - 1, true, `${width}: the summary overlaps the title`);
    if (width === 500 || width === 800) await shot(p, `closed-${width}`);
    await context.close();
  }
});
await check("T58", "a closed and an opened ticked row at 375 px and 320 px: no sideways scroll, the arrow is 44 px, nothing is cut off", async () => {
  const fbValues = [...[[1, "left", 30], [2, "left", 30], [3, "left", 28], [1, "right", 30], [2, "right", 29], [3, "right", 27]].map(([rep, side, value]) => ({ unit: "seconds", rep, side, value })), { unit: "mm-edge", rep: null, side: null, value: 20 }, { unit: "kg", rep: null, side: null, value: 10 }];
  for (const width of [375, 320]) for (const scheme of ["light", "dark"]) {
    const plan = structuredClone(real);
    plan.planning.activations.find((a) => a.id === "start-d").dose = { reps: 3, edge_mm: 20, kg: 10 };
    const { p, context } = await view({ width, plan, opts: { colorScheme: scheme }, db: { [NOW]: { date: NOW, items: { [FB]: { done: true, exercise: "exercise-b", values: fbValues }, [PLANK]: { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] } } } } });
    await ready(p);
    eq(await overflow(p) <= 0, true, `${width} ${scheme} closed: no sideways scroll`);
    const box = await folded(p, FB).boundingBox();
    eq(box.width >= 44 && box.height >= 44, true, `${width}: the arrow is 44 px: ${JSON.stringify(box)}`);
    if (width === 375 && scheme === "light") await shot(p, "ticked-closed");
    await folded(p, FB).click();
    eq(await overflow(p) <= 0, true, `${width} ${scheme} open: no sideways scroll`);
    if (width === 375 && scheme === "light") { await p.waitForTimeout(300); await shot(p, "ticked-open"); }
    await context.close();
  }
});

await check("T25", "after a failed Enter, leaving the field does not save again; Enter again, or a changed text, does", async () => {
  const { p, context } = await view();
  await ready(p);
  const f = field(p, PLANK, "seconds:1:-");
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await f.click();
  await p.keyboard.type("30");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq((await saved(p)).length, 1, "one attempt");
  await p.mouse.click(2, 2); // the field loses the focus
  await p.waitForTimeout(250);
  eq((await saved(p)).length, 1, "no quiet second save on blur");
  await f.click();
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save").length === 2, null, T);
  await p.evaluate(() => { window.__fail.save = null; });
  await f.fill("31");
  await p.mouse.click(2, 2);
  await waitSaves(p, 1);
  eq((await stored(p)).items[PLANK].values[0].value, 31, "a changed text saves on blur");
  await context.close();
});

await check("T34", "a save that fails after the climber left Today and came back shows its alert with the date in the new view", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await p.evaluate(() => { window.__state.date = null; window.__inst = null; window.__show(); }); // left Today and came back
  eq(await state(p), "loading", "the new view waits for the save");
  await p.evaluate(() => { window.__hold.save = false; window.__fail.save = "unavailable"; window.__settle("save"); });
  await ready(p);
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq(await alertText(p), "Fri 25 Dec 2026: Not saved. Check the connection and try again.", "alert");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), false, "nothing stored");
  // A failure while no view is on the page is shown by the next view.
  await p.evaluate(() => { window.__fail.save = "unavailable"; window.__hold.save = true; });
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await p.evaluate(() => { document.getElementById("app").replaceChildren(); window.__inst = null; window.__hold.save = false; window.__settle("save"); });
  await p.waitForTimeout(100);
  await p.evaluate(() => { window.__fail.save = null; window.__show(); });
  await ready(p);
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq(await alertText(p), "Fri 25 Dec 2026: Not saved. Check the connection and try again.", "alert of the next view");
  await context.close();
});

await check("T35", "a stored item with missing or malformed values does not lock the day; unknown units stay stored and never show undefined; a console error says so", async () => {
  const db = SAVED_DAY({
    [PLANK]: { done: true, exercise: "exercise-h" },
    [ONE]: { done: true, exercise: null, values: "x" },
    [SQ]: { done: false, exercise: "exercise-i", values: [null, { unit: "parsecs", rep: 1, side: null, value: 3 }, { unit: "seconds", rep: 1, side: null, value: "high" }] },
    [FB]: { done: "yes", values: [{ unit: "seconds", rep: 1, side: "left", value: 8 }] },
  });
  const { p, context } = await view({ db });
  await ready(p);
  eq(await p.locator("#app input:not([type=date])").evaluateAll((is) => is.some((i) => i.disabled)), false, "controls enabled");
  const t = await p.locator("#app").evaluate((e) => e.innerText + [...e.querySelectorAll("[aria-label]")].map((x) => x.getAttribute("aria-label")).join(" "));
  if (t.includes("undefined")) throw new Error("the word undefined shows");
  if (!p.errors.length) throw new Error("no console error");
  eq(await p.getByRole("checkbox", { name: "Exercise H" }).isChecked(), true, "tick of an item without values");
  eq(await field(p, FB, "seconds:1:left").inputValue(), "8", "a good value of a malformed item shows");
  await p.getByRole("checkbox", { name: "Exercise I" }).check();
  await waitSaves(p, 1);
  eq((await stored(p)).items[SQ].values, [{ unit: "parsecs", rep: 1, side: null, value: 3 }], "the unknown unit stays, the bad entries are dropped");
  eq((await stored(p)).items[SQ].done, true, "ticked");
  await context.close();
});

await check("T33", "at 320 px the dose never starts left of the title; a line of reps names its unit in its label; two messages in a row stand on their own lines and name their field", async () => {
  const { p, context } = await view({ width: 320 });
  await ready(p);
  for (const key of [PLANK, FB, ONE]) {
    const r = row(p, key);
    if (!(await r.locator(".t-dose").count())) continue;
    const name = await r.locator(".t-name").boundingBox(), dose = await r.locator(".t-dose").boundingBox();
    if (dose.x < name.x - 1) throw new Error(`${key}: the dose starts at ${dose.x}px, the title at ${name.x}px`);
  }
  eq(await row(p, FB).locator(".side-label").allTextContents(), ["Left (s)", "Right (s)", "Edge", "Weight"], "labels");
  await field(p, FB, "seconds:1:left").fill("abc");
  await field(p, FB, "seconds:1:left").press("Enter");
  await field(p, FB, "kg:-:-").fill("900");
  await field(p, FB, "kg:-:-").press("Enter");
  eq(await row(p, FB).locator(".t-msg p").allInnerTexts(), ["Left, rep 1: Enter a number from 0 to 3600.", "Weight: Enter a number from 0 to 500."], "messages");
  await context.close();
});

await check("T26", "saves that wait in a queue land on their own date, also after a step to another date", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await p.getByRole("checkbox", { name: "Exercise H" }).check();
  await p.getByRole("checkbox", { name: "Exercise H" }).uncheck(); // the second save of the row waits behind the first
  await p.getByRole("checkbox", { name: "Exercise I" }).check();
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p).catch(() => {});
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await p.waitForFunction(() => window.__calls.filter((c) => c.type === "save").length === 3 && window.__calls.every((c) => c.done), null, T);
  eq(await calls(p, "save").then((cs) => cs.map((c) => c[0])), [NOW, NOW, NOW], "dates of the saves");
  eq(await p.evaluate(() => Object.keys(window.__db)), [NOW], "only the day of the saves exists");
  eq(Object.keys((await stored(p)).items).sort(), [PLANK, SQ].sort(), "both items");
  eq((await stored(p)).items[PLANK].done, false, "the second save of the row landed last");
  await context.close();
});
await check("T20", "left and right: the group, its label, the field names and the stored side agree", async () => {
  const { p, context } = await view();
  await ready(p);
  const groups = await row(p, FB).locator(".vgroup").evaluateAll((gs) => gs.filter((g) => g.dataset.side !== "whole").map((g) => ({ side: g.dataset.side, label: g.querySelector(".side-label").textContent, fields: [...g.querySelectorAll("input")].map((i) => [i.dataset.field, i.getAttribute("aria-label")]) })));
  eq(groups.map((g) => g.side), ["left", "right"], "order");
  for (const g of groups) {
    if (!g.label.toLowerCase().startsWith(g.side)) throw new Error(`label "${g.label}" in the ${g.side} group`);
    for (const [id, name] of g.fields) if (!id.endsWith(`:${g.side}`) || !name.includes(`, ${g.side}, `)) throw new Error(`${g.side}: ${id} ${name}`);
  }
  const leftGroup = row(p, FB).locator('.vgroup[data-side="left"]');
  await leftGroup.locator("input").nth(1).fill("7");
  await leftGroup.locator("input").nth(1).press("Enter");
  await waitSaves(p, 1);
  eq((await stored(p)).items[FB].values, [{ unit: "seconds", rep: 2, side: "left", value: 7 }], "typed in the left group, stored left");
  await context.close();
});

const LEFT = async (loc) => Math.round((await loc.boundingBox()).x);
await check("T33", "the fields start on the line of the title; the fields of all lines line up; three reps are one line for each hand at 375 px, light and dark", async () => {
  for (const scheme of ["light", "dark"]) for (const width of [375, 320]) {
    const { p, context } = await view({ width, opts: { colorScheme: scheme } });
    await ready(p);
    for (const key of [PLANK, FB]) {
      const r = row(p, key);
      const title = await LEFT(r.locator(".t-name"));
      const first = await r.locator(".vgroup").evaluateAll((gs) => gs.map((g) => Math.round(g.firstElementChild.getBoundingClientRect().x)));
      for (const x of first) if (Math.abs(x - title) > 1) throw new Error(`${key} at ${width} ${scheme}: a line of fields starts at ${x}px, the title at ${title}px`);
    }
    const fb = row(p, FB);
    const inputX = await fb.locator(".vgroup").evaluateAll((gs) => gs.map((g) => [g.dataset.side, [...g.querySelectorAll("input")].map((i) => Math.round(i.getBoundingClientRect().x))]));
    const firsts = [...new Set(inputX.map(([, xs]) => xs[0]))];
    if (firsts.length !== 1) throw new Error(`the first fields do not line up at ${width} ${scheme}: ${JSON.stringify(inputX)}`);
    if (width === 375) {
      const lines = await fb.locator(".vgroup").evaluateAll((gs) => gs.filter((g) => g.dataset.side !== "whole").map((g) => [...new Set([...g.querySelectorAll("input")].map((i) => Math.round(i.getBoundingClientRect().top)))].length));
      eq(lines, [1, 1], `one line for each hand at ${width} ${scheme}`);
      const left = inputX.find(([s]) => s === "left")[1], right = inputX.find(([s]) => s === "right")[1];
      eq(left, right, "the columns of the two hands");
    }
    await context.close();
  }
});

await check("T10", "a render from another read keeps a half-typed value, the focus and the cursor, and the nodes of the page", async () => {
  const { p, context } = await view();
  await ready(p);
  const f = field(p, FB, "seconds:2:left");
  await f.click();
  await f.pressSequentially("1234");
  await f.evaluate((i) => i.setSelectionRange(2, 2));
  await p.evaluate(() => window.__show()); // main.ts renders again
  const r = await p.evaluate(() => { const a = document.activeElement; return { field: a?.dataset.field, value: a?.value, at: [a?.selectionStart, a?.selectionEnd], row: a?.closest("li")?.dataset.key }; });
  eq(r, { field: "seconds:2:left", value: "1234", at: [2, 2], row: FB }, "after the render");
  eq(await saved(p), [], "nothing saved by the render");
  await p.keyboard.type("5");
  eq(await f.inputValue(), "12534", "typing goes on at the cursor");
  await context.close();
});
await check("T10", "a render keeps the browsed date and the focus on the date control, and a started key press goes on", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await p.evaluate(() => window.__show());
  eq(await dateText(p), "Thu 24 Dec 2026", "date");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "prev", "focus");
  eq(await state(p), "ready", "no new read, still ready");
  await context.close();
});

await check("T9", "after Previous day, Next day and Today a live region announces the date; the focus stays on the button", async () => {
  const { p, context } = await view();
  await ready(p);
  const live = p.locator("#app [role=status]");
  eq(await live.count(), 1, "one live region");
  eq(await live.getAttribute("aria-live"), null, "role status is polite by itself");
  eq(await live.innerText(), "", "empty at the start: nothing is announced on load");
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await live.innerText(), "Thu 24 Dec 2026", "previous");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "prev", "focus stays");
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await live.innerText(), "Fri 25 Dec 2026", "next");
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await live.innerText(), "Sat 26 Dec 2026", "later date");
  await p.getByRole("button", { name: "Today", exact: true }).click();
  eq(await live.innerText(), "Fri 25 Dec 2026", "today");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "today", "focus on Today");
  eq(await live.evaluate((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width <= 1 && r.height <= 1 && s.position === "absolute"; }), true, "visually hidden");
  await context.close();
});

await check("T16", "a row with a log: the tick with the name and note first, the dose in its own element, the fields below; the row wraps", async () => {
  const { p, context } = await view({ now: "2027-01-06", date: "2027-01-06", width: 320 });
  await ready(p);
  const r = await p.locator("#app ul.ticks > li").evaluateAll((ls) => ls.map((l) => ({ tag: l.tagName, display: getComputedStyle(l).display, wrap: getComputedStyle(l).flexWrap, kids: [...l.children].map((k) => k.className) })));
  for (const x of r) if (x.tag !== "LI" || x.display !== "flex" || x.wrap !== "wrap" || !["t-check", "t-item"].includes(x.kids[0])) throw new Error(JSON.stringify(x));
  eq(r.some((x) => x.kids[0] === "t-check"), true, "log rows");
  await context.close();
});
await check("T14", "no stopwatch, no notes field, no rope, additions, intensity or pick on the log", async () => {
  const { p, context } = await view();
  await ready(p);
  const t = (await p.locator("#app").innerText()).toLowerCase();
  for (const w of ["stopwatch", "notes", "rope", "addition", "intensity", "recovery"]) if (t.includes(w)) throw new Error(`shows "${w}"`);
  eq(await p.locator("#app textarea, #app select").count(), 0, "no other control");
  await context.close();
});

await check("T29", "names, touch targets and text size of the controls", async () => {
  const { p, context } = await view();
  await ready(p);
  const r = await p.evaluate(() => [...document.querySelectorAll("#app .ticks input")].map((i) => {
    const box = (i.type === "checkbox" ? i.closest("label") : i).getBoundingClientRect();
    return { type: i.type, name: i.getAttribute("aria-label") ?? i.closest("label")?.textContent ?? "", h: Math.round(box.height), fs: parseFloat(getComputedStyle(i).fontSize), w: Math.round(i.getBoundingClientRect().width) };
  }));
  if (!r.length) throw new Error("no controls");
  for (const x of r) { if (!x.name.trim()) throw new Error(`no name: ${JSON.stringify(x)}`); if (x.h < 44) throw new Error(`touch target ${x.h}px: ${JSON.stringify(x)}`); if (x.type === "text" && x.fs < 16) throw new Error(`text ${x.fs}px: ${JSON.stringify(x)}`); }
  const t = await p.locator("input.val").first().evaluate((i) => [i.type, i.inputMode]);
  eq(t, ["text", "decimal"], "type and keyboard");
  await context.close();
});
await check("T29", "no horizontal scroll and no cut-off at 375 and 320 px, light and dark, also with long titles and a full row of fields", async () => {
  const c = structuredClone(cat);
  const long = "A very long exercise title that has to wrap inside the row on a narrow phone screen";
  c.exercises.find((e) => e.id === "exercise-a").title = long;
  c.exercises.find((e) => e.id === "exercise-b").title = long;
  const plan = structuredClone(real);
  plan.planning.activations.find((a) => a.id === "start-d").dose = { reps: 6, edge_mm: 20, kg: 10 };
  const full = { [NOW]: { date: NOW, items: { [FB]: { done: true, exercise: "exercise-b", values: [1, 2, 3, 4, 5, 6].flatMap((n) => ["left", "right"].map((s) => ({ unit: "seconds", rep: n, side: s, value: 123.5 }))).concat([{ unit: "mm-edge", rep: null, side: null, value: 20 }, { unit: "kg", rep: null, side: null, value: 100.5 }]) } } } };
  for (const scheme of ["light", "dark"]) for (const width of [375, 320]) for (const catalog of [cat, c]) for (const date of [NOW, "2027-01-06"]) {
    const { p, context } = await view({ plan, catalog, db: full, now: date, date, width, opts: { colorScheme: scheme } });
    await ready(p);
    const o = await overflow(p);
    if (o > 0) throw new Error(`${date} at ${width} ${scheme}: overflows by ${o}px`);
    const cut = await p.locator("#app .ticks input").evaluateAll((is) => is.filter((i) => { const b = i.getBoundingClientRect(); return b.right > window.innerWidth || b.left < 0; }).map((i) => i.dataset.field));
    if (cut.length) throw new Error(`${date} at ${width} ${scheme}: fields outside the screen: ${cut}`);
    await context.close();
  }
  const { p, context } = await view({ opts: { colorScheme: "dark" } });
  await ready(p);
  const r = await p.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, row: getComputedStyle(document.querySelector("#app ul.ticks")).backgroundColor }));
  if (r.bg !== "rgb(26, 26, 26)" || r.row === "rgb(255, 255, 255)") throw new Error(JSON.stringify(r));
  await context.close();
});

// Screenshots for the run file: 375 px, light and dark, with the app bar in view.
if (SHOTS) {
  const filled = { [NOW]: { date: NOW, items: {
    [PLANK]: { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] },
    [ONE]: { done: true, exercise: "exercise-g", values: [] },
    [FB]: { done: true, exercise: "exercise-b", values: [
      ...[[1, "left", 8], [2, "left", 7], [3, "left", 6], [1, "right", 9], [2, "right", 7.5], [3, "right", 6]].map(([rep, side, value]) => ({ unit: "seconds", rep, side, value })),
      { unit: "mm-edge", rep: null, side: null, value: 20 }, { unit: "kg", rep: null, side: null, value: 10 }] },
  } } };
  for (const scheme of ["light", "dark"]) {
    const o = { colorScheme: scheme };
    let v = await view({ opts: o }); await ready(v.p); await shot(v.p, `empty-${scheme}`); await v.context.close();
    v = await view({ opts: o, db: filled }); await ready(v.p); await shot(v.p, `filled-${scheme}`); await v.context.close();
    // The exercise with 5 reps, filled: ten seconds fields, the edge and the weight (a worst case for the layout).
    const plan5 = structuredClone(real);
    plan5.planning.activations.find((a) => a.id === "start-d").dose = { reps: 5, edge_mm: 20, kg: 10 };
    const five = { [NOW]: { date: NOW, items: { [FB]: { done: true, exercise: "exercise-b", values: [...[1, 2, 3, 4, 5].flatMap((n) => ["left", "right"].map((s) => ({ unit: "seconds", rep: n, side: s, value: 9 - n + (s === "left" ? 0.5 : 0) }))), { unit: "mm-edge", rep: null, side: null, value: 20 }, { unit: "kg", rep: null, side: null, value: 10 }] } } } };
    v = await view({ opts: o, plan: plan5, db: five }); await ready(v.p); await shot(v.p, `fingerboard-${scheme}`); await v.context.close();
    v = await view({ opts: o, date: "2026-12-26" }); await shot(v.p, `later-${scheme}`); await v.context.close();
    v = await view({ opts: o }); await ready(v.p);
    await v.p.evaluate(() => { window.__fail.save = "unavailable"; });
    await typeIn(field(v.p, PLANK, "seconds:1:-"), "30");
    await v.p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
    await shot(v.p, `failed-${scheme}`); await v.context.close();
  }
}

// T63 to T65: the exercise log (the button "Log of <title>" and its dialog).
const infoBtn = (p, title) => p.getByRole("button", { name: `Log of ${title}` });
const V = (n) => ({ unit: "seconds", rep: 1, side: null, value: n });
const logDays = {
  "2026-09-24": { date: "2026-09-24", items: { [PLANK]: { done: true, exercise: "exercise-h", values: [] } } },
  "2026-09-25": { date: "2026-09-25", items: { [PLANK]: { done: true, exercise: "exercise-h", values: [V(20)] } } },
  "2026-11-02": { date: "2026-11-02", items: { [ONE]: { done: true, exercise: "exercise-g", values: [] } } },
  "2026-12-10": { date: "2026-12-10", items: { [PLANK]: { done: false, exercise: "exercise-h", values: [V(25)] } } },
  "2026-12-20": { date: "2026-12-20", items: { [PLANK]: { done: false, exercise: "exercise-h", values: [] }, "added:habit:habit-b": { done: true, exercise: "exercise-h", values: [V(30)], added: 5 } } },
  [NOW]: { date: NOW, items: { [PLANK]: { done: true, exercise: "exercise-h", values: [] } } },
};
await check("T63", "each exercise row has Log of <title> on the current date: 44 px, after the label; no button on the activity row, Test, earlier or later dates", async () => {
  const AX = "added:exercise:set-b:exercise-a";
  const { p, context } = await view({ db: { [NOW]: { date: NOW, items: { [AX]: { done: false, exercise: "exercise-a", values: [], added: 5 } } } } });
  await ready(p);
  eq(await p.locator("#app li[data-key]").evaluateAll((ls) => ls.filter((l) => l.querySelector(".t-info")).map((l) => l.dataset.key)), [ONE, PLANK, SQ, FB, AX], "rows with the button");
  const b = await infoBtn(p, "Exercise H").boundingBox();
  eq(b.width >= 44 && b.height >= 44, true, `44 px: ${b.width}x${b.height}`);
  const box = await p.getByRole("checkbox", { name: "Exercise H" }).boundingBox();
  eq(b.x > box.x + box.width, true, "after the tick");
  eq(await overflow(p), 0, "no horizontal scroll");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await p.locator("#app .t-info").count(), 0, "earlier date");
  await p.getByRole("button", { name: "Today", exact: true }).click();
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await p.locator("#app .t-info").count(), 0, "later date");
  await context.close();
  const t = await view({ now: "2027-01-29", date: "2027-01-29" });
  await ready(t.p);
  eq(await row(t.p, "activity:test").locator(".t-info").count(), 0, "Test row");
  await t.context.close();
});
await check("T63", "the button does not move the tick or the fields", async () => {
  const { p, context } = await view();
  await ready(p);
  const where = () => p.evaluate((k) => { const li = document.querySelector(`#app li[data-key="${k}"]`); const r = (e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }; return { tick: r(li.querySelector("input[type=checkbox]")), fields: [...li.querySelectorAll("input.val")].map(r) }; }, FB);
  const withBtn = await where();
  await p.evaluate(() => document.querySelectorAll("#app .t-info").forEach((b) => { b.style.display = "none"; }));
  eq(await where(), withBtn, "same boxes");
  await context.close();
});
await check("T64", "the dialog lists the entries of the window, newest first, and writes nothing", async () => {
  const { p, context } = await view({ db: logDays });
  await ready(p);
  const calls0 = (await calls(p, "save")).length;
  await infoBtn(p, "Exercise H").click();
  const d = p.getByRole("dialog", { name: "Exercise H" });
  await d.waitFor(T);
  await d.locator("li").first().waitFor(T);
  eq(await d.locator("li").evaluateAll((ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ").trim())), ["Fri 25 Dec 2026", "Sun 20 Dec 2026 30 s", "Fri 25 Sep 2026 20 s"], "lines: no Done or Not done, ticked days only");
  const xOf = (sel) => d.locator(sel).evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().x)));
  eq(await d.locator("li .t-day").allInnerTexts(), ["Fri", "Sun", "Fri"], "weekday column");
  eq(await d.locator("li .t-date").allInnerTexts(), ["25 Dec 2026", "20 Dec 2026", "25 Sep 2026"], "date column");
  for (const sel of ["li .t-day", "li .t-date", "li .t-sum"]) { const xs = await xOf(sel); eq(new Set(xs).size, 1, `${sel} starts at the same x: ${xs}`); }
  eq(await d.getByRole("button", { name: "Close" }).count(), 1, "Close");
  eq((await p.evaluate(() => window.__calls.filter((c) => c.type === "range").map((c) => [c.from, c.to]))), [["2026-09-25", NOW]], "one read of the window");
  eq((await calls(p, "save")).length, calls0, "no save");
  eq(await overflow(p), 0, "no horizontal scroll");
  await d.getByRole("button", { name: "Close" }).click();
  eq(await p.getByRole("dialog").count(), 0, "closed");
  eq(await infoBtn(p, "Exercise H").evaluate((b) => b === document.activeElement), true, "focus back on the button");
  await infoBtn(p, "Exercise H").click();
  await p.keyboard.press("Escape");
  eq(await p.getByRole("dialog").count(), 0, "Esc closes");
  eq(await p.evaluate(() => window.__calls.filter((c) => ["save", "add", "remove"].includes(c.type)).length), 0, "no write at all");
  await context.close();
});
await check("T65", "Loading…, no entry and a failed read", async () => {
  const { p, context } = await view({ db: logDays });
  await ready(p);
  await p.evaluate(() => { window.__hold.range = true; });
  await infoBtn(p, "Exercise H").click();
  await p.getByRole("dialog").getByText("Loading…").waitFor(T);
  await p.evaluate(() => window.__calls.find((c) => c.type === "range").go());
  await p.getByRole("dialog").locator("li").first().waitFor(T);
  await p.keyboard.press("Escape");
  await p.evaluate(() => { window.__hold.range = false; });
  await infoBtn(p, "Exercise B").click();
  await p.getByRole("dialog").getByText("No log in the last 3 months.").waitFor(T);
  await p.keyboard.press("Escape");
  await p.evaluate(() => { window.__fail.range = true; });
  await infoBtn(p, "Exercise H").click();
  await p.getByRole("dialog").getByText("The log did not load. Try again later.").waitFor(T);
  eq(await p.getByRole("dialog").locator("li").count(), 0, "no entry");
  await context.close();
});
await check("T63", "dialog and row at 375 px and 320 px, light and dark: no horizontal scroll; screenshots", async () => {
  for (const width of [375, 320]) for (const scheme of ["light", "dark"]) {
    const { p, context } = await view({ db: logDays, width, opts: { colorScheme: scheme } });
    await ready(p);
    eq(await overflow(p), 0, `${width} ${scheme} row`);
    await shot(p, `exlog-row-${width}-${scheme}`);
    await infoBtn(p, "Exercise H").click();
    await p.getByRole("dialog").locator("li").first().waitFor(T);
    eq(await overflow(p), 0, `${width} ${scheme} dialog`);
    await shot(p, `exlog-dialog-${width}-${scheme}`);
    await context.close();
  }
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
