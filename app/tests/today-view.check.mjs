// Drives T1, T9 to T13, T16, T52 and S19 (scenarios/track/) on a fixture page: the Today view function from
// src/today-view.ts, bundled and rendered with the stylesheet of the app, without sign-in and without the emulators.
// Every date is fixed: no check reads the real clock. The planned work itself is checked in today-data.check.mjs.
// The signed-in run is in today.check.mjs. Set TODAY_SHOTS to a folder to write screenshots (375 px, light and dark).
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

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "today-view-"));
const bundle = async (entry, name, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, name, formats: ["iife"], fileName: file } } });
  return join(out, file, `${file}.iife.js`);
};
const viewJs = await bundle("today-view.ts", "TodayView", "tv");
const keepJs = await bundle("keep-focus.ts", "KeepFocus", "kf");
const routesJs = await bundle("routes.ts", "Routes", "rt");

const browser = await launchOffline(chromium);
// A page as the app has it: the bar, then the view. `state` plays the part of main.ts: it keeps the browsed date, and
// `show()` renders again from it, as a render from another read does. NOW is the current date of the page.
const view = async (plan, date, opts = {}, catalog = cat, width = 375) => {
  const context = await browser.newContext({ viewport: { width, height: 740 }, ...opts });
  const p = await context.newPage();
  p.errors = [];
  p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="bar"></div><main class="wrap"><section id="app"></section></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  for (const f of [viewJs, keepJs, routesJs]) await p.addScriptTag({ path: f });
  await p.evaluate(([pl, c, d]) => {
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
    window.__now = d;
    window.__state = { date: null };
    window.__show = () => {
      const h = mk("h1", { className: "view-title", textContent: "Today" });
      const kids = pl ? window.TodayView.renderToday({ plan: pl, cat: c, date: window.__state.date ?? window.__now, now: window.__now, onDate: (x) => { window.__state.date = x; } }) : [window.TodayView.renderNoToday()];
      window.KeepFocus.replaceKeepingFocus(document.getElementById("app"), [h, ...kids]);
    };
    window.__show();
  }, [plan, catalog, date]);
  return { p, context };
};
const dateText = (p) => p.locator(".daynav .datetext").innerText();
// The parts: heading, then the rows (name, note, dose) or the text of an empty part.
const parts = (p) => p.locator("#app > h2").evaluateAll((hs) => hs.map((h) => {
  const ul = h.nextElementSibling, empty = ul.nextElementSibling;
  const rows = [...ul.querySelectorAll(":scope > li")].map((li) => [li.querySelector(".t-name")?.textContent ?? null, li.querySelector(".t-note")?.textContent ?? null, li.querySelector(".t-dose")?.textContent ?? null]);
  return [h.textContent, rows, empty && !empty.hidden ? empty.textContent : null];
}));
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (p, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `today-show-${name}.png`), fullPage: true }); } };

const ONE = ["Exercise G", null, null], PLANK = ["Exercise H", null, "1 × 30 s"], SQUAT = ["Exercise I", null, "1 × 60 s"];
const WANT = {
  "2026-12-20": [["Activity", [["Fitness", "Focus B", null]], null], ["Habits", [ONE, PLANK], null], ["Micro exercises", [["Exercise A", "Set B", "3 reps"]], null]],
  "2026-12-22": [["Activity", [["Climbing", "Technique", null]], null], ["Habits", [ONE, PLANK, SQUAT], null], ["Micro exercises", [], "No micro exercises."]],
  "2026-12-25": [["Activity", [["No activity", null, null]], null], ["Habits", [ONE, PLANK, SQUAT], null], ["Micro exercises", [["Exercise B", "Set A", "3 reps"]], null]],
  "2027-01-06": [["Activity", [["Fitness", "Focus A", null]], null], ["Habits", [ONE, PLANK, SQUAT], null], ["Micro exercises", [["Exercise E", "Set C", null], ["Exercise F", "Set C", null], ["Exercise A", "Set B", "3 reps"]], null]],
  "2027-01-29": [["Activity", [["Test", null, null]], null], ["Habits", [ONE, PLANK, SQUAT], null], ["Micro exercises", [["Exercise E", "Set C", null], ["Exercise F", "Set C", null], ["Exercise J", "Set D", null]], null]],
};

await check("T1", "Today has the heading, the date bar and the parts Activity, Habits and Micro exercises on the current date; no placeholder", async () => {
  const { p, context } = await view(real, "2026-12-20");
  eq(await p.locator("#app > h1").allTextContents(), ["Today"], "h1");
  eq(await dateText(p), "Sun 20 Dec 2026", "date");
  eq(await p.locator("#app > h2").allTextContents(), ["Activity", "Habits", "Micro exercises"], "parts");
  const t = await p.locator("#app").innerText();
  for (const w of ["later version", "Measure", "Session", "Training"]) if (t.includes(w)) throw new Error(`shows "${w}"`);
  await context.close();
});

