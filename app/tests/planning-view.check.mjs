// Drives P33, P34, P37, P38, P44, P45, P48, P50 to P55, P57, V5 and V6 (scenarios/plan.md) on a fixture page: the Planning view function from src/plan-view.ts,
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
import { darkTokens, noHorizontalScroll } from "./lib/layout.mjs";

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
const cards = (p) => p.locator("#app div.week").evaluateAll((cs) => cs.map((c) => ({
  heading: c.querySelector("h3").firstChild.textContent.trim(),
  mark: c.querySelector("h3 .mark")?.textContent ?? null,
  current: c.getAttribute("aria-current"),
  head: [...c.querySelectorAll("thead th")].map((h) => h.textContent),
  rows: [...c.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.textContent)),
  tags: [...c.querySelectorAll("tbody tr")].map((r) => [...r.children].map((x) => x.tagName).join()),
  notes: [...c.querySelectorAll(".week-notes li, .week-notes > p")].map((x) => x.textContent),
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
  const got = (await cards(r.p)).map((x) => [x.heading, x.rows, x.drills, x.notes]);
  if (JSON.stringify(got) !== JSON.stringify(EXPECTED)) throw new Error(`fixture plan: ${JSON.stringify(got)}`);
  await r.context.close();
});

await check("P34", "the card of this week has aria-current=date and the tag \"this week\"; no other card has it", async () => {
  for (const [now, want] of [["2027-03-03", [0]], ["2027-03-08", []]]) {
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

// P51 to P54: Current and History. The fixture plan has the weeks of Mon 7, 14, 21, 28 Dec, 4, 11 and 25 Jan.
// With the current date 2027-01-04 the previous week is the week of Mon 28 Dec.
const HIST_NOW = "2027-01-04";
const CURRENT = ["Week of Mon 28 Dec (A)", "Week of Mon 4 Jan (A)", "Week of Mon 11 Jan (B)", "Week of Mon 25 Jan (B)"];
const HISTORY = ["Week of Mon 21 Dec (B)", "Week of Mon 14 Dec (A)", "Week of Mon 7 Dec (B)"];
const outline = (p) => p.locator("#app").evaluate((a) => [...a.children].map((n) => n.tagName === "H2" ? `h2:${n.textContent}` : n.tagName === "DETAILS" ? `details[${n.open ? "open" : "closed"}]:${n.querySelector(":scope > summary > h2")?.textContent}:${[...n.querySelectorAll(".week h3")].map((h) => h.firstChild.textContent.trim()).join("|")}` : n.classList.contains("week") ? `week:${n.querySelector("h3").firstChild.textContent.trim()}` : n.tagName.toLowerCase()));

await check("P51", "Current holds the cards from the previous week on, oldest first, History the older cards; a section with no card shows no heading", async () => {
  const { p, context } = await view(real.planning, HIST_NOW);
  const want = ["h1", "h2:Current", ...CURRENT.map((c) => `week:${c}`), `details[closed]:History:${HISTORY.join("|")}`];
  const got = await outline(p);
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`outline: ${JSON.stringify(got)}`);
  const cur = await p.locator("#app > div.week h3").evaluateAll((hs) => hs.map((h) => h.firstChild.textContent.trim()));
  if (JSON.stringify(cur) !== JSON.stringify(CURRENT)) throw new Error(`current: ${JSON.stringify(cur)}`);
  // L17: both headings have the section look.
  const look = await p.evaluate(() => [...document.querySelectorAll("#app h2")].map((h) => { const c = getComputedStyle(h); return `${c.fontSize} ${c.fontWeight} ${c.textTransform} ${c.color}`; }));
  if (look.length !== 2 || look[0] !== look[1] || !look[0].startsWith("16px 600 uppercase")) throw new Error(`look: ${JSON.stringify(look)}`);
  await context.close();
  // The current date inside the first week: no History. A date after every week: no Current.
  const a = await view(real.planning, "2026-12-20");
  const gotA = await outline(a.p);
  if (JSON.stringify(gotA) !== JSON.stringify(["h1", "h2:Current", ...["Week of Mon 7 Dec (B)", "Week of Mon 14 Dec (A)", "Week of Mon 21 Dec (B)", "Week of Mon 28 Dec (A)", "Week of Mon 4 Jan (A)", "Week of Mon 11 Jan (B)", "Week of Mon 25 Jan (B)"].map((c) => `week:${c}`)])) throw new Error(`2026-12-20: ${JSON.stringify(gotA)}`);
  await a.context.close();
  const b = await view(real.planning, "2028-01-01");
  const gotB = await outline(b.p);
  const all = ["Week of Mon 25 Jan (B)", "Week of Mon 11 Jan (B)", "Week of Mon 4 Jan (A)", "Week of Mon 28 Dec (A)", ...HISTORY];
  if (JSON.stringify(gotB) !== JSON.stringify(["h1", `details[closed]:History:${all.join("|")}`])) throw new Error(`2028-01-01: ${JSON.stringify(gotB)}`);
  await b.context.close();
  // P34: the tag stays on the card of the current week, in Current.
  const t = await view(real.planning, HIST_NOW);
  const mark = await t.p.locator('#app > div.week[aria-current="date"] h3').evaluate((h) => [h.firstChild.textContent.trim(), h.querySelector(".mark")?.textContent]);
  if (JSON.stringify(mark) !== JSON.stringify(["Week of Mon 4 Jan (A)", "this week"])) throw new Error(`mark: ${JSON.stringify(mark)}`);
  await t.context.close();
});

await check("P52", "History stands below Current, newest week first", async () => {
  const { p, context } = await view(real.planning, HIST_NOW);
  const order = await p.evaluate(() => { const h = document.querySelector("#app details"), w = [...document.querySelectorAll("#app > div.week")].pop(); return Boolean(w.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); });
  if (!order) throw new Error("History is not below the last Current card");
  const heads = await p.locator("#app details div.week h3").evaluateAll((hs) => hs.map((h) => h.firstChild.textContent.trim()));
  if (JSON.stringify(heads) !== JSON.stringify(HISTORY)) throw new Error(`history: ${JSON.stringify(heads)}`);
  await context.close();
});

await check("P53", "History is a fold section: heading in the summary, 44 px fold button on its line, chevron down, closed at each show, cards on the page", async () => {
  const { p, context } = await view(real.planning, HIST_NOW, { reducedMotion: "reduce" });
  const d = p.locator("#app > details");
  if ((await d.count()) !== 1 || (await d.evaluate((n) => n.open))) throw new Error("History is not one closed details");
  if ((await p.locator("#app details div.week").first().isVisible())) throw new Error("a History card shows while closed");
  const info = await d.evaluate((n) => {
    const s = n.querySelector(":scope > summary"), b = getComputedStyle(s, "::before"), a = getComputedStyle(s, "::after"), h = s.querySelector("h2");
    const sr = s.getBoundingClientRect(), hr = h.getBoundingClientRect();
    const first = n.querySelector("div.week");
    const hc = getComputedStyle(document.querySelector("#app > h2"));
    const dc = getComputedStyle(n);
    return { w: b.width, h: b.height, r: b.borderTopLeftRadius, line: b.borderTopWidth, t: a.transform, pos: b.position, right: b.right,
      sameLook: [h.style.cssText === "", getComputedStyle(h).fontSize === hc.fontSize, getComputedStyle(h).textTransform === hc.textTransform, getComputedStyle(h).color === hc.color],
      sumH: sr.height, sumW: sr.width, headRight: hr.right, sumRight: sr.right, parentIsCard: first.parentElement === n, shadow: dc.boxShadow, bg: dc.backgroundColor, radius: dc.borderRadius };
  });
  if (info.w !== "44px" || info.h !== "44px" || info.line !== "1px" || parseFloat(info.r) < 20) throw new Error(`fold button: ${JSON.stringify(info)}`);
  if (info.t !== "none") throw new Error(`chevron not down when closed: ${info.t}`);
  if (info.sameLook.includes(false)) throw new Error(`heading look: ${JSON.stringify(info)}`);
  if (info.sumH < 44) throw new Error(`summary line shorter than the button: ${info.sumH}`);
  if (info.shadow !== "none" || info.bg !== "rgba(0, 0, 0, 0)") throw new Error(`the section is a card: ${JSON.stringify(info)}`);
  // Nothing saves the state: a new render closes History again.
  await d.locator("summary").click();
  if (!(await d.evaluate((n) => n.open))) throw new Error("press did not open");
  await p.evaluate(([pl, prog, c, n, t]) => document.getElementById("app").replaceChildren(...window.PlanView.renderPlanning(pl, prog, c, n, t)), [real.planning, real.program, cat, HIST_NOW, training]);
  if (await p.locator("#app > details").evaluate((n) => n.open)) throw new Error("History stayed open after a new show");
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    await p.screenshot({ path: join(SHOTS, "planning-history-closed-light.png"), fullPage: true });
    await p.locator("#app > details summary").click();
    await p.screenshot({ path: join(SHOTS, "planning-history-open-light.png"), fullPage: true });
  }
  await context.close();
  const dk = await view(realPlan.planning, "2027-01-04", { colorScheme: "dark", reducedMotion: "reduce" }, REAL_DATA);
  if (SHOTS) {
    await dk.p.screenshot({ path: join(SHOTS, "planning-history-closed-dark.png"), fullPage: true });
    await dk.p.locator("#app > details summary").click();
    await dk.p.screenshot({ path: join(SHOTS, "planning-history-open-dark.png"), fullPage: true });
  }
  await dk.context.close();
});

await check("P54", "a press, Space or Enter on the History line opens and closes it; the chevron follows", async () => {
  const { p, context } = await view(real.planning, HIST_NOW, { reducedMotion: "reduce" });
  const d = p.locator("#app > details");
  const state = () => d.evaluate((n) => ({ open: n.open, t: getComputedStyle(n.querySelector("summary"), "::after").transform }));
  const want = async (open, how) => {
    const st = { ...(await state()), shows: await d.locator("div.week").first().isVisible() };
    if (st.open !== open || st.shows !== open || (st.t === "none") === open) throw new Error(`${how}: ${JSON.stringify(st)}`);
  };
  await d.locator("summary h2").click();
  await want(true, "press on the heading");
  await d.locator("summary").click({ position: { x: 300, y: 20 } });
  await want(false, "press on the line");
  await d.locator("summary").focus();
  await p.keyboard.press("Space");
  await want(true, "Space opens");
  await p.keyboard.press("Space");
  await want(false, "Space closes");
  await p.keyboard.press("Enter");
  await want(true, "Enter opens");
  await p.keyboard.press("Enter");
  await want(false, "Enter closes");
  await context.close();
});

await check("P50", "the notes of a week stand above its table with no date, highlighted; one note is a line, several are a bullet list; the table holds no note row", async () => {
  const { p, context } = await view(fx, "2027-03-03");
  const week = p.locator("#app > div.week").first();
  if (await week.locator("tr.note").count()) throw new Error("a note row in the table");
  const info = await week.locator(".week-notes").evaluate((n) => {
    const c = getComputedStyle(n), t = n.nextElementSibling;
    return { items: [...n.querySelectorAll("li")].map((x) => x.textContent), ul: n.querySelectorAll("ul").length, border: c.borderLeftWidth, bc: c.borderLeftColor, bg: c.backgroundColor, beforeTable: !!t.querySelector("table") || t.tagName === "TABLE", parent: n.parentElement.className };
  });
  if (JSON.stringify(info.items) !== JSON.stringify(["Short note, until Thu.", "Long note, until Wed 10 Mar.", "Open note."]) || info.ul !== 1) throw new Error(`list: ${JSON.stringify(info)}`);
  if (!info.beforeTable || !/\bweek\b/.test(info.parent)) throw new Error(`position: ${JSON.stringify(info)}`);
  const probe = await p.evaluate(() => { const d = document.createElement("div"); d.style.cssText = "color:var(--tr);background:var(--tint)"; document.body.append(d); const c = getComputedStyle(d); const r = { tr: c.color, tint: c.backgroundColor }; d.remove(); return r; });
  if (info.border !== "4px" || info.bc !== probe.tr || info.bg !== probe.tint) throw new Error(`not highlighted: ${JSON.stringify(info)} want ${JSON.stringify(probe)}`);
  const plain = await week.locator("tbody tr").first().evaluate((r) => { const c = getComputedStyle(r.children[0]); return { b: c.borderLeftWidth, bg: getComputedStyle(r.children[1]).backgroundColor }; });
  if (plain.b !== "0px" || plain.bg === probe.tint) throw new Error(`a plain row looks highlighted: ${JSON.stringify(plain)}`);
  const single = await view({ ...fx, entries: fx.entries.filter((e) => e.kind !== "note" || e.id === "n3") }, "2027-03-03");
  const one = await single.p.locator("#app > div.week").first().locator(".week-notes").evaluate((n) => ({ ul: n.querySelectorAll("ul").length, text: n.textContent }));
  if (one.ul !== 0 || one.text !== "Open note.") throw new Error(`one note: ${JSON.stringify(one)}`);
  await single.context.close();
  const dark = await browser.newContext({ viewport: { width: 375, height: 740 }, colorScheme: "dark" });
  const dp = await dark.newPage();
  await dp.setContent('<!doctype html><main id="app"></main>');
  await dp.addStyleTag({ path: SRC + "style.css" });
  await dp.addScriptTag({ path: bundle });
  await dp.evaluate(([pl, prog, c, d, t]) => document.getElementById("app").replaceChildren(...window.PlanView.renderPlanning(pl, prog, c, d, t)), [fx, real.program, cat, "2027-03-03", training]);
  const dk = await dp.locator(".week-notes").first().evaluate((r) => ({ b: getComputedStyle(r).borderLeftWidth, bg: getComputedStyle(r).backgroundColor }));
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
  const rows = await p.locator("#app h2", { hasText: "Warm-up" }).locator("xpath=following-sibling::div[1]/table/tbody/tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.querySelector("strong") ? `**${c.textContent}**` : c.textContent)));
  return { p, context, rows };
};

await check("P44", "Program shows the warm-up dose that the domain picks, a planned dose in a strong element, else the suggested dose in plain text (the pick by date is proven in plan-data.check.mjs)", async () => {
  const want = {
    "2027-03-02": [["Warm-up B", "10 per side"], ["Warm-up A", "1 min"]],
    "2027-03-03": [["Warm-up B", "10 per side"], ["Warm-up A", "**3 reps**"]],
  };
  for (const [now, rows] of Object.entries(want)) {
    const r = await program(warmup, now);
    if (JSON.stringify(r.rows) !== JSON.stringify(rows)) throw new Error(`${now}: ${JSON.stringify(r.rows)}`);
    await r.context.close();
  }
  if (JSON.stringify(real.program).includes("dose") || JSON.stringify(realPlan.program).includes("dose")) throw new Error("Program data holds a dose");
});

await check("P45", "Planning shows a warm-up dose change as a row of its week (the order is proven in plan-data.check.mjs)", async () => {
  const { p, context } = await view(warmup, "2027-03-03");
  const rows = (await cards(p))[0].rows;
  if (!rows.some((r) => r[0] === "Wed" && r[1] === "Warm-up A: 3 reps (warm-up)")) throw new Error(`no row: ${JSON.stringify(rows)}`);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "planning-warmup.png"), fullPage: true }); }
  await context.close();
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
  if (cs[1].tables !== 0 || cs[1].rows.length || cs[2].tables !== 0) throw new Error(`a week with only drill entries has a table: ${JSON.stringify([cs[1], cs[2]])}`);
  await context.close();
  const none = await view(fx, "2027-03-03");
  if ((await cards(none.p)).some((c) => c.drillsHeading !== null)) throw new Error("a group without a drill entry");
  await none.context.close();
  const real7 = await view(real.planning, "2026-12-20");
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await real7.p.screenshot({ path: join(SHOTS, "planning-drills.png"), fullPage: true }); }
  await real7.context.close();
});

