// Drives T36 to T43, T45 and T47 (scenarios/track/today.md, Added items) on a fixture page: the Today view function of
// src/today-view.ts with a fake day store that the check controls, rendered with the stylesheet of the app, without
// sign-in and without the emulators. Every date is fixed: NOW is the current date of the page, and no check reads the
// real clock (the time of adding comes from the page clock and is only checked to be a number). Set TODAY_SHOTS to a
// folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const cat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
const SHOTS = process.env.TODAY_SHOTS;
const NOW = "2026-12-22"; // a Tuesday: climbing, three habits, no micro exercise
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
  context.setDefaultTimeout(8000);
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
    window.__hold = { read: false, save: false };
    window.__fail = { read: null, save: null };
    // A remove counts as a save: it is held and made to fail with the save switches.
    const settle = (c) => {
      if (c.type === "read") { if (window.__fail.read) c.rej(Object.assign(new Error("read failed"), { code: window.__fail.read })); else c.res(structuredClone(window.__db[c.date] ?? null)); return; }
      if (window.__fail.save) { c.rej(Object.assign(new Error("save failed"), { code: window.__fail.save })); return; }
      if (c.type === "remove") { delete (window.__db[c.date]?.items ?? {})[c.key]; c.res(); return; }
      // As the real store does: the change applies to the item that the server holds now.
      const day = window.__db[c.date] ?? (window.__db[c.date] = { date: c.date, items: {} });
      // As the real store does: a save of an added key that the server does not hold rejects and writes nothing.
      if (c.guard && c.key.startsWith("added:") && !day.items[c.key]) { c.rej(Object.assign(new Error("not found"), { code: "not-found" })); return; }
      c.item = c.change(structuredClone(day.items[c.key] ?? null));
      day.items[c.key] = structuredClone(c.item);
      c.res(structuredClone(c.item));
    };
    window.__settle = (type) => { for (const c of window.__calls.filter((x) => (x.type === type || (type === "save" && x.type === "remove")) && !x.done)) { c.done = true; settle(c); } };
    const call = (type, date, key, change, guard) => new Promise((res, rej) => {
      const c = { type, date, key, change, guard, res, rej, done: false };
      if (change) c.item = change(structuredClone(window.__db[date]?.items[key] ?? null)); // a preview until the save settles
      window.__calls.push(c);
      if (!window.__hold[type === "remove" ? "save" : type]) { c.done = true; settle(c); }
    });
    // The order of saves and reads lives in the store, as in main.ts (orderedStore).
    window.__store = store0 ? null : window.TodayLog.orderedStore({ read: (date) => call("read", date), save: (date, key, change) => call("save", date, key, change, true), add: (date, key, item) => call("save", date, key, (cur) => cur ?? item), remove: (date, key) => call("remove", date, key) });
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
const FB = "exercise:grip-strength:fingerboard", PLANK = "habit:core-plank", ONE = "habit:balance-one-leg-while-brushing-teeth", SQ = "habit:mobility-deep-squat";
const field = (p, key, id) => row(p, key).locator(`input.val[data-field="${id}"]`);
const alertText = (p) => p.locator("#app .t-alert").innerText();
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `today-log-${name}.png`), fullPage: true }); } };
const typeIn = async (loc, text) => { await loc.fill(text); await loc.press("Enter"); };
const PLANK_ADD = "added:habit:core-plank", FIT_ADD = "added:activity:fitness", SQUAT_ADD = "added:exercise:balance:balance-board-squat";
const addBtn = (p, name) => p.getByRole("button", { name, exact: true });
const choice = (p, name) => p.locator(`#app .add-panel:not([hidden]) button.choice`).filter({ hasText: new RegExp(`^${name}$`) });
const choiceTexts = (p) => p.locator("#app .add-panel:not([hidden]) button.choice").allTextContents();
const keys = (p) => p.locator("#app li[data-key]").evaluateAll((ls) => ls.map((l) => l.dataset.key));
const focusedText = (p) => p.evaluate(() => document.activeElement?.textContent ?? "");
const removed = (p) => calls(p, "remove");
const at = (date, over = {}) => view({ now: date, date, ...over });
const addVia = async (p, button, option) => { await addBtn(p, button).click(); await choice(p, option).click(); };
const optionOf = (p, key) => p.locator(`#app .add-panel:not([hidden]) button.choice[data-key="${key}"]`);

