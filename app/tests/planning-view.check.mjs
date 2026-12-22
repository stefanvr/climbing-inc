// Drives P33 to P38, P44, P45, P48 and P50 (scenarios/plan.md) on a fixture page: the Planning view function from src/plan-view.ts,
// bundled and rendered with the stylesheet of the app, without sign-in and without the emulators.
// The signed-in run of the same view is in plan.check.mjs. Set PLANNING_SHOTS to a folder to write screenshots.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXPECTED } from "./fixtures/plan/planning-rows.mjs";
import { fixtureCatalog, fixturePlan, fixtureTraining } from "./lib/plan-fixture.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
import { launchOffline } from "./lib/offline.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
// P1 (architecture.md): the rows are checked on the plan fixture (generic items, fixtures/plan/). The real plan only has to render:
// it passes the layout checks (no control, no overflow, the dark tokens), with no literal row.
const real = fixturePlan();
const cat = fixtureCatalog();
const training = fixtureTraining();
const realPlan = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const realCat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
const realTraining = JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
const REAL_DATA = { program: realPlan.program, cat: realCat, training: realTraining };
const SHOTS = process.env.PLANNING_SHOTS;

let failed = 0;
const check = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "plan-view-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "plan-view.ts", name: "PlanView", formats: ["iife"], fileName: "pv" } } });
const bundle = join(out, "pv.iife.js");

const browser = await launchOffline(chromium);
const view = async (planning, now, opts = {}, data = { program: real.program, cat, training }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 }, ...opts });
  const p = await context.newPage();
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: bundle });
  await p.evaluate(([pl, prog, c, d, t]) => {
    const h = document.createElement("h1");
    h.className = "view-title";
    h.textContent = "Planning";
    document.getElementById("app").replaceChildren(h, ...window.PlanView.renderPlanning(pl, prog, c, d, t));
  }, [planning, data.program, data.cat, now, data.training]);
  return { p, context };
};
const cards = (p) => p.locator("#app > div.week").evaluateAll((cs) => cs.map((c) => ({
  heading: c.querySelector("h3").firstChild.textContent.trim(),
  mark: c.querySelector("h3 .mark")?.textContent ?? null,
  current: c.getAttribute("aria-current"),
  head: [...c.querySelectorAll("thead th")].map((h) => h.textContent),
  rows: [...c.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.textContent)),
  tags: [...c.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.tagName).join()),
  drills: [...c.querySelectorAll(".drills li, .drills p")].map((x) => x.textContent),
  drillsHeading: c.querySelector(".drills h4")?.textContent ?? null,
  tables: c.querySelectorAll("table").length,
})));

// The fixture: every kind of change, a dose with an edge and a weight, notes that end in the same and in another week,
// a test with no text, a skip, and a week without an item (Mon 8 Mar).
const fx = {
  activations: [
    { id: "a1", date: "2027-03-01", change: "start", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 3 } },
    { id: "a2", date: "2027-03-02", change: "start", side_quest: "set-e", habit: "habit-b", dose: { reps: 1, target: 30 } },
    { id: "a3", date: "2027-03-03", change: "start", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 3, edge_mm: 20, kg: 10 } },
    { id: "a4", date: "2027-03-04", change: "dose", side_quest: "set-e", habit: "habit-b", dose: { reps: 2, target: 45 } },
    { id: "a5", date: "2027-03-05", change: "dose", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 4, kg: 12 } },
    { id: "a6", date: "2027-03-06", change: "stop", side_quest: "set-b", exercise: "exercise-a" },
    { id: "a7", date: "2027-03-15", change: "start", side_quest: "set-c", habit: "habit-a" },
    { id: "a8", date: "2027-03-16", change: "start", side_quest: "set-d", exercise: "exercise-j", dose: { reps: 1 } },
  ],
  entries: [
    { id: "n1", kind: "note", from: "2027-03-03", until: "2027-03-04", text: "Short note" },
    { id: "n2", kind: "note", from: "2027-03-05", until: "2027-03-10", text: "Long note" },
    { id: "n3", kind: "note", from: "2027-03-07", text: "Open note." },
    { id: "e1", kind: "skip", from: "2027-03-06", text: "Weekend skip" },
    { id: "e2", kind: "test", from: "2027-03-05" },
  ],
};
// P50: the notes stand first in the week (date order among them), then the other rows in date order.
const FX_WEEK1 = [
  ["Wed", "Short note, until Thu."],
  ["Fri", "Long note, until Wed 10 Mar."],
  ["Sun", "Open note."],
  ["Mon", "Start Exercise A in Set B, 3 reps"],
  ["Tue", "Start Exercise H (habit), 1 × 30 s"],
  ["Wed", "Start Exercise B in Set A, 3 reps, 20 mm edge, 10 kg per hand"],
  ["Thu", "Exercise H (habit): 2 × 45 s"],
  ["Fri", "Exercise B in Set A: 4 reps, 12 kg per hand"],
  ["Fri", "Test."],
  ["Sat", "Stop Exercise A in Set B"],
  ["Sat", "Weekend skip."],
];


