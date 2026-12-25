// Drives M1 to M5, M11 to M15, M18, M19, M25 to M28 (scenarios/track/measure.md) on a fixture page: the view function of src/measure-view.ts with a
// fake store that the check controls, rendered with the stylesheet of the app, without sign-in and without the emulators. The domain
// decisions (merge, refusals, order) are proved in measure-data; this check proves that the view calls them and shows the result. Every
// date is fixed: NOW is the current date of the page, and no check reads the real clock. Set MEASURE_SHOTS to a folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";
import { measureCatalog, measureProgram } from "./lib/measure-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const plan = { program: measureProgram() };
const cat = measureCatalog();
const SHOTS = process.env.MEASURE_SHOTS;
const NOW = "2026-12-22";
const T = { timeout: 5000 };

let failed = 0;
const check = async (id, msg, fn) => {
  if (process.env.MEASURE_ONLY && !process.env.MEASURE_ONLY.split(",").includes(id)) return;
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); if (process.env.MEASURE_ONLY) console.log(e?.stack); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "measure-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("measure-view.ts", "MeasureView", "mv");
const keepJs = await bundle("keep-focus.ts", "KeepFocus", "kf");
const modelJs = await bundle("measure.ts", "Measure", "mm");

const browser = await launchOffline(chromium);
const res = (id, side, value, step, unit) => ({ id, side, value, step, unit });
const BASE = {
  date: "2026-12-14", note: "",
  results: [
    res("test-a", null, 7, "exercise-a", "reps"), res("test-b", null, 18, "exercise-e", "seconds"),
    res("test-c", "left", 3, "exercise-g", "seconds"), res("test-c", "right", 4, "exercise-g", "seconds"),
    res("test-e", null, 70.5, null, "kg"),
  ],
};

// A page as the app has it. The fake store keeps the measures in `__db` (by date), records every call in `__calls`, and settles a call at once
// unless the check holds it (`__hold`) or makes it fail (`__fail`, an error code). `__dates` lists the dates that onDate reported.
const view = async ({ measures = [], now = NOW, date = null, width = 375, height = 740, opts = {} } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="topbar-stand-in" style="height:125px"></div><main class="wrap"><section id="app"></section></main>'); // holds the place of the top bar, 125 px high: the sticky date bar (top: 125px) sits below it, as in the app
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, modelJs]) await p.addScriptTag({ path: f });
  await p.evaluate(([program, catalog, n, ms, dt]) => {
    const mk = (t, a) => Object.assign(document.createElement(t), a);
    window.__db = Object.fromEntries(ms.map((x) => [x.date, structuredClone(x)]));
    window.__calls = []; window.__dates = [];
    window.__hold = { read: false, list: false, save: false }; window.__fail = { read: null, list: null, save: null };
    const settle = (c) => {
      const code = window.__fail[c.type];
      if (code) { c.rej(Object.assign(new Error(c.type + " failed"), { code })); return; }
      const db = window.__db;
      if (c.type === "read") c.res(db[c.date] ? structuredClone(db[c.date]) : null);
      else if (c.type === "list") c.res(Object.values(db).map((x) => structuredClone(x)));
      else if (c.type === "save") { const r = c.apply(db[c.date] ? structuredClone(db[c.date]) : null); db[c.date] = structuredClone(r); c.res(r); }
    };
    window.__settle = (type) => { for (const c of window.__calls.filter((x) => x.type === type && !x.done)) { c.done = true; settle(c); } };
    const call = (type, extra) => new Promise((res, rej) => {
      const c = { type, res, rej, done: false, ...extra };
      window.__calls.push(c);
      if (!window.__hold[type]) { c.done = true; settle(c); }
    });
    window.__store = window.Measure.orderedMeasureStore({ read: (date) => call("read", { date }), list: () => call("list", {}), save: (date, apply) => call("save", { date, apply }) });
    window.__now = n; window.__state = { date: dt }; window.__inst = null; window.__drafts = new Map();
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Measure" });
      window.__inst = window.MeasureView.showMeasure(window.__inst, {
        program: program, cat: catalog, date: window.__state.date ?? window.__now, now: window.__now, store: window.__store, drafts: window.__drafts,
        onDate: (x) => { window.__state.date = x; window.__dates.push(x); },
      });
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...window.__inst.kids]);
    };
    window.__leave = () => { window.__inst = null; document.getElementById("app").replaceChildren(); };
    window.__show();
  }, [plan.program, cat, now, measures, date]);
  return { p, context };
};
const ready = (p) => p.waitForFunction(() => document.querySelector("#app .measure")?.dataset.state === "ready", null, T);
const settled = (p, state) => p.waitForFunction((s) => document.querySelector("#app .measure")?.dataset.state === s, state, T);
const db = (p) => p.evaluate(() => structuredClone(window.__db));
const calls = (p, type) => p.evaluate((t) => window.__calls.filter((c) => c.type === t).map((c) => c.date ?? null), type);
const row = (p, id) => p.locator(`#m-form .m-row[data-id="${id}"]`);
const select = (p, id) => row(p, id).locator("select");
const inputs = (p, id) => row(p, id).locator("input");
const status = (p) => p.locator("#m-status").innerText();
const save = (p) => p.locator("#m-save");
const hist = (p) => p.locator("#m-history .m-hrow");
const histDates = (p) => hist(p).evaluateAll((l) => l.map((b) => b.dataset.date));
const alertText = (p) => p.locator("#app .m-alert").innerText();
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, name), fullPage: true }); } };
const card = (p) => p.locator("#app .measure details.m-fold");
const isOpen = (p) => card(p).evaluate((d) => d.open);
const summary = (p) => card(p).locator("> summary");
const sumText = (p) => p.locator("#m-summary").evaluate((s) => s.textContent);
const openCard = async (p) => { if (!(await isOpen(p))) await summary(p).click(); };
const IDS = ["test-a", "test-b", "test-c", "test-d", "test-e"];