// P55: an item that the Catalog lacks shows its raw id with the muted mark; the other cards and lines show as usual.
const unknownFx = {
  activations: [
    { id: "z1", date: "2027-03-01", change: "start", side_quest: "set-b", exercise: "exercise-zz", dose: { reps: 3 } },
    { id: "z2", date: "2027-03-02", change: "start", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 3 } },
  ],
  entries: [{ id: "d1", kind: "drills", week: "2027-03-08", items: [{ id: "TEST-999" }, { id: "TEST-001" }] }],
};
await check("P55", "an item that the Catalog lacks shows its raw id with the muted mark and the other cards show as usual", async () => {
  const { p, context } = await view(unknownFx, "2027-03-03");
  const cs = await cards(p);
  if (cs.length !== 2) throw new Error(`cards: ${cs.map((c) => c.heading)}`);
  const want = [["Mon", "Start exercise-zz (not in Catalog) in Set B, 3 reps"], ["Tue", "Start Exercise A in Set B, 3 reps"]];
  if (JSON.stringify(cs[0].rows) !== JSON.stringify(want)) throw new Error(`rows: ${JSON.stringify(cs[0].rows)}`);
  if (JSON.stringify(cs[1].drills) !== JSON.stringify(["TEST-999 (not in Catalog)", "Skill A (TEST-001)"])) throw new Error(`drills: ${JSON.stringify(cs[1].drills)}`);
  const marks = await p.locator("#app .week .mark:not(h3 .mark)").evaluateAll((ms) => ms.map((m) => [m.textContent, getComputedStyle(m).color, getComputedStyle(document.body).color]));
  if (marks.length !== 2 || marks.some((m) => m[0] !== "(not in Catalog)" || m[1] === m[2])) throw new Error(`marks: ${JSON.stringify(marks)}`);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "planning-unknown-light.png"), fullPage: true }); }
  await noHorizontalScroll(p, "Planning with an unknown item");
  await context.close();
  const dark = await view(unknownFx, "2027-03-03", { colorScheme: "dark" });
  if (SHOTS) await dark.p.screenshot({ path: join(SHOTS, "planning-unknown-dark.png"), fullPage: true });
  await dark.context.close();
});