await check("P33", "Planning shows one card per week with an item, in date order: heading with the week label, table Day and Change; a week without an item has no card", async () => {
  const { p, context } = await view(fx, "2027-02-01");
  const heads = (await cards(p)).map((c) => c.heading);
  if (JSON.stringify(heads) !== JSON.stringify(["Week of Mon 1 Mar (A)", "Week of Mon 15 Mar (A)"])) throw new Error(`cards: ${JSON.stringify(heads)}`);
  const c = (await cards(p))[0];
  if (JSON.stringify(c.head) !== JSON.stringify(["Day", "Change"])) throw new Error(`head: ${c.head}`);
  if (!(await p.locator("#app > div.week.ex > div.scroll > table").count())) throw new Error("table not in the scroll box");
  if (c.tags.some((t) => t !== "TD,TD")) throw new Error(`cells: ${c.tags}`);
  const h1 = await p.locator("#app > h1").allTextContents();
  if (JSON.stringify(h1) !== JSON.stringify(["Planning"])) throw new Error(`h1: ${h1}`);
  await context.close();
  const r = await view(real.planning, "2026-12-20");
  const got = (await cards(r.p)).map((x) => [x.heading, x.rows, x.drills]);
  if (JSON.stringify(got) !== JSON.stringify(EXPECTED)) throw new Error(`fixture plan: ${JSON.stringify(got)}`);
  await r.context.close();
});

await check("P34", "the card of this week has aria-current=date and the tag \"this week\"; no other card has it", async () => {
  for (const [now, want] of [["2027-03-03", [0]], ["2027-03-07", [0]], ["2027-03-08", []], ["2027-03-10", []], ["2027-03-15", [1]], ["2027-04-05", []]]) {
    const { p, context } = await view(fx, now);
    const cs = await cards(p);
    cs.forEach((c, i) => {
      const on = want.includes(i);
      if ((c.current === "date") !== on || (c.mark === "this week") !== on) throw new Error(`${now}: card ${i}: ${c.current} ${c.mark}`);
      if (!on && (c.current !== null || c.mark !== null)) throw new Error(`${now}: card ${i} marked`);
    });
    await context.close();
  }
  const r = await view(real.planning, "2026-12-20");
  const cs = await cards(r.p);
  if (cs[1].current !== "date" || cs[1].mark !== "this week" || cs.some((c, i) => i !== 1 && (c.current || c.mark))) throw new Error("real data: the week of Mon 14 Dec only");
  await r.context.close();
});

await check("P35", "lines: start, dose change, stop, a note that ends in the same or another week, a test with no text and a skip", async () => {
  const { p, context } = await view(fx, "2027-03-03");
  const rows = (await cards(p))[0].rows;
  if (JSON.stringify(rows) !== JSON.stringify(FX_WEEK1)) throw new Error(`rows: ${JSON.stringify(rows)}`);
  // An activation row is an action, not a sentence: no final period. Notes, tests and skips end with one.
  const acts = rows.filter((r) => /^(Start|Stop) /.test(r[1]) || /^(Exercise H \(habit\)|Exercise B in Set A): /.test(r[1]));
  if (acts.length !== 6 || acts.some((r) => r[1].endsWith("."))) throw new Error(`a period on an action row: ${JSON.stringify(acts)}`);
  if (rows.filter((r) => /note|skip|test/i.test(r[1])).some((r) => !r[1].endsWith("."))) throw new Error("a note, a test or a skip without a period");
  const second = (await cards(p))[1].rows;
  const want = [["Mon", "Start Exercise G (habit)"], ["Tue", "Start Exercise J in Set D, 1 rep"]];
  if (JSON.stringify(second) !== JSON.stringify(want)) throw new Error(`second: ${JSON.stringify(second)}`);
  await context.close();
});