await check("T36", "the three add buttons end their parts on a date up to the current date, also on a date without items", async () => {
  const { p, context } = await at("2026-12-21");
  await ready(p);
  eq(await p.locator("#app .addbox button[aria-expanded]").allTextContents(), ["Add activity", "Add habit", "Add micro exercise"], "buttons");
  eq(await p.locator("#app .addbox").evaluateAll((bs) => bs.map((b) => b.previousElementSibling.previousElementSibling.tagName)), ["UL", "UL", "UL"], "each follows the rows of its part");
  eq(await p.locator("#app > p.empty").nth(1).innerText(), "No habits.", "the empty line stays");
  await context.close();
});
await check("T36", "while the day loads the buttons are disabled; after a failed read and on a later date there are none", async () => {
  const b = await view({});
  await ready(b.p);
  await b.p.evaluate(() => { window.__hold.read = true; });
  await b.p.getByRole("button", { name: "Previous day" }).click();
  eq(await state(b.p), "loading", "loading");
  eq(await b.p.locator("#app .addbox button[aria-expanded]:disabled").count(), 3, "disabled while loading");
  await b.p.evaluate(() => { window.__hold.read = false; window.__fail.read = "unavailable"; window.__settle("read"); });
  await b.p.waitForFunction(() => document.querySelector(".daynav")?.dataset.log === "failed", null, T);
  eq(await b.p.locator("#app .addbox:not([hidden])").count(), 0, "none after a failed read");
  eq((await saved(b.p)).length, 0, "no write");
  await b.context.close();
  const l = await view({ date: "2026-12-23" });
  await l.p.waitForSelector(".daynav");
  eq(await state(l.p), "none", "later date");
  eq(await l.p.locator("#app .addbox:not([hidden])").count(), 0, "no add button on a later date");
  eq(await l.p.locator("#app button.rm").count(), 0, "no remove button");
  await l.context.close();
});
await check("T37", "Add activity lists the types that the date does not plan; a pick adds a ticked row with the mark and a remove button, saved at once; the choice closes and the focus stays", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await addBtn(p, "Add activity").click();
  eq(await addBtn(p, "Add activity").getAttribute("aria-expanded"), "true", "open");
  eq(await choiceTexts(p), ["Fitness"], "Tuesday plans Climbing");
  await choice(p, "Fitness").click();
  await waitSaves(p, 1);
  const s = await saved(p);
  eq(s.length, 1, "one save");
  eq([s[0][0], s[0][1], s[0][2].done, s[0][2].exercise, s[0][2].values, typeof s[0][2].added], [NOW, FIT_ADD, true, null, [], "number"], "the saved item");
  await row(p, FIT_ADD).waitFor(T);
  eq((await keys(p)).slice(0, 2), ["activity:climbing", FIT_ADD], "after the planned row");
  eq(await row(p, FIT_ADD).getByRole("checkbox").isChecked(), true, "starts ticked");
  eq(await row(p, FIT_ADD).locator(".tag.added").innerText(), "Added", "mark");
  eq(await row(p, FIT_ADD).getByRole("button", { name: "Remove Fitness" }).count(), 1, "remove button");
  eq(await row(p, FIT_ADD).locator("input.val").count(), 0, "an activity has a tick only");
  eq(await row(p, FIT_ADD).locator("a").count(), 0, "no Session link on fitness");
  eq(await addBtn(p, "Add activity").getAttribute("aria-expanded"), "false", "closed");
  eq(await p.locator("#app .add-panel:not([hidden])").count(), 0, "no open choice");
  eq(await focusedText(p), "Add activity", "focus stays on the button");
  await context.close();
  const m = await at("2026-12-21"); // Monday: no activity
  await ready(m.p);
  await addBtn(m.p, "Add activity").click();
  eq(await choiceTexts(m.p), ["Climbing", "Fitness"], "Monday offers both");
  await choice(m.p, "Climbing").click();
  await row(m.p, "added:activity:climbing").waitFor(T);
  eq(await row(m.p, "added:activity:climbing").getByRole("link", { name: "Session" }).count(), 1, "an added Climbing has the Session link");
  await m.context.close();
  const r = await at("2027-01-29"); // a re-test date
  await ready(r.p);
  await addBtn(r.p, "Add activity").click();
  eq(await choiceTexts(r.p), ["Climbing", "Fitness"], "a re-test date offers both");
  await r.context.close();
});
await check("T38", "Add habit lists the habits of Program in order, on a date that plans none; a pick adds an unticked row with the mark, remove, its field and no dose", async () => {
  const { p, context } = await at("2026-12-14");
  await ready(p);
  await addBtn(p, "Add habit").click();
  eq(await choiceTexts(p), ["One leg while brushing teeth", "Plank", "Deep squat"], "choice");
  await choice(p, "Plank").click();
  await row(p, PLANK_ADD).waitFor(T);
  eq(await row(p, PLANK_ADD).getByRole("checkbox").isChecked(), false, "unticked");
  eq(await row(p, PLANK_ADD).locator(".tag.added").innerText(), "Added", "mark");
  eq(await row(p, PLANK_ADD).getByRole("button", { name: "Remove Plank" }).count(), 1, "remove");
  eq(await row(p, PLANK_ADD).locator(`input[aria-label="Plank (seconds)"]`).count(), 1, "field");
  eq(await row(p, PLANK_ADD).locator(".t-dose").count(), 0, "no dose: the plan does not start Plank on that date");
  eq(await p.locator("#app > p.empty").nth(1).isHidden(), true, "the empty line of Habits is gone");
  eq((await saved(p))[0][2].exercise, "plank", "exercise id stored");
  eq(await p.locator("#app select").count(), 0, "no select");
  await context.close();
});
await check("T39", "Add micro exercise lists groups in Program order, the steps in set order; a pick adds a row with the exercise, its side quest, its field and no select", async () => {
  const { p, context } = await at("2026-12-21");
  await ready(p);
  await addBtn(p, "Add micro exercise").click();
  const groups = await p.locator("#app .add-group").evaluateAll((gs) => gs.map((g) => [g.getAttribute("aria-label"), [...g.querySelectorAll("button.choice")].length]));
  eq(groups, [["Balance", 5], ["Push-up", 4], ["Pull-up", 5], ["Grip strength", 1]], "groups and step counts");
  eq((await choiceTexts(p)).slice(0, 3), ["Balance board", "Balance board squat", "Slackline — standing"], "set order");
  eq((await choiceTexts(p)).slice(-1), ["Weighted fingerboard"], "last");
  await choice(p, "Balance board squat").click();
  await row(p, SQUAT_ADD).waitFor(T);
  eq(await row(p, SQUAT_ADD).locator(".t-note").first().innerText(), "Balance", "side quest name");
  eq(await row(p, SQUAT_ADD).getByRole("checkbox").isChecked(), false, "unticked");
  eq(await row(p, SQUAT_ADD).locator(`input[aria-label="Balance board squat (reps)"]`).count(), 1, "field");
  eq(await row(p, SQUAT_ADD).locator("select, [role=combobox], [role=listbox]").count(), 0, "no pick list in the row");
  eq((await saved(p))[0].slice(0, 2), ["2026-12-21", SQUAT_ADD], "key");
  eq((await saved(p))[0][2].exercise, "balance-board-squat", "exercise id");
  await context.close();
});
await check("T39", "an added row of an exercise that the plan holds on the date shows its dose", async () => {
  const { p, context } = await at("2026-12-20");
  await ready(p);
  await addVia(p, "Add micro exercise", "Dead hang");
  await row(p, "added:exercise:pull-up:dead-hang").waitFor(T);
  eq(await row(p, "added:exercise:pull-up:dead-hang").locator(".t-dose").innerText(), "3 reps", "dose");
  eq(await row(p, "added:exercise:pull-up:dead-hang").locator("input.val").count(), 3, "three rep fields");
  eq(await row(p, "exercise:pull-up:dead-hang").locator("input.val").count(), 3, "the planned row is unchanged");
  await context.close();
});
await check("T40", "an item that the date plans is a second round: its own tick and field; once per date", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await addVia(p, "Add habit", "Plank");
  await row(p, PLANK_ADD).waitFor(T);
  eq((await keys(p)).slice(1), ["habit:balance-one-leg-while-brushing-teeth", "habit:core-plank", "habit:mobility-deep-squat", PLANK_ADD], "after all planned habits");
  eq(await row(p, PLANK_ADD).locator(".t-dose").innerText(), "1 × 30 s", "the dose of the date");
  await typeIn(field(p, PLANK_ADD, "seconds:1:-"), "40");
  await waitSaves(p, 2);
  eq(await field(p, "habit:core-plank", "seconds:1:-").inputValue(), "", "a value in the added row does not change the planned row");
  eq(await row(p, "habit:core-plank").getByRole("checkbox").isChecked(), false, "planned row still unticked");
  eq(await row(p, PLANK_ADD).getByRole("checkbox").isChecked(), true, "added row ticked by its value");
  await addBtn(p, "Add habit").click();
  eq(await optionOf(p, PLANK_ADD).isDisabled(), true, "the item is disabled in the choice");
  await optionOf(p, PLANK_ADD).click({ force: true, timeout: 500 }).catch(() => {});
  eq((await saved(p)).length, 2, "no third save");
  eq((await keys(p)).filter((k) => k === PLANK_ADD).length, 1, "one added row");
  await context.close();
});
await check("T41", "an added habit starts unticked and a value ticks it; unticking keeps the row and its values", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await addVia(p, "Add habit", "Deep squat");
  const k = "added:habit:mobility-deep-squat";
  await row(p, k).waitFor(T);
  eq(await row(p, k).getByRole("checkbox").isChecked(), false, "unticked");
  await typeIn(field(p, k, "seconds:1:-"), "20");
  await waitSaves(p, 2);
  eq(await row(p, k).getByRole("checkbox").isChecked(), true, "a value ticks it");
  await row(p, k).getByRole("checkbox").uncheck();
  await waitSaves(p, 3);
  eq(await row(p, k).count(), 1, "the row stays");
  eq(await field(p, k, "seconds:1:-").inputValue(), "20", "values stay");
  const it = (await stored(p, NOW)).items[k];
  eq([it.done, it.values.length, typeof it.added], [false, 1, "number"], "stored: unticked with its value, and the time of adding stays");
  await context.close();
});
await check("T42", "remove deletes the item with its tick and values, enables its option again, keeps the others, and moves the focus to the add button; a planned row has no remove button", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await addVia(p, "Add habit", "Plank");
  await row(p, PLANK_ADD).waitFor(T);
  await addVia(p, "Add habit", "Deep squat");
  await row(p, "added:habit:mobility-deep-squat").waitFor(T);
  await typeIn(field(p, PLANK_ADD, "seconds:1:-"), "40");
  await waitSaves(p, 3);
  eq(await row(p, "habit:core-plank").getByRole("button").count(), 0, "a planned row has no button");
  await row(p, PLANK_ADD).getByRole("button", { name: "Remove Plank" }).click();
  await p.waitForFunction(() => !document.querySelector('li[data-key="added:habit:core-plank"]'), null, T);
  eq((await removed(p)).map((c) => [c[0], c[1]]), [[NOW, PLANK_ADD]], "one remove call");
  eq(Object.keys((await stored(p, NOW)).items), ["added:habit:mobility-deep-squat"], "the key left the record; the other item stays");
  eq((await keys(p)).filter((x) => x.startsWith("added:")), ["added:habit:mobility-deep-squat"], "other added row stays");
  eq(await focusedText(p), "Add habit", "focus on the add button");
  await addBtn(p, "Add habit").click();
  eq(await optionOf(p, PLANK_ADD).isDisabled(), false, "the option is enabled again");
  await context.close();
});
await check("T43", "added items show after the planned rows in the order of adding, with their tick and values, also without a tick or a value; another date shows none", async () => {
  const db = { [NOW]: { date: NOW, items: {
    "added:habit:core-plank": { done: false, exercise: "plank", values: [], added: 300 },
    [SQUAT_ADD]: { done: true, exercise: "balance-board-squat", values: [{ unit: "reps", rep: 1, side: null, value: 8 }], added: 100 },
    "added:habit:mobility-deep-squat": { done: true, exercise: "deep-squat", values: [{ unit: "seconds", rep: 1, side: null, value: 20 }], added: 200 },
    [FIT_ADD]: { done: true, exercise: null, values: [], added: 50 },
    "habit:core-plank": { done: true, exercise: "plank", values: [] } } } };
  const { p, context } = await view({ db });
  await ready(p);
  eq(await keys(p), ["activity:climbing", FIT_ADD, "habit:balance-one-leg-while-brushing-teeth", "habit:core-plank", "habit:mobility-deep-squat", "added:habit:mobility-deep-squat", "added:habit:core-plank", SQUAT_ADD], "order");
  eq(await field(p, "added:habit:mobility-deep-squat", "seconds:1:-").inputValue(), "20", "value");
  eq(await row(p, "added:habit:mobility-deep-squat").getByRole("checkbox").isChecked(), true, "tick");
  eq(await row(p, "added:habit:core-plank").getByRole("checkbox").isChecked(), false, "no tick, no value, still shown");
  eq(await row(p, SQUAT_ADD).locator("input.val").inputValue(), "8", "reps");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  eq((await keys(p)).filter((k) => k.startsWith("added:")), [], "another date shows none");
  await context.close();
});
await check("T45", "a failed add shows the alert and no row; a failed remove keeps the row; a second press during a save changes nothing", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await p.evaluate(() => { window.__fail.save = "unavailable"; });
  await addVia(p, "Add habit", "Plank");
  await p.waitForFunction(() => document.querySelector("#app .t-alert")?.textContent, null, T);
  eq(await alertText(p), "Not saved. Check the connection and try again.", "alert");
  eq(await row(p, PLANK_ADD).count(), 0, "no row");
  eq(await stored(p, NOW), null, "nothing stored");
  await addBtn(p, "Add habit").click();
  eq(await optionOf(p, PLANK_ADD).isDisabled(), false, "the option is enabled after the failure");
  await p.keyboard.press("Escape");
  await p.evaluate(() => { window.__fail.save = null; window.__hold.save = true; });
  await addVia(p, "Add habit", "Plank");
  await addBtn(p, "Add habit").click();
  eq(await optionOf(p, PLANK_ADD).isDisabled(), true, "disabled while the save runs");
  await optionOf(p, PLANK_ADD).click({ force: true, timeout: 500 }).catch(() => {});
  eq((await saved(p)).length, 2, "two calls in all: the failed one and this one");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await row(p, PLANK_ADD).waitFor(T);
  await p.evaluate(() => { window.__fail.save = "permission-denied"; });
  await row(p, PLANK_ADD).getByRole("button", { name: "Remove Plank" }).click();
  await p.waitForFunction(() => /Try again later/.test(document.querySelector("#app .t-alert")?.textContent ?? ""), null, T);
  eq(await row(p, PLANK_ADD).count(), 1, "the row stays");
  eq(await row(p, PLANK_ADD).getByRole("button", { name: "Remove Plank" }).isEnabled(), true, "remove can be pressed again");
  await context.close();
});
await check("T49", "while the remove of an added row runs its tick and fields are disabled, so no save starts for it; the item stays removed", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await addVia(p, "Add habit", "Plank");
  await row(p, PLANK_ADD).waitFor(T);
  await p.evaluate(() => { window.__hold.save = true; });
  await row(p, PLANK_ADD).getByRole("button", { name: "Remove Plank" }).click();
  eq((await removed(p)).length, 1, "the remove runs");
  eq(await row(p, PLANK_ADD).getByRole("checkbox").isDisabled(), true, "tick disabled");
  eq(await row(p, PLANK_ADD).locator("input.val:not(:disabled)").count(), 0, "fields disabled");
  await row(p, PLANK_ADD).getByRole("checkbox").click({ force: true, timeout: 500 }).catch(() => {});
  eq((await saved(p)).length, 1, "no save besides the add");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await p.waitForFunction(() => !document.querySelector('li[data-key="added:habit:core-plank"]'), null, T);
  eq(Object.keys((await stored(p, NOW))?.items ?? {}), [], "nothing stored after the remove");
  await context.close();
});
await check("T45", "a read of the date waits for the add that still runs", async () => {
  const { p, context } = await at("2026-12-22");
  await ready(p);
  await p.evaluate(() => { window.__hold.save = true; });
  await addVia(p, "Add habit", "Plank");
  await p.getByRole("button", { name: "Previous day" }).click();
  await ready(p);
  await p.getByRole("button", { name: "Today", exact: true }).click();
  await p.waitForTimeout(200);
  eq(await state(p), "loading", "waits");
  eq(await p.locator("#app input:not(:disabled)").count(), 0, "ticks and fields stay disabled");
  await p.evaluate(() => { window.__hold.save = false; window.__settle("save"); });
  await ready(p);
  eq(await row(p, PLANK_ADD).count(), 1, "the saved add shows after the wait");
  await context.close();
});
await check("T47", "375 and 320 px, light and dark: no horizontal scroll, no cut-off, add buttons, options and remove buttons at least 44 px high", async () => {
  const db = { [NOW]: { date: NOW, items: {
    [FIT_ADD]: { done: true, exercise: null, values: [], added: 1 },
    "added:habit:mobility-deep-squat": { done: true, exercise: "deep-squat", values: [{ unit: "seconds", rep: 1, side: null, value: 20 }], added: 2 },
    [SQUAT_ADD]: { done: false, exercise: "balance-board-squat", values: [], added: 3 },
    "added:exercise:pull-up:scapular-pulls": { done: false, exercise: "scapular-pulls", values: [], added: 4 },
    "added:exercise:grip-strength:fingerboard": { done: true, exercise: "fingerboard", values: [{ unit: "seconds", rep: 1, side: "left", value: 7 }], added: 5 } } } };
  for (const scheme of ["light", "dark"]) for (const width of [375, 320]) {
    const { p, context } = await view({ width, db, opts: { colorScheme: scheme } });
    await ready(p);
    await shot(p, `rows-${width}-${scheme}`);
    await addBtn(p, "Add micro exercise").click();
    eq(await overflow(p) <= 0, true, `no horizontal scroll at ${width} ${scheme} (open choice)`);
    const small = await p.locator("#app .addbox > button, #app .add-panel:not([hidden]) button.choice, #app button.t-rm").evaluateAll((bs) => bs.filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent));
    eq(small, [], "controls of at least 44 px");
    const cut = await p.locator("#app .add-panel:not([hidden]) button.choice, #app .t-name, #app .tag.added").evaluateAll((ns) => ns.filter((n) => n.getBoundingClientRect().right > window.innerWidth + 0.5 || n.getBoundingClientRect().left < -0.5).map((n) => n.textContent));
    eq(cut, [], "nothing cut off");
    await shot(p, `choice-${width}-${scheme}`);
    await p.keyboard.press("Escape");
    await addBtn(p, "Add habit").click();
    await shot(p, `habit-choice-${width}-${scheme}`);
    await context.close();
  }
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