await check("M1", "the date bar, the form with one row for each test value in plan order, and the history with its empty line", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await p.locator(".daynav .datetext").innerText(), "Tue 22 Dec 2026", "date bar");
  eq(await p.locator("#m-form .m-row").evaluateAll((l) => l.map((r) => r.dataset.id)), IDS, "rows in plan order");
  eq(await p.locator("#m-form .m-row .lab").allInnerTexts(), ["Test a", "Test b", "Test c", "Test d", "Test e"], "labels");
  eq(await p.locator("#app .measure h2").allTextContents(), ["Log", "History"], "the section headings");
  eq([await isOpen(p), await summary(p).evaluate((e) => e.firstChild.textContent)], [true, "Measure"], "the card is open on the current date and its title is Measure");
  eq(await p.evaluate(() => { const h = document.querySelector("#app .measure h2"), c = document.querySelector("#app .measure details.m-fold"); return !!(h.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); }), true, "Log stands above the card");
  eq(await p.locator("#m-empty").innerText(), "No measures yet.", "empty history");
  eq(await p.evaluate(() => { const f = document.getElementById("m-form"), h = document.querySelectorAll("#app .measure h2")[1]; return !!(f.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); }), true, "History stands below the form");
  eq(await save(p).innerText(), "Save", "button");
  eq(await status(p), "", "no status");
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("M2", "a ladder row has a step select with the empty choice Step and the steps of its set, in set order; the select of test-a offers four", async () => {
  const { p, context } = await view();
  await ready(p);
  eq(await select(p, "test-a").locator("option").allInnerTexts(), ["Step", "Exercise A", "Exercise B", "Exercise C", "Exercise D"], "test-a");
  eq(await select(p, "test-a").locator("option").evaluateAll((l) => l.map((o) => o.value)), ["", "exercise-a", "exercise-b", "exercise-c", "exercise-d"], "values are the ids");
  eq(await select(p, "test-a").inputValue(), "", "the empty choice is chosen");
  eq((await select(p, "test-c").locator("option").allInnerTexts()).length, 6, "the balance set has five steps");
  await context.close();
});
await check("M3", "a chosen step gives the unit and the fields of its exercise: reps and one field, or seconds and a field for each side", async () => {
  const { p, context } = await view();
  await ready(p);
  eq([await inputs(p, "test-a").count(), await row(p, "test-a").locator(".m-unit").count()], [1, 0], "one field and no unit before a step");
  await select(p, "test-a").selectOption("exercise-a");
  eq([await inputs(p, "test-a").count(), await row(p, "test-a").locator(".m-unit").allInnerTexts()], [1, ["reps"]], "test-a");
  await select(p, "test-c").selectOption("exercise-g");
  eq([await inputs(p, "test-c").count(), await row(p, "test-c").locator(".m-unit").allInnerTexts(), await row(p, "test-c").locator(".m-side").allInnerTexts()], [2, ["seconds", "seconds"], ["left", "right"]], "sided step");
  eq(await inputs(p, "test-c").evaluateAll((l) => l.map((i) => i.getAttribute("aria-label"))), ["Test c, left, seconds", "Test c, right, seconds"], "names of the fields");
  await select(p, "test-c").selectOption("exercise-h");
  eq([await inputs(p, "test-c").count(), await row(p, "test-c").locator(".m-unit").allInnerTexts()], [1, ["reps"]], "another step of the set: one field in reps");
  await context.close();
});
await check("M4", "test-d has a field for each hand in kg and test-e one field in kg; neither has a step select", async () => {
  const { p, context } = await view();
  await ready(p);
  eq([await select(p, "test-d").count(), await select(p, "test-e").count()], [0, 0], "no select");
  eq([await row(p, "test-d").locator(".m-side").allInnerTexts(), await row(p, "test-d").locator(".m-unit").allInnerTexts()], [["left", "right"], ["kg", "kg"]], "grip");
  eq([await inputs(p, "test-e").count(), await row(p, "test-e").locator(".m-unit").allInnerTexts()], [1, ["kg"]], "test-e");
  await context.close();
});
await check("M5", "a value that is no number shows the message at its field, stores nothing and puts the focus on that field", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-e").fill("heavy");
  await inputs(p, "test-d").nth(1).fill("12");
  await save(p).click();
  eq(await row(p, "test-e").locator(".err").innerText(), "Enter numbers only, such as 12 or 91.6.", "message at the field");
  eq(await p.evaluate(() => document.activeElement?.dataset.id), "test-e", "the focus is on the field");
  eq([await calls(p, "save"), await db(p)], [[], {}], "nothing stored");
  eq(await inputs(p, "test-e").inputValue(), "heavy", "the input stays");
  await inputs(p, "test-e").fill("70,5");
  eq(await row(p, "test-e").locator(".err").innerText(), "", "the message goes when the field changes");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await db(p))[NOW].results.map((r) => [r.id, r.side, r.value]), [["test-d", "right", 12], ["test-e", null, 70.5]], "stored");
  await context.close();
});
await check("M6", "Save stores the record of measure.md for the date, says Saved. in the good style, and the history shows the date first", async () => {
  const { p, context } = await view({ measures: [BASE] });
  await ready(p);
  await select(p, "test-a").selectOption("exercise-a");
  await inputs(p, "test-a").fill("15");
  await inputs(p, "test-e").fill("70.5");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await db(p))[NOW], { date: NOW, note: "", results: [res("test-a", null, 15, "exercise-a", "reps"), res("test-e", null, 70.5, null, "kg")] }, "the record");
  eq([await isOpen(p), await sumText(p)], [false, "Test a: 15 reps (Exercise A) \u00b7 Test e: 70.5 kg Saved."], "a good save closes the card and the summary ends with Saved.");
  await p.waitForFunction(() => document.querySelectorAll("#m-history .m-hrow").length === 2, null, T);
  eq(await histDates(p), [NOW, "2026-12-14"], "newest first, the saved date first");
  eq(await calls(p, "save"), [NOW], "one save");
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("M8", "a second value of the same test value replaces it, and a side that is left empty keeps the stored side (the view calls the domain merge)", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: NOW }] });
  await ready(p);
  await inputs(p, "test-a").fill("15");
  await inputs(p, "test-c").nth(0).fill("7");
  await inputs(p, "test-c").nth(1).fill("");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  const r = (await db(p))[NOW].results;
  eq([r.filter((x) => x.id === "test-a").map((x) => x.value), r.filter((x) => x.id === "test-c").map((x) => [x.side, x.value]), r.length], [[15], [["left", 7], ["right", 4]], 5], "merged");
  await context.close();
});
await check("M10", "a save with every field empty stores nothing and calls the store no more", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: NOW, note: "kept" }] });
  await ready(p);
  for (const id of IDS) for (let i = 0; i < await inputs(p, id).count(); i++) await inputs(p, id).nth(i).fill("");
  await row(p, "test-e").locator("input").fill("");
  await p.locator("#m-note").fill("");
  await save(p).click();
  await p.getByText("Nothing to save.", { exact: true }).waitFor(T);
  eq(await p.locator("#m-status").evaluate((s) => s.className), "good", "the status style");
  eq(await calls(p, "save"), [], "no save call");
  eq((await db(p))[NOW], { ...BASE, date: NOW, note: "kept" }, "the record is as it was");
  await context.close();
});
await check("M11", "a date that holds a measure shows its stored steps and values and its note", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: NOW, note: "Felt strong" }] });
  await ready(p);
  eq(await select(p, "test-a").inputValue(), "exercise-a", "step");
  eq(await inputs(p, "test-a").inputValue(), "7", "test-a");
  eq(await inputs(p, "test-c").evaluateAll((l) => l.map((i) => i.value)), ["3", "4"], "sides of test-c");
  eq(await inputs(p, "test-e").inputValue(), "70.5", "test-e");
  eq(await inputs(p, "test-d").evaluateAll((l) => l.map((i) => i.value)), ["", ""], "grip is empty");
  eq(await p.locator("#m-note").inputValue(), "Felt strong", "note");
  eq(await row(p, "test-b").locator(".m-unit").allInnerTexts(), ["seconds"], "the unit of the stored step");
  await context.close();
});
await check("M12", "a failed save shows its message in the error style at the button, keeps the input and stores nothing; a lost connection and another cause have their own words", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-e").fill("90");
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await save(p).click();
  await p.waitForFunction(() => /Not saved/.test(document.getElementById("m-status").textContent), null, T);
  eq(await status(p), "Not saved. Check the connection and try again.", "connection");
  eq(await p.locator("#m-status").evaluate((s) => s.className), "err", "error style");
  eq([await alertText(p), await inputs(p, "test-e").inputValue(), await db(p), await isOpen(p)], ["", "90", {}, true], "alert empty, input stays, nothing stored, the card stays open");
  await p.evaluate(() => { window.__fail.save = "internal"; });
  await save(p).click();
  await p.waitForFunction(() => /Try again later/.test(document.getElementById("m-status").textContent), null, T);
  eq(await status(p), "Not saved. Try again later.", "another cause");
  await p.evaluate(() => { window.__fail.save = null; });
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await db(p))[NOW].results[0].value, 90, "saved at last");
  await context.close();
});
await check("M12", "a failure after the climber left the date shows in the alert at the top with the date; a failure after the view left waits for the next view", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-e").fill("90");
  await p.evaluate(() => { window.__hold.save = true; window.__fail.save = "internal"; });
  await save(p).click();
  await p.getByRole("button", { name: "Next day" }).click();
  await settled(p, "none");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await p.waitForFunction(() => document.querySelector("#app .m-alert")?.textContent, null, T);
  eq(await alertText(p), "Tue 22 Dec 2026: Not saved. Try again later.", "alert with the date");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await openCard(p);
  await inputs(p, "test-e").fill("91");
  await p.evaluate(() => { window.__hold.save = true; });
  await save(p).click();
  await p.evaluate(() => { window.__leave(); window.__hold.save = false; window.__settle("save"); });
  await p.waitForTimeout(100);
  await p.evaluate(() => window.__show());
  await p.waitForFunction(() => document.querySelector("#app .m-alert")?.textContent, null, T);
  eq(await alertText(p), "Tue 22 Dec 2026: Not saved. Try again later.", "the next view shows it");
  await context.close();
});
await check("M13", "the history lists the measures newest first; a row shows the date and each result with its value, side, step and unit as stored", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-14" }, { date: "2026-12-20", note: "", results: [res("test-e", null, 90, null, "kg")] }, { ...BASE, date: "2026-12-16", results: [res("test-c", "left", 3, "exercise-g", "seconds")] }] });
  await ready(p);
  eq(await histDates(p), ["2026-12-20", "2026-12-16", "2026-12-14"], "newest first");
  eq(await hist(p).first().locator(".m-hdate").innerText(), "Sun 20 Dec 2026", "date");
  eq(await hist(p).first().locator(".m-hline").allInnerTexts(), ["Test e: 90 kg"], "own result");
  eq(await hist(p).nth(1).locator(".m-hline").allInnerTexts(), ["Test c, left: 3 seconds (Exercise G)"], "side, step and unit");
  eq(await hist(p).nth(2).locator(".m-hline").allInnerTexts(), [
    "Test a: 7 reps (Exercise A)", "Test b: 18 seconds (Exercise E)", "Test c, left: 3 seconds (Exercise G)",
    "Test c, right: 4 seconds (Exercise G)", "Test e: 70.5 kg"], "the baseline");
  await context.close();
});
await check("M14", "a date later than the current date shows the line and no form, no history, no read and no save; an earlier date shows the form", async () => {
  const { p, context } = await view({ date: "2026-12-23" });
  await settled(p, "none");
  eq(await p.locator("#app .measure").innerText(), "A measure can be logged on its date or later.", "the line");
  eq([await p.locator("#app .measure h2").count(), await card(p).count()], [0, 0], "no Log heading and no card");
  eq(await p.locator(".daynav .datetext").innerText(), "Wed 23 Dec 2026", "the date bar shows");
  eq([await p.locator("#m-form").count(), await p.locator("#m-history, #m-empty").count()], [0, 0], "no form, no history");
  eq(await p.evaluate(() => window.__calls.length), 0, "no read");
  await context.close();
  const s = await view();
  await ready(s.p);
  await s.p.getByRole("button", { name: "Next day" }).click();
  await settled(s.p, "none");
  eq(await s.p.evaluate(() => [window.__calls.filter((c) => c.date === "2026-12-23").length, window.__state.date]), [0, "2026-12-23"], "no read of the later date; the Track date is set");
  await s.p.getByRole("button", { name: "Previous day" }).click();
  await ready(s.p);
  await s.p.getByRole("button", { name: "Previous day" }).click();
  await ready(s.p);
  eq([await s.p.locator("#m-form").count(), await s.p.evaluate(() => window.__state.date), await s.p.locator("#app .measure h2").first().innerText(), await isOpen(s.p)], [1, "2026-12-21", "LOG", false], "an earlier date shows the Log heading and the closed card");
  await s.context.close();
});
await check("M15", "a step of the date bar shows the form of the new date, reads it again and reports it as the Track date; Today returns to the current date", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-21" }], date: "2026-12-21" });
  await ready(p);
  eq(await inputs(p, "test-e").inputValue(), "70.5", "the form of the opened date");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq([await inputs(p, "test-e").inputValue(), await p.locator(".daynav .datetext").innerText()], ["", "Tue 22 Dec 2026"], "the form of the new date, empty");
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Today" }).click();
  await ready(p);
  eq(await p.evaluate(() => window.__dates), ["2026-12-22", "2026-12-21", "2026-12-22"], "the Track date follows each press");
  eq(await p.evaluate(() => document.activeElement?.textContent), "Today", "the focus stays on the pressed button");
  eq(await p.evaluate(() => window.__calls.filter((c) => c.type === "read").map((c) => c.date)), ["2026-12-21", "2026-12-22", "2026-12-21", "2026-12-22"], "each date reads again");
  await context.close();
});
await check("M25", "a pick in the date input of the date bar shows the card of the picked date, reads it and reports it as the Track date; a later date shows the line", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-21" }] });
  await ready(p);
  const input = p.getByLabel("Choose a date", { exact: true });
  await input.fill("2026-12-21");
  await ready(p);
  eq([await inputs(p, "test-e").inputValue(), await p.locator(".daynav .datetext").innerText()], ["70.5", "Mon 21 Dec 2026"], "the form of the picked date");
  eq(await isOpen(p), false, "the card of an earlier date is closed");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "date", "the focus stays on the date control");
  eq(await p.evaluate(() => window.__dates), ["2026-12-21"], "the Track date follows the pick");
  eq(await p.evaluate(() => window.__calls.filter((c) => c.type === "read").map((c) => c.date)), [NOW, "2026-12-21"], "the picked date reads");
  await input.fill("2026-12-24");
  eq(await p.locator("#m-form").count(), 0, "a later date has no form");
  eq(await p.evaluate(() => window.__dates), ["2026-12-21", "2026-12-24"], "the later date is the Track date");
  await context.close();
});
await check("M26", "the card starts closed on an earlier date and open on the current date; a press, Space or Enter on the summary line opens and closes it; the state of a date stays while the view lives", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-21" }] });
  await ready(p);
  eq([await isOpen(p), await p.locator("#app .measure h2").count()], [true, 2], "open on the current date, Log and History");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await isOpen(p), false, "closed on an earlier date");
  eq(await p.locator("#m-note").isVisible(), false, "the fields are hidden");
  await summary(p).click();
  eq([await isOpen(p), await p.locator("#m-note").isVisible()], [true, true], "a press opens");
  await summary(p).focus();
  await p.keyboard.press("Enter");
  eq(await isOpen(p), false, "Enter closes");
  await p.keyboard.press("Space");
  eq(await isOpen(p), true, "Space opens");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  await summary(p).click();
  eq(await isOpen(p), false, "the current date closes");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await isOpen(p), true, "the earlier date stays open after a step away and back");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq(await isOpen(p), false, "the current date stays closed");
  eq(await summary(p).evaluate((s) => getComputedStyle(s, "::before").width), "44px", "the fold button is 44 px wide");
  await context.close();
});
await check("M27", "the closed card shows the title Measure and a summary of the stored results and the note; without a stored measure it shows (no measure logged); an open card shows no summary; unsaved input stays in a closed card", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-21", note: "Felt strong" }, { date: NOW, note: "", results: [res("test-e", null, 90, null, "kg")] }] });
  await ready(p);
  eq(await p.locator("#m-summary").isVisible(), false, "an open card shows no summary");
  await summary(p).click();
  eq([await isOpen(p), await sumText(p), await p.locator("#m-summary").isVisible()], [false, "Test e: 90 kg", true], "closed on the current date: the same summary rule");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await sumText(p), "Test a: 7 reps (Exercise A) \u00b7 Test b: 18 seconds (Exercise E) \u00b7 Test c, left: 3 seconds (Exercise G) \u00b7 Test c, right: 4 seconds (Exercise G) \u00b7 Test e: 70.5 kg \u00b7 Note: Felt strong", "an earlier date: results and note");
  eq(await summary(p).evaluate((s) => s.firstChild.textContent), "Measure", "the title");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq([await isOpen(p), await sumText(p)], [false, "(no measure logged)"], "an earlier date without a measure");
  await summary(p).click();
  await inputs(p, "test-e").fill("5");
  eq(await p.locator("#m-summary").isVisible(), false, "an open card shows no summary");
  await summary(p).click();
  eq(await sumText(p), "(no measure logged)", "unsaved input does not change the summary");
  eq(await p.locator("#m-unsaved").isVisible(), false, "the closed card hides Not saved yet.");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await summary(p).click();
  eq([await inputs(p, "test-e").inputValue(), await p.locator("#m-unsaved").innerText(), await p.locator("#m-unsaved").isVisible()], ["5", "Not saved yet.", true], "the input stays and the line shows when the card opens");
  eq(p.errors, [], "console errors");
  await context.close();
});
await check("M28", "a good save closes the card, ends the summary with Saved. and moves the focus to the summary line; Saved. goes at the next open; a failed save keeps the card open", async () => {
  const { p, context } = await view({ date: "2026-12-21" });
  await ready(p);
  await openCard(p);
  await inputs(p, "test-e").fill("90");
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await save(p).click();
  await p.waitForFunction(() => /Not saved/.test(document.getElementById("m-status").textContent), null, T);
  eq([await isOpen(p), await status(p), await p.locator("#m-summary").isVisible()], [true, "Not saved. Check the connection and try again.", false], "a failed save keeps the card open");
  await p.evaluate(() => { window.__fail.save = null; });
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await isOpen(p), false, "the card closes");
  eq(await sumText(p), "Test e: 90 kg Saved.", "the summary shows the stored measure and ends with Saved., not (no measure logged)");
  eq(await p.evaluate(() => document.activeElement === document.querySelector("#app .measure details.m-fold > summary")), true, "the focus is on the summary line");
  eq(await p.locator("#m-summary [role=status]").count(), 1, "a live region holds Saved.");
  eq(await status(p), "", "the status line is empty");
  await summary(p).click();
  await summary(p).click();
  eq(await sumText(p), "Test e: 90 kg", "Saved. goes at the next open");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq([await isOpen(p), await sumText(p)], [false, "Test e: 90 kg"], "the closed state stays after a step away and back");
  await context.close();
});
if (SHOTS) for (const scheme of ["light", "dark"]) {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-14", note: "Felt strong" }, { date: NOW, note: "", results: [res("test-e", null, 90, null, "kg")] }], opts: { colorScheme: scheme } });
  await ready(p);
  await shot(p, `measure-current-open-${scheme}.png`);
  await p.getByLabel("Choose a date", { exact: true }).fill("2026-12-14");
  await ready(p);
  await shot(p, `measure-past-with-measure-${scheme}.png`);
  await p.getByLabel("Choose a date", { exact: true }).fill("2026-12-15");
  await ready(p);
  await shot(p, `measure-past-no-measure-${scheme}.png`);
  await context.close();
}
await check("M20", "unsaved input of a date stays when the climber steps to another date and back, leaves the view and comes back, or a render comes from another read; a good save drops it", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-20" }] });
  await ready(p);
  await select(p, "test-b").selectOption("exercise-f");
  await inputs(p, "test-b").fill("17");
  await inputs(p, "test-e").fill("88");
  await p.locator("#m-note").fill("kept note");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq([await inputs(p, "test-e").inputValue(), await p.locator("#m-note").inputValue()], ["", ""], "the other date has its own form");
  await openCard(p);
  await inputs(p, "test-e").fill("77");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq([await select(p, "test-b").inputValue(), await inputs(p, "test-b").inputValue(), await inputs(p, "test-e").inputValue(), await p.locator("#m-note").inputValue()], ["exercise-f", "17", "88", "kept note"], "back on the date: the input");
  await p.evaluate(() => { window.__leave(); window.__show(); });
  await ready(p);
  eq(await inputs(p, "test-e").inputValue(), "88", "after the view left and came back");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await inputs(p, "test-e").inputValue(), "77", "the draft of the other date");
  await openCard(p);
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await p.evaluate(() => [...window.__drafts.keys()]), ["2026-12-22"], "a good save drops the draft of its date");
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await openCard(p);
  await inputs(p, "test-e").fill("90");
  eq(await p.evaluate(() => [...window.__drafts.keys()].sort()), ["2026-12-20", "2026-12-22"], "input that differs from the stored measure is a draft");
  await inputs(p, "test-e").fill("70.5"); // the stored value: the form equals the stored measure again
  eq(await p.evaluate(() => [...window.__drafts.keys()]), ["2026-12-22"], "input equal to the stored measure is no draft");
  await context.close();
});
await check("M20", "the form says Not saved yet. while it holds input that differs from the stored measure, below the button as in Session; a good save and equal input clear it", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: NOW }] });
  await ready(p);
  const hint = p.locator("#m-unsaved");
  eq([await hint.innerText(), await hint.getAttribute("class")], ["", "hint s-unsaved"], "no input, no hint");
  await inputs(p, "test-e").fill("90");
  eq(await hint.innerText(), "Not saved yet.", "input");
  eq(await p.evaluate(() => document.getElementById("m-save").compareDocumentPosition(document.getElementById("m-unsaved")) & Node.DOCUMENT_POSITION_FOLLOWING), 4, "below the button");
  await inputs(p, "test-e").fill("70.5");
  eq(await hint.innerText(), "", "equal to the stored measure");
  await p.locator("#m-note").fill("n");
  eq(await hint.innerText(), "Not saved yet.", "a note counts");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq(await hint.innerText(), "", "a good save clears it");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await openCard(p);
  await inputs(p, "test-e").fill("5");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await p.locator("#m-unsaved").innerText(), "Not saved yet.", "the form of a date with a draft says it when the date shows again");
  await context.close();
});
await check("M20", "a render that comes from another read keeps the input and the hint; a failed save keeps the input and the draft", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-e").fill("90");
  await p.evaluate(() => { const b = window.__inst; window.__show(); window.__same = b === window.__inst; });
  eq([await p.evaluate(() => window.__same), await inputs(p, "test-e").inputValue(), await p.locator("#m-unsaved").innerText()], [true, "90", "Not saved yet."], "same render");
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await save(p).click();
  await p.waitForFunction(() => /Not saved\./.test(document.getElementById("m-status").textContent), null, T);
  eq([await inputs(p, "test-e").inputValue(), await p.locator("#m-unsaved").innerText(), await p.evaluate(() => [...window.__drafts.keys()])], ["90", "Not saved yet.", [NOW]], "input, hint and draft stay");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq(await inputs(p, "test-e").inputValue(), "90", "the draft is still there after a step");
  await context.close();
});
await check("M20", "a measure that another device stored meanwhile does not replace the input: the form shows the input and the next save merges it into the stored measure", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-e").fill("88");
  await select(p, "test-a").selectOption("exercise-a");
  await p.evaluate((n) => { window.__db[n] = { date: n, note: "other device", results: [{ id: "test-a", side: null, value: 7, step: "exercise-a", unit: "reps" }, { id: "test-b", side: null, value: 18, step: "exercise-e", unit: "seconds" }] }; }, NOW);
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await p.getByRole("button", { name: "Next day" }).click();
  await ready(p);
  eq([await inputs(p, "test-e").inputValue(), await inputs(p, "test-b").inputValue(), await p.locator("#m-note").inputValue()], ["88", "", ""], "the form shows the input, not the other device's measure");
  await inputs(p, "test-a").fill("15");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await db(p))[NOW], { date: NOW, note: "other device", results: [res("test-a", null, 15, "exercise-a", "reps"), res("test-b", null, 18, "exercise-e", "seconds"), res("test-e", null, 88, null, "kg")] }, "merged into the stored measure");
  await context.close();
});
await check("M22", "L15: the Log heading starts 12 px below the date bar and the card follows it, as in Today and Session", async () => {
  const { p, context } = await view();
  await ready(p);
  const gap = await p.evaluate(() => document.querySelector("#app .measure h2").getBoundingClientRect().top - document.querySelector(".daynav").getBoundingClientRect().bottom);
  eq(Math.abs(gap - 12) < 0.5, true, `the gap between the date bar and the Log heading is ${gap}px`);
  const gapCard = await p.evaluate(() => document.querySelector("#app .measure details.m-fold").getBoundingClientRect().top - document.querySelector("#app .measure h2").getBoundingClientRect().bottom);
  eq(Math.abs(gapCard - 12) < 0.5, true, `the gap between the Log heading and the card is ${gapCard}px`);
  const alone = await view({ date: "2026-12-23" });
  await settled(alone.p, "none");
  const gap2 = await alone.p.evaluate(() => document.querySelector(".m-later").getBoundingClientRect().top - document.querySelector(".daynav").getBoundingClientRect().bottom);
  eq(Math.abs(gap2 - 12) < 0.5, true, `the gap between the date bar and the later-date line is ${gap2}px`);
  await alone.context.close();
  await context.close();
});
await check("M18", "a ladder value without a step shows Pick a step. at the step select and stores nothing; the other rows are not stored either", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-b").fill("20");
  await inputs(p, "test-e").fill("90");
  await save(p).click();
  eq(await row(p, "test-b").locator(".err").first().innerText(), "Pick a step.", "message at the select");
  eq(await p.evaluate(() => document.activeElement?.tagName + "|" + document.activeElement?.dataset.id), "SELECT|test-b", "the focus is on the select");
  eq(await select(p, "test-b").getAttribute("aria-describedby"), await row(p, "test-b").locator(".err").first().getAttribute("id"), "the select is described by its message");
  eq([await calls(p, "save"), await db(p)], [[], {}], "nothing stored");
  await select(p, "test-b").selectOption("exercise-e");
  eq(await row(p, "test-b").locator(".err").first().innerText(), "", "the message goes when a step is chosen");
  await save(p).click();
  await p.getByText("Saved.", { exact: true }).waitFor(T);
  eq((await db(p))[NOW].results.map((r) => [r.id, r.step, r.unit]), [["test-b", "exercise-e", "seconds"], ["test-e", null, "kg"]], "stored");
  await context.close();
});
await check("M19", "a row of the history is a button that the keyboard reaches; a press sets the Track date, shows that date with the card closed and its summary, reads again, and the focus stays on the row", async () => {
  const { p, context } = await view({ measures: [{ ...BASE, date: "2026-12-14" }, { date: "2026-12-20", note: "", results: [res("test-e", null, 90, null, "kg")] }] });
  await ready(p);
  eq(await hist(p).first().evaluate((b) => b.tagName), "BUTTON", "a button");
  await p.locator("#m-note").focus();
  await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); // the Save button, then the first row
  eq(await p.evaluate(() => document.activeElement?.dataset.date), "2026-12-20", "Tab reaches the first row");
  await p.keyboard.press("Tab");
  eq(await p.evaluate(() => document.activeElement?.dataset.date), "2026-12-14", "Tab reaches the second row");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.querySelector(".daynav .datetext")?.textContent === "Mon 14 Dec 2026", null, T);
  await ready(p);
  eq(await p.evaluate(() => window.__state.date), "2026-12-14", "the Track date is the date of the row");
  eq([await isOpen(p), await sumText(p)], [false, "Test a: 7 reps (Exercise A) \u00b7 Test b: 18 seconds (Exercise E) \u00b7 Test c, left: 3 seconds (Exercise G) \u00b7 Test c, right: 4 seconds (Exercise G) \u00b7 Test e: 70.5 kg"], "the card is closed and its summary shows that measure");
  eq([await select(p, "test-a").inputValue(), await inputs(p, "test-e").inputValue()], ["exercise-a", "70.5"], "the form holds that measure");
  eq(await p.evaluate(() => document.activeElement?.dataset.date), "2026-12-14", "the focus is on the row");
  eq(await p.locator(".daynav + .alert + p.sr-only, .sr-only[role=status]").first().innerText(), "Mon 14 Dec 2026", "the live region announces the date");
  await hist(p).first().click();
  await ready(p);
  eq([await p.evaluate(() => window.__dates), await inputs(p, "test-e").inputValue()], [["2026-12-14", "2026-12-20"], "90"], "a mouse press does the same");
  await context.close();
});
await check("M13", "a failed read shows the message in the alert and as a plain line in place of the form and the history; the date bar stays", async () => {
  const { p, context } = await view();
  await ready(p);
  await p.evaluate(() => { window.__fail.read = "unavailable"; });
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  await settled(p, "failed");
  eq(await alertText(p), "The measures did not load. Try again later.", "alert");
  eq(await p.locator("#m-readfail").innerText(), "The measures did not load. Try again later.", "plain line");
  eq([await p.locator("#m-form").count(), await p.locator("#m-history, #m-empty").count(), await p.locator(".daynav").count()], [0, 0, 1], "no form, no history, the bar stays");
  await p.evaluate(() => { window.__fail.read = null; });
  await p.getByRole("button", { name: "Today" }).click();
  await ready(p);
  eq(await alertText(p), "", "the alert goes with the next good read");
  await context.close();
});
await check("M15", "a render that comes from another read gives the same nodes back, with the typed value and the focus", async () => {
  const { p, context } = await view();
  await ready(p);
  await inputs(p, "test-e").fill("9");
  await inputs(p, "test-e").focus();
  await p.keyboard.type("0.5");
  await p.evaluate(() => { const before = window.__inst; window.__show(); window.__same = before === window.__inst; });
  eq(await p.evaluate(() => window.__same), true, "the same instance");
  eq([await inputs(p, "test-e").inputValue(), await p.evaluate(() => document.activeElement?.dataset.id)], ["90.5", "test-e"], "the value and the focus stay");
  await context.close();
});