await check("P36", "dose text: \"3 reps\", \"1 × 30 s\", with an edge and a weight \"3 reps, 20 mm edge, 10 kg per hand\"; a start without a dose shows no dose", async () => {
  const { p, context } = await view(fx, "2027-03-03");
  const text = await p.locator("#app").innerText();
  for (const t of ["Exercise A in Set B, 3 reps", "Exercise H (habit), 1 × 30 s", "3 reps, 20 mm edge, 10 kg per hand", "4 reps, 12 kg per hand"]) if (!text.includes(t)) throw new Error(`missing "${t}"`);
  if (/Start Exercise G \(habit\),/.test(text)) throw new Error("a dose on a start without a dose");
  await context.close();
  const edge = { activations: [{ id: "x", date: "2027-03-01", change: "start", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 2, edge_mm: 15 } }], entries: [] };
  const r = await view(edge, "2027-03-01");
  if ((await cards(r.p))[0].rows[0][1] !== "Start Exercise B in Set A, 2 reps, 15 mm edge") throw new Error("edge only");
  await r.context.close();
});

await check("P50", "the notes stay in their week card, stand first in the week and are highlighted; a week without a note has no highlighted row", async () => {
  const { p, context } = await view(fx, "2027-03-03");
  const info = await p.locator("#app > div.week").first().locator("tbody tr").evaluateAll((trs) => trs.map((r) => {
    const td = r.children[0], c = getComputedStyle(td), t = getComputedStyle(r.children[1]);
    return { text: r.children[1].textContent, note: r.classList.contains("note"), border: c.borderLeftWidth, bc: c.borderLeftColor, bg: t.backgroundColor };
  }));
  const notes = info.filter((r) => /note/i.test(r.text));
  if (notes.length !== 3 || info.slice(0, 3).some((r) => !r.note) || info.slice(3).some((r) => r.note)) throw new Error(`notes first: ${JSON.stringify(info.map((r) => [r.text, r.note]))}`);
  const probe = await p.evaluate(() => { const d = document.createElement("div"); d.style.cssText = "color:var(--tr);background:var(--tint)"; document.body.append(d); const c = getComputedStyle(d); const r = { tr: c.color, tint: c.backgroundColor }; d.remove(); return r; });
  for (const r of notes) if (r.border !== "4px" || r.bc !== probe.tr || r.bg !== probe.tint) throw new Error(`not highlighted: ${JSON.stringify(r)} want ${JSON.stringify(probe)}`);
  const plain = info.find((r) => !r.note);
  if (plain.border !== "0px" || plain.bg === probe.tint) throw new Error(`a plain row looks highlighted: ${JSON.stringify(plain)}`);
  // The notes stay in the card of their week: the table of the second week holds none of them.
  const second = (await cards(p))[1].rows.map((r) => r[1]);
  if (second.some((t) => /note/i.test(t))) throw new Error(`a note in the other card: ${second}`);
  const dark = await browser.newContext({ viewport: { width: 375, height: 740 }, colorScheme: "dark" });
  const dp = await dark.newPage();
  await dp.setContent('<!doctype html><main id="app"></main>');
  await dp.addStyleTag({ path: SRC + "style.css" });
  await dp.addScriptTag({ path: bundle });
  await dp.evaluate(([pl, prog, c, d, t]) => document.getElementById("app").replaceChildren(...window.PlanView.renderPlanning(pl, prog, c, d, t)), [fx, real.program, cat, "2027-03-03", training]);
  const dk = await dp.locator("tr.note").first().evaluate((r) => ({ b: getComputedStyle(r.children[0]).borderLeftWidth, bg: getComputedStyle(r.children[1]).backgroundColor }));
  if (dk.b !== "4px" || dk.bg !== "rgb(22, 48, 48)") throw new Error(`dark: ${JSON.stringify(dk)}`);
  await dark.close();
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "planning-notes-375.png"), fullPage: true }); }
  await context.close();
  if (SHOTS) {
    const w = await view(fx, "2027-03-03", { viewport: { width: 1280, height: 800 } });
    await w.p.screenshot({ path: join(SHOTS, "planning-notes-desktop.png"), fullPage: true });
    await w.context.close();
  }
});