for (const [id, date] of [["T3", "2026-12-22"], ["T4", "2026-12-25"], ["T5", "2027-01-06"], ["T6", "2027-01-29"]]) {
  await check(id, `${date}: the page shows the activity, the habits and the micro exercises of the date`, async () => {
    const { p, context } = await view(real, date);
    eq(id === "T6" ? (await parts(p)).slice(0, 1) : await parts(p), id === "T6" ? WANT[date].slice(0, 1) : WANT[date], "parts");
    const t = await p.locator("#app").innerText();
    if (id === "T6") for (const w of ["Holiday minimum", "Full logging", "Monthly review"]) if (t.includes(w)) throw new Error(`a note, test or skip shows: "${w}"`);
    await context.close();
  });
}

await check("T9", "Previous day, Next day and Today go to the date; the pressed button keeps the focus; no checkbox, no select and no other field than the date input (without a store: no tick, no field)", async () => {
  const { p, context } = await view(real, "2026-12-20");
  eq(await p.locator("#app button:visible").allTextContents(), ["‹", "›", "Today"], "buttons");
  eq(await p.locator("#app button:visible").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label"))), ["Previous day", "Next day", null], "labels");
  if (await p.locator("#app input:not(.datepick input), #app select, #app textarea, #app a, #app [contenteditable]").count()) throw new Error("another control");
  eq(await p.locator("#app input").evaluateAll((is) => is.map((i) => i.type)), ["date"], "the one input");
  const focused = () => p.evaluate(() => document.activeElement?.getAttribute("data-keep"));
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await dateText(p), "Mon 21 Dec 2026", "next");
  eq(await focused(), "next", "focus after next");
  eq((await parts(p))[0][1], [["No activity", null, null]], "Monday");
  await p.getByRole("button", { name: "Next day" }).click();
  eq([await dateText(p), (await parts(p))[0][1]], ["Tue 22 Dec 2026", [["Climbing", "Technique", null]]], "Tuesday");
  await p.getByRole("button", { name: "Previous day" }).click();
  await p.getByRole("button", { name: "Previous day" }).click();
  eq(await dateText(p), "Sun 20 Dec 2026", "back");
  eq(await focused(), "prev", "focus after previous");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Today", exact: true }).click();
  eq(await dateText(p), "Sun 20 Dec 2026", "today");
  eq(await focused(), "today", "focus after Today");
  // Keyboard: Enter on the focused button works.
  await p.getByRole("button", { name: "Next day" }).focus();
  await p.keyboard.press("Enter");
  eq(await dateText(p), "Mon 21 Dec 2026", "Enter");
  await context.close();
});

await check("T52", "a press on the date opens the native picker: the date input lies over the date text; a pick shows the date and its work, keeps the focus and announces it; an empty pick changes nothing", async () => {
  const { p, context } = await view(real, "2026-12-20");
  const input = p.getByLabel("Choose a date", { exact: true });
  eq(await input.getAttribute("type"), "date", "type");
  eq(await input.inputValue(), "2026-12-20", "value");
  const box = await input.boundingBox(), pick = await p.locator(".datepick").boundingBox();
  eq([box.x, box.y, box.width, box.height], [pick.x, pick.y, pick.width, pick.height], "the input covers .datepick");
  await input.fill("2026-12-22");
  eq(await dateText(p), "Tue 22 Dec 2026", "picked");
  eq((await parts(p))[0][1], [["Climbing", "Technique", null]], "work of the picked date");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "date", "focus stays on the date control");
  eq(await p.locator("[role=status]").first().innerText(), "Tue 22 Dec 2026", "announced");
  await input.fill("2027-03-01"); // a future date
  eq(await dateText(p), "Mon 1 Mar 2027", "future");
  await input.fill("2026-12-22");
  await input.fill(""); // the empty pick
  eq(await dateText(p), "Tue 22 Dec 2026", "empty pick keeps the date");
  eq(await input.inputValue(), "2026-12-22", "the input shows the kept date again");
  await input.fill("0002-12-23"); // a half-typed year
  eq(await dateText(p), "Tue 22 Dec 2026", "a year before 1000 keeps the date");
  eq(await input.inputValue(), "2026-12-22", "the input shows the kept date after a year before 1000");
  await p.evaluate(() => window.__show()); // a render from another read
  eq(await dateText(p), "Tue 22 Dec 2026", "after the render");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "date", "focus after the render");
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await input.inputValue(), "2026-12-23", "a button step moves the input");
  await context.close();
});

await check("T10", "a render from another read keeps the browsed date and the focus on the date control; starting again shows the current date", async () => {
  const { p, context } = await view(real, "2026-12-20");
  await p.getByRole("button", { name: "Next day" }).click();
  await p.getByRole("button", { name: "Next day" }).click();
  eq(await dateText(p), "Tue 22 Dec 2026", "browsed");
  await p.evaluate(() => window.__show()); // main.ts renders again: new nodes, same state
  eq(await dateText(p), "Tue 22 Dec 2026", "after the render");
  eq(await p.evaluate(() => document.activeElement?.getAttribute("data-keep")), "next", "focus after the render");
  eq((await parts(p))[0][1], [["Climbing", "Technique", null]], "parts after the render");
  await p.evaluate(() => { window.__state.date = null; window.__show(); }); // the Track date resets in main.ts when the group Track is left
  eq(await dateText(p), "Sun 20 Dec 2026", "after leaving");
  await context.close();
});