for (const width of [375, 320]) for (const scheme of ["light", "dark"]) {
  await check("V5", `at ${width} px, ${scheme}: no horizontal scroll, every control at least 44 px, every control inside the form, dark tokens in dark`, async () => {
    const { p, context } = await view({ width, measures: [{ ...BASE, date: "2026-12-14" }, { ...BASE, date: "2026-12-10" }], opts: { colorScheme: scheme } });
    await ready(p);
    await select(p, "test-c").selectOption("exercise-g");
    await inputs(p, "test-c").nth(0).fill("12");
    eq(await overflow(p), 0, "overflow");
    const small = await p.evaluate(() => [...document.querySelectorAll("#app .measure button, #app .measure input, #app .measure select, #app .measure textarea")].filter((e) => e.getBoundingClientRect().height < 44 && e.offsetParent !== null).map((e) => e.tagName + ":" + (e.dataset.id || e.id || e.textContent).slice(0, 12)));
    eq(small, [], "controls under 44 px");
    const outside = await p.evaluate(() => {
      const f = document.getElementById("m-form"), r = f.getBoundingClientRect(), cs = getComputedStyle(f);
      const left = r.left + parseFloat(cs.paddingLeft), right = r.right - parseFloat(cs.paddingRight), bad = [];
      for (const e of f.querySelectorAll("button, input, select, textarea")) { const b = e.getBoundingClientRect(); if (b.width > 0 && (b.left < left - 0.5 || b.right > right + 0.5)) bad.push(`${e.tagName}:${e.dataset.id || e.id}`); }
      return bad;
    });
    eq(outside, [], "controls outside the content box of the form");
    const dark = await p.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return m[0] + m[1] + m[2] < 300; });
    eq(dark, scheme === "dark", "dark tokens");
    await save(p).click(); // refuses nothing here: a valid value
    await p.getByText("Saved.", { exact: true }).waitFor(T);
    eq(await overflow(p), 0, "overflow with the closed card");
    if (width === 375) await shot(p, `measure-${scheme}.png`);
    await context.close();
  });
}
await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