// P44 and P45: the warm-up dose changes. Warm-up A change on Wed 2027-03-03 (week 1) and on Mon 2027-03-15; Warm-up B has none.
const wd = [
  { date: "2027-03-03", item: "item-a", dose: { reps: 3 } },
  { date: "2027-03-15", item: "item-a", dose: { reps: 5 } },
  { date: "2027-03-15", item: "item-a", dose: { reps: 1 } },
];
const warmup = { activations: fx.activations, entries: fx.entries, warmup_doses: wd };
const WARM = { id: "w", title: "Warm-up", items: [{ id: "item-b", exercise: "warm-up-b" }, { id: "item-a", exercise: "warm-up-a" }] };
const program = async (planning, now) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 } });
  const p = await context.newPage();
  await p.setContent('<!doctype html><main id="app"></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: bundle });
  await p.evaluate(([pr, c, pl, d]) => {
    document.getElementById("app").replaceChildren(...window.PlanView.renderProgram(pr, c, pl, d));
  }, [{ ...real.program, warmup_routines: [WARM] }, cat, planning, now]);
  const rows = await p.locator("#app h2", { hasText: "Warm-up" }).locator("xpath=following-sibling::div[1]/table/tbody/tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent)));
  return { p, context, rows };
};

await check("P44", "Program shows the latest Planning warm-up dose on or before the current date, else the suggested dose with \" (suggested)\"", async () => {
  const want = {
    "2027-03-02": [["Warm-up B", "10 per side (suggested)"], ["Warm-up A", "1 min (suggested)"]],
    "2027-03-03": [["Warm-up B", "10 per side (suggested)"], ["Warm-up A", "3 reps"]],
    "2027-03-14": [["Warm-up B", "10 per side (suggested)"], ["Warm-up A", "3 reps"]],
    "2027-03-15": [["Warm-up B", "10 per side (suggested)"], ["Warm-up A", "1 rep"]],
  };
  for (const [now, rows] of Object.entries(want)) {
    const r = await program(warmup, now);
    if (JSON.stringify(r.rows) !== JSON.stringify(rows)) throw new Error(`${now}: ${JSON.stringify(r.rows)}`);
    await r.context.close();
  }
  for (const pl of [undefined, { activations: [], entries: [] }]) {
    const r = await program(pl, "2027-03-15");
    if (JSON.stringify(r.rows.map((x) => x[1])) !== JSON.stringify(["10 per side (suggested)", "1 min (suggested)"])) throw new Error(`no data: ${JSON.stringify(r.rows)}`);
    await r.context.close();
  }
  if (JSON.stringify(real.program).includes("dose") || JSON.stringify(realPlan.program).includes("dose")) throw new Error("Program data holds a dose");
});

await check("P45", "Planning shows a warm-up dose change in its week, after the activations of its date, as \"<title>: <dose> (warm-up)\"", async () => {
  const { p, context } = await view(warmup, "2027-03-03");
  const cs = await cards(p);
  const rows = cs[0].rows;
  const i = rows.findIndex((r) => r[1] === "Warm-up A: 3 reps (warm-up)");
  if (i < 0) throw new Error(`no row: ${JSON.stringify(rows)}`);
  if (rows[i][0] !== "Wed") throw new Error(`day: ${rows[i][0]}`);
  // Wed holds the start of Exercise B, then the warm-up change; the short note stands first in the week (P50).
  if (rows[i - 1][1] !== FX_WEEK1[5][1] || rows[0][1] !== "Short note, until Thu.") throw new Error(`order: ${JSON.stringify(rows.slice(i - 1, i + 2))}`);
  const second = cs[1].rows.map((r) => r[1]);
  if (!second.includes("Warm-up A: 5 reps (warm-up)") || !second.includes("Warm-up A: 1 rep (warm-up)")) throw new Error(`second: ${JSON.stringify(second)}`);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "planning-warmup.png"), fullPage: true }); }
  await context.close();
  const only = await view({ activations: [], entries: [], warmup_doses: [wd[0]] }, "2027-03-03");
  if ((await cards(only.p)).length !== 1) throw new Error("a warm-up dose change alone makes no card");
  await only.context.close();
  const r = await program(warmup, "2027-03-03");
  if (SHOTS) await r.p.screenshot({ path: join(SHOTS, "program-warmup.png"), fullPage: true });
  await r.context.close();
});