// P57: Program, Schedule and the warm-up routines show an item that the Catalog lacks with its raw id and the muted mark.
const unknownProgram = {
  test_values: [{ id: "test-a", kind: "ladder", side_quest: "set-zz" }, { id: "test-b", kind: "ladder", side_quest: "set-b" }],
  side_quests: [
    { id: "q1", side_quest: "set-zz", habits: [{ id: "h1", exercise: "habit-zz" }], set: "set-yy" },
    { id: "q2", side_quest: "set-b", habits: [{ id: "h2", exercise: "exercise-a" }], set: "set-b" },
  ],
  warmup_routines: [{ id: "r", title: "Routine", items: [{ id: "item-p", exercise: "warm-zz" }, { id: "item-n", exercise: "warm-yy" }, { id: "item-k", exercise: "warm-up-b" }] }],
};
const unknownSchedule = {
  ...real.schedule,
  side_quests: [{ id: "s1", side_quest: "set-zz", micro_exercise_days: ["tuesday"] }, { id: "s2", side_quest: "set-b", micro_exercise_days: ["friday"] }],
  cycle: { ...real.schedule.cycle, test_replaces: "exercise-xx" },
};
const unknownPlanning = {
  activations: [{ id: "u1", date: "2027-03-01", change: "start", side_quest: "set-zz", exercise: "exercise-zz", dose: { reps: 3 } }],
  entries: [],
  warmup_doses: [{ date: "2027-03-01", item: "item-p", dose: { reps: 4 } }],
};
const unknownPage = async (opts = {}) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 }, ...opts });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="app"></main>');
  await p.addStyleTag({ path: SRC + "style.css" });
  await p.addScriptTag({ path: bundle });
  const shown = await p.evaluate(([pr, sc, c, pl, d]) => {
    const out = [];
    for (const f of [() => window.PlanView.renderProgram(pr, c, pl, d), () => window.PlanView.renderSchedule(sc, pr, c, pl, d), () => window.PlanView.renderWarmupRoutines(pr, c, pl, d, "h3")]) {
      try { out.push(f()); } catch (e) { out.push(String(e.message)); }
    }
    document.getElementById("app").replaceChildren(...out.flatMap((x) => (typeof x === "string" ? [] : x)));
    return out.map((x) => (typeof x === "string" ? x : null));
  }, [unknownProgram, unknownSchedule, cat, unknownPlanning, "2027-03-02"]);
  return { p, context, shown, errors };
};
await check("P57", "Program, Schedule and the warm-up routines show an item that the Catalog lacks as its raw id with the muted mark, with no failure and no undefined", async () => {
  const { p, context, shown } = await unknownPage();
  if (shown.some((x) => x)) throw new Error(`a render failed: ${JSON.stringify(shown)}`);
  const text = await p.locator("#app").innerText();
  if (/undefined/.test(text)) throw new Error("the page shows undefined");
  const progRows = (await p.locator("#app table").nth(0).locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent))));
  const want0 = [["Test a", "set-zz (not in Catalog)", "Per step"], ["Test b", "Set B", "Per step"]];
  if (JSON.stringify(progRows) !== JSON.stringify(want0)) throw new Error(`test values: ${JSON.stringify(progRows)}`);
  const sq = await p.locator("#app table").nth(1).locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent)));
  const wantSq = [["set-zz (not in Catalog)", "habit-zz (not in Catalog)", "set-yy (not in Catalog)"], ["Set B", "Exercise A", "Set B (ladder)"]];
  if (JSON.stringify(sq) !== JSON.stringify(wantSq)) throw new Error(`side quests: ${JSON.stringify(sq)}`);
  const wu = await p.locator("#app table").nth(2).locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => (c.querySelector("strong") ? `**${c.textContent}**` : c.textContent))));
  const wantWu = [["warm-zz (not in Catalog)", "**4 reps**"], ["warm-yy (not in Catalog)", "–"], ["Warm-up B", "10 per side"]];
  if (JSON.stringify(wu) !== JSON.stringify(wantWu)) throw new Error(`warm-up: ${JSON.stringify(wu)}`);
  const sch = await p.locator("#app table").nth(4).locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent)));
  const wantSch = [["set-zz (not in Catalog)", "Daily: habit-zz (not in Catalog)", "Tue: exercise-zz (not in Catalog)"], ["Set B", "Daily: Exercise A", "Fri: Set B"]];
  if (JSON.stringify(sch) !== JSON.stringify(wantSch)) throw new Error(`schedule side quests: ${JSON.stringify(sch)}`);
  const note = await p.locator("#app table").nth(5).locator("tbody tr").evaluateAll((trs) => trs.map((r) => [...r.children].map((c) => c.textContent)));
  if (!note.some((r) => r[0] === "Note" && r[1] === "Replaces exercise-xx (not in Catalog)")) throw new Error(`cycle: ${JSON.stringify(note)}`);
  const marks = await p.locator("#app td .mark, #app th .mark").evaluateAll((ms) => ms.map((m) => [m.textContent, getComputedStyle(m).color, getComputedStyle(document.body).color]));
  if (marks.length !== 12 || marks.some((m) => m[0] !== "(not in Catalog)" || m[1] === m[2])) throw new Error(`marks: ${JSON.stringify(marks)}`);
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "program-unknown-light.png"), fullPage: true }); }
  await noHorizontalScroll(p, "Program and Schedule with an unknown item");
  await context.close();
  const dark = await unknownPage({ colorScheme: "dark" });
  if (SHOTS) await dark.p.screenshot({ path: join(SHOTS, "program-unknown-dark.png"), fullPage: true });
  await dark.context.close();
});