await check("T11", 'without a plan the page says "No Plan data yet." and has no date bar; an item that the Catalog lacks shows its id and writes a console error', async () => {
  const none = await view(null, "2026-12-20");
  eq(await none.p.locator("#app").innerText(), "Today\n\nNo Plan data yet.", "text");
  if (await none.p.locator(".daynav, #app button").count()) throw new Error("a date bar without a plan");
  await none.context.close();
  const c = structuredClone(cat);
  c.exercises = c.exercises.filter((e) => e.id !== "exercise-a");
  const { p, context } = await view(real, "2026-12-20", {}, c);
  eq((await parts(p))[2][1], [["exercise-a", "Set B", "3 reps"]], "micro");
  eq((await parts(p))[0][1], [["Fitness", "Focus B", null]], "activity");
  if (!p.errors.some((e) => e.includes("exercise-a"))) throw new Error(`no console error: ${JSON.stringify(p.errors)}`);
  await context.close();
});

await check("T12", "a date with no habit and no micro exercise says so under the headings", async () => {
  const { p, context } = await view(real, "2026-12-11");
  eq(await parts(p), [["Activity", [["No activity", null, null]], null], ["Habits", [], "No habits."], ["Micro exercises", [], "No micro exercises."]], "parts");
  await context.close();
});

await check("T13", "no horizontal scroll at 375 and 320 px, with the longest titles; in dark the dark tokens show", async () => {
  const c = structuredClone(cat);
  const long = "A very long exercise title that has to wrap inside the row on a narrow phone screen";
  c.exercises.find((e) => e.id === "exercise-a").title = long;
  c.exercises.find((e) => e.id === "exercise-h").title = long;
  c.side_quest_sets.find((x) => x.id === "set-b").title = "Set B with a long name of the side quest";
  for (const width of [375, 320]) {
    for (const plan of [cat, c]) {
      for (const date of Object.keys(WANT)) {
        const { p, context } = await view(real, date, {}, plan, width);
        const o = await overflow(p);
        if (o > 0) throw new Error(`${date} at ${width}: overflows by ${o}px`);
        const cut = await p.locator(".daynav button, .daynav .datetext").evaluateAll((es) => es.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
        if (cut.length) throw new Error(`${date} at ${width}: cut off ${cut}`);
        await context.close();
      }
    }
  }
  // The real plan and the real Catalog only have to render without overflow (structure, no literal row).
  const realPlan = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
  const realCat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
  for (const width of [375, 320]) for (const date of Object.keys(WANT)) {
    const r = await view(realPlan, date, {}, realCat, width);
    const o = await overflow(r.p);
    if (o > 0) throw new Error(`real data, ${date} at ${width}: overflows by ${o}px`);
    await r.context.close();
  }
  const { p, context } = await view(real, "2027-01-06", { colorScheme: "dark" });
  const r = await p.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, row: getComputedStyle(document.querySelector("#app ul.ticks")).backgroundColor }));
  if (r.bg !== "rgb(26, 26, 26)" || r.row === "rgb(255, 255, 255)") throw new Error(JSON.stringify(r));
  eq(await overflow(p), 0, "dark overflow");
  await context.close();
});

await check("T16", "a row is a list item with the name, the note and the dose in their own elements, and wraps at 320 px", async () => {
  const { p, context } = await view(real, "2027-01-06", {}, cat, 320);
  const r = await p.locator("#app ul.ticks > li").evaluateAll((ls) => ls.map((l) => ({ tag: l.tagName, display: getComputedStyle(l).display, wrap: getComputedStyle(l).flexWrap, kids: [...l.children].map((k) => k.className) })));
  for (const x of r) if (x.tag !== "LI" || x.display !== "flex" || x.wrap !== "wrap" || x.kids[0] !== "t-item") throw new Error(JSON.stringify(x));
  await context.close();
});

// Screenshots for the run file: 375 px, light and dark, with the app bar in view.
if (SHOTS) {
  for (const scheme of ["light", "dark"]) {
    for (const [name, date] of [["2026-12-20", "2026-12-20"], ["2026-12-22", "2026-12-22"], ["2027-01-06", "2027-01-06"], ["2027-01-29", "2027-01-29"]]) {
      const { p, context } = await view(real, date, { colorScheme: scheme });
      await shot(p, `${name}-${scheme}`);
      await context.close();
    }
  }
}

await check("S19", 'only the row of a climbing activity has the link "Session" to #session, outside the label of the tick, and the link shows on a later date too', async () => {
  for (const [d, link] of [["2026-12-22", true], ["2026-12-20", false], ["2027-01-05", true]]) {
    const { p, context } = await view(real, d);
    const found = await p.locator("#app > h2", { hasText: "Activity" }).evaluate((h) => [...h.nextElementSibling.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href"), !!a.closest("label")]));
    eq(found, link ? [["Session", "#session", false]] : [], d);
    await context.close();
  }
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