// P48: the group "Drills". Entries: two in the week of Mon 1 Mar (three entries, data order), one in a week that has no other item.
const drillFx = {
  activations: [{ id: "a1", date: "2027-03-01", change: "start", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 3 } }],
  entries: [
    { id: "d2", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-101" }, { id: "TEST-102" }], text: "later entry" },
    { id: "d1", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-001" }], text: "First entry." },
    { id: "d3", kind: "drills", week: "2027-03-08", items: [{ id: "TEST-001" }, { id: "TEST-101" }] },
    { id: "d5", kind: "drills", week: "2027-03-08", items: [], text: "text only entry" },
    { id: "d6", kind: "drills", week: "2027-03-15", text: "Week with no items list" },
    { id: "d4", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-002" }] },
  ],
};
await check("P48", "a week with a drill entry shows the group Drills after the table: items in data order, entry by entry, then the texts once each; an entry with no items shows only its text; a week with only drill entries has a card without a table", async () => {
  const { p, context } = await view(drillFx, "2027-03-03");
  const cs = await cards(p);
  if (cs.length !== 3) throw new Error(`cards: ${cs.map((c) => c.heading)}`);
  const want = ["Drill A (TEST-101)", "Drill B (TEST-102)", "Skill A (TEST-001)", "Skill B (TEST-002)", "Later entry.", "First entry."];
  // Each entry shows its text once: a capital first letter and a final period.
  if (JSON.stringify(cs[0].drills) !== JSON.stringify(want)) throw new Error(`week 1: ${JSON.stringify(cs[0].drills)}`);
  if (cs[0].drillsHeading !== "Drills" || cs[0].tables !== 1) throw new Error(`week 1: ${cs[0].drillsHeading} ${cs[0].tables}`);
  if (!(await p.locator("#app > div.week").first().evaluate((c) => c.querySelector("table").compareDocumentPosition(c.querySelector(".drills")) & Node.DOCUMENT_POSITION_FOLLOWING))) throw new Error("the group is not after the table");
  if (JSON.stringify(cs[1].drills) !== JSON.stringify(["Skill A (TEST-001)", "Drill A (TEST-101)", "Text only entry."]) || cs[1].tables !== 0 || cs[1].rows.length) throw new Error(`week 2: ${JSON.stringify(cs[1])}`);
  if (JSON.stringify(cs[2].drills) !== JSON.stringify(["Week with no items list."]) || cs[2].tables !== 0) throw new Error(`week 3: ${JSON.stringify(cs[2])}`);
  await context.close();
  const none = await view(fx, "2027-03-03");
  if ((await cards(none.p)).some((c) => c.drillsHeading !== null)) throw new Error("a group without a drill entry");
  await none.context.close();
  const real7 = await view(real.planning, "2026-12-20");
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await real7.p.screenshot({ path: join(SHOTS, "planning-drills.png"), fullPage: true }); }
  await real7.context.close();
});

await check("P37", 'without Planning data the page shows "No Planning data yet." and no card', async () => {
  const context = await browser.newContext();
  const p = await context.newPage();
  await p.setContent('<main id="app"></main>');
  await p.addScriptTag({ path: bundle });
  await p.evaluate(() => document.getElementById("app").append(window.PlanView.renderNoPlanning()));
  if ((await p.locator("#app").innerText()) !== "No Planning data yet.") throw new Error(await p.locator("#app").innerText());
  await context.close();
});

await check("P38", "the view has no control that changes the plan (fixture and real data)", async () => {
  for (const [planning, data] of [[real.planning], [realPlan.planning, REAL_DATA]]) {
    const { p, context } = await view(planning, "2026-12-20", {}, data);
    if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable], #app a").count()) throw new Error("a control on Planning");
    await context.close();
  }
  const { p, context } = await view(real.planning, "2026-12-20");
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable], #app a").count()) throw new Error("a control on Planning");
  await context.close();
});

await check("V5", "Planning has no horizontal scroll at 375 px", async () => {
  for (const [planning, data] of [[real.planning], [fx], [realPlan.planning, REAL_DATA]]) {
    const { p, context } = await view(planning, "2026-12-20", {}, data);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (o > 0) throw new Error(`overflows by ${o}px`);
    if (planning === real.planning && SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "planning-light.png"), fullPage: true }); }
    await context.close();
  }
});

await check("V6", "with a dark system, Planning uses the dark tokens", async () => {
  const { p, context } = await view(realPlan.planning, "2026-12-20", { colorScheme: "dark" }, REAL_DATA);
  const r = await p.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    card: getComputedStyle(document.querySelector("#app .week")).backgroundColor,
    scroll: getComputedStyle(document.querySelector("#app .week .scroll")).backgroundColor,
  }));
  if (r.bg !== "rgb(26, 26, 26)") throw new Error(JSON.stringify(r));
  if (r.card === "rgb(255, 255, 255)" || r.scroll === "rgb(255, 255, 255)") throw new Error(`light surface in dark: ${JSON.stringify(r)}`);
  if (SHOTS) await p.screenshot({ path: join(SHOTS, "planning-dark.png"), fullPage: true });
  const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (o > 0) throw new Error(`overflows by ${o}px`);
  await context.close();
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