await check("P37", 'without Planning data the page shows "No Planning data yet." and no card', async () => {
  const context = await browser.newContext();
  const p = await context.newPage();
  await p.setContent('<main id="app"></main>');
  await p.addScriptTag({ path: bundle });
  await p.evaluate(() => document.getElementById("app").append(window.PlanView.renderNoPlanning()));
  if ((await p.locator("#app").innerText()) !== "No Planning data yet.") throw new Error(await p.locator("#app").innerText());
  if (await p.locator("#app h2, #app details, #app .week").count()) throw new Error("a heading or a card shows");
  await context.close();
});

await check("P38", "the view has no control that changes the plan (fixture and real data)", async () => {
  for (const [planning, data] of [[real.planning], [realPlan.planning, REAL_DATA]]) {
    const { p, context } = await view(planning, "2026-12-20", {}, data);
    if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable], #app a").count()) throw new Error("a control on Planning");
    await context.close();
  }
  // The fold line of History (P53) is a view control: the only one, and it is no form control.
  const h = await view(real.planning, "2027-01-04");
  if (await h.p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable], #app a").count()) throw new Error("a control on Planning with History");
  if ((await h.p.locator("#app summary").count()) !== 1) throw new Error("History has no fold line");
  await h.context.close();
  const { p, context } = await view(real.planning, "2026-12-20");
  if (await p.locator("#app button, #app input, #app textarea, #app select, #app [contenteditable], #app a").count()) throw new Error("a control on Planning");
  await context.close();
});

await check("V5", "Planning has no horizontal scroll at 375 px", async () => {
  for (const [planning, data] of [[real.planning], [fx], [realPlan.planning, REAL_DATA]]) {
    const { p, context } = await view(planning, "2026-12-20", {}, data);
    await noHorizontalScroll(p, "Planning");
    if (planning === real.planning && SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "planning-light.png"), fullPage: true }); }
    await context.close();
  }
});

await check("V6", "with a dark system, Planning uses the dark tokens", async () => {
  const { p, context } = await view(realPlan.planning, "2026-12-20", { colorScheme: "dark" }, REAL_DATA);
  await darkTokens(p, "Planning", [
    { selector: "#app .week", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" },
    { selector: "#app .week .scroll", prop: "backgroundColor", isNot: "rgb(255, 255, 255)" },
  ]);
  if (SHOTS) await p.screenshot({ path: join(SHOTS, "planning-dark.png"), fullPage: true });
  await noHorizontalScroll(p, "Planning in dark");
  await context.close();
});

await browser.close();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
