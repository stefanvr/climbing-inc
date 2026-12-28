// Drives AN33 to AN38 (scenarios/analyse.md): the pure model of Effort (src/effort.ts): the cards in plan order, the current step and
// the bar, the share of planned items ticked in the chosen period, the status limits, and the grey card. No browser, no Firebase. The
// module is bundled with vite. The plan and the Catalog are the generic fixture of tests/lib/effort-fixture.mjs; today is fixed.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { NOW, catalog, day, plan } from "./lib/effort-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "effort-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "p"), emptyOutDir: true, minify: false, lib: { entry: SRC + "effort.ts", formats: ["es"], fileName: "p" } } });
const P = await import(pathToFileURL(join(out, "p", "p.js")).href);

// The first tests use the window of 14 days, 12 to 25 Dec 2026, as the period: the dates and the last day go to the model.
const WINDOW = () => P.daysBetween("2026-12-12", NOW);
const cards = (p = plan(), days = {}) => P.effortCards(p, catalog(), days, WINDOW(), NOW);
const byQuest = (cs, q) => cs.find((c) => c.quest === q);
// Every day of the window ticks the items of set-a (key "exercise:set-a:ex-b") from `from` on, `n` of them from the oldest planned day.
const ladderDays = (dates) => Object.fromEntries(dates.map((d) => [d, day(d, ["exercise:set-a:ex-b"])]));
const lastDays = (n) => Array.from({ length: n }, (_, i) => WINDOW()[13 - i]);

await test("AN33", "one card for each side quest of Program, in the order of Program, also a side quest with a habit and no set", () => {
  eq(cards().map((c) => c.quest), ["Set B", "Set A", "Set H", "Set C", "Set D"], "plan order");
});
await test("AN34", "the step name is the title of the active exercise; the bar has a segment for each step of the set and fills up to the active step", () => {
  const a = byQuest(cards(), "Set A");
  eq([a.step, a.steps, a.filled], ["Exercise B", 3, 2], "set-a: step 2 of 3");
});
await test("AN34", "several active exercises join their titles in data order and the fill reaches the last active step", () => {
  const p = plan({ extra: [{ id: "6", date: "2026-01-01", change: "start", side_quest: "set-b", exercise: "ex-e" }] });
  const b = byQuest(cards(p), "Set B");
  eq([b.step, b.steps, b.filled], ["Exercise D, Exercise E", 2, 2], "set-b");
});
await test("AN34", "a side quest with one step has one segment", () => {
  const c = byQuest(cards(), "Set C");
  eq([c.step, c.steps, c.filled], ["Exercise F", 1, 1], "set-c");
});
await test("AN34", "a set with no active exercise shows the set title and fills no segment; a side quest with habits and no set has one filled segment (PROVISIONAL)", () => {
  const p = plan({ start: "2027-01-01" }); // the step of set-a starts after today
  const a = byQuest(cards(p), "Set A");
  eq([a.step, a.steps, a.filled], ["Set A", 3, 0], "no active step");
  const h = byQuest(cards(), "Set H");
  eq([h.step, h.steps, h.filled], ["Set H", 1, 1], "habit only");
});
// AN34: a habit whose exercise is a step of the ladder of its side quest counts as that step. The fixture gives set-a the habit habit-x.
const withHabit = (exercise, { on = true, set = "set-a" } = {}) => {
  const p = plan();
  const q = p.program.side_quests.find((x) => x.side_quest === set);
  q.habits = [{ id: "habit-x", exercise }];
  if (on) p.planning.activations.push({ id: "h1", date: "2026-01-01", change: "start", side_quest: set, habit: "habit-x" });
  return p;
};
await test("AN34", "an active habit on the ladder counts as a step: the step name joins it with the micro exercises in the order of the ladder, and the fill reaches the highest step", () => {
  const a = byQuest(cards(withHabit("ex-c")), "Set A");
  eq([a.step, a.steps, a.filled], ["Exercise B, Exercise C", 3, 3], "micro step 2, habit step 3");
  const b = byQuest(cards(withHabit("ex-a")), "Set A");
  eq([b.step, b.filled], ["Exercise A, Exercise B", 2], "a habit below the micro step comes first in the ladder");
});
await test("AN34", "a ladder with a habit and no micro exercise shows the step of the habit; the dialog names it", () => {
  const p = withHabit("ex-b");
  p.planning.activations = p.planning.activations.filter((a) => a.exercise !== "ex-b" || a.side_quest !== "set-a");
  const a = byQuest(cards(p), "Set A");
  eq([a.step, a.filled], ["Exercise B", 2], "habit only");
  eq(P.cardDetail(a).step, "Current step: Exercise B, step 2 of 3, active on 25 Dec 2026", "dialog");
});
await test("AN34", "a habit that is not a step of the ladder, a habit that is not active, and a habit of a set count for nothing", () => {
  eq(byQuest(cards(withHabit("ex-h")), "Set A").step, "Exercise B", "not on the ladder");
  eq(byQuest(cards(withHabit("ex-c", { on: false })), "Set A").step, "Exercise B", "not active");
  const s = byQuest(cards(withHabit("ex-e", { set: "set-b" })), "Set B");
  eq([s.step, s.filled], ["Exercise D", 1], "a set (form set) changes nothing");
});
await test("AN34", "a habit counts from its start date: before it, the step is the micro exercise only", () => {
  const p = withHabit("ex-c");
  p.planning.activations.find((a) => a.id === "h1").date = "2026-12-26";
  eq(byQuest(cards(p), "Set A").step, "Exercise B", "starts tomorrow");
});
await test("AN35", "the dates of a period run from its first to its last day, oldest first, and are empty when the first is after the last", () => {
  const w = WINDOW();
  eq([w.length, w[0], w[13]], [14, "2026-12-12", "2026-12-25"], "window");
  eq(P.daysBetween("2026-12-25", "2026-12-24"), [], "empty");
});
await test("AN35", "the share counts the planned items of the side quest in the window: set-a plans 14 micro days, set-b 6 micro days plus 14 habit days", () => {
  const cs = cards();
  eq(cs.map((c) => c.planned), [14 + 6, 14, 14, 0, 14], "planned");
  eq(byQuest(cs, "Set B").planned, 20, "set-b: 14 days of the habit; micro days Mon, Wed, Fri twice (6)");
});
await test("AN35", "a tick on a planned item counts; a tick outside the window, on an unplanned day, on another side quest or on an added item counts for nothing", () => {
  const days = {
    "2026-12-25": day("2026-12-25", ["exercise:set-a:ex-b", "habit:habit-b"], { "added:exercise:set-a:ex-a": { done: true, exercise: "ex-a", values: [], added: 1 }, "activity:fitness": { done: true, exercise: null, values: [] } }),
    "2026-12-11": day("2026-12-11", ["exercise:set-a:ex-b"]), // outside the window
    "2026-12-24": day("2026-12-24", ["exercise:set-b:ex-d"]), // Thursday: set-b plans no micro exercise on it
  };
  const cs = cards(plan(), days);
  eq(cs.map((c) => c.ticked), [1, 1, 0, 0, 0], "ticked: the habit of set-b, and the micro exercise of set-a");
});
await test("AN35", "an item ticked as not done, and a day without a record, count as not ticked", () => {
  const days = { "2026-12-25": { date: "2026-12-25", items: { "exercise:set-a:ex-b": { done: false, exercise: null, values: [] } } }, "2026-12-24": null };
  eq(byQuest(cards(plan(), days), "Set A").ticked, 0, "none");
});
await test("AN35", "the exercise that the test replaces is not planned, so it does not count", () => {
  const p = plan({ extra: [{ id: "7", date: "2026-01-01", change: "start", side_quest: "set-a", exercise: "ex-a" }] });
  p.planning.entries = [{ id: "t", kind: "test", from: "2026-12-25" }];
  const a = byQuest(cards(p), "Set A");
  eq(a.planned, 14 + 13, "ex-a is planned on 13 days, not on the test day; ex-b on 14 days");
});
await test("AN36", "the limits: 100 and 90 good, 89 and 50 fair, 49 and 11 low, 10 and 0 very low; no percent is no data", () => {
  const w = (p) => P.statusOf(p);
  eq([100, 90, 89, 50, 49, 11, 10, 0].map(w), ["good", "good", "fair", "fair", "low", "low", "very low", "very low"], "limits");
  eq(w(null), "no data", "none");
});
await test("AN36", "a card takes the status of its share: 9 of 10 planned is good, 5 of 10 fair, 1 of 9 low, 1 of 10 very low", () => {
  const st = (n, tickedDays) => {
    const p = plan({ start: WINDOW()[14 - n] });
    return byQuest(cards(p, ladderDays(tickedDays)), "Set A");
  };
  const g = st(10, lastDays(9)), f = st(10, lastDays(5)), l = st(9, lastDays(1)), v = st(10, lastDays(1));
  eq([g.planned, g.percent, g.status], [10, 90, "good"], "90");
  eq([f.percent, f.status], [50, "fair"], "50");
  eq([l.planned, l.percent, l.status], [9, 11, "low"], "11");
  eq([v.percent, v.status], [10, "very low"], "10");
});
await test("AN36", "the percent is rounded to a whole number before the limits apply (PROVISIONAL)", () => {
  const p = plan({ start: WINDOW()[14 - 3] });
  eq(byQuest(cards(p, ladderDays(lastDays(2))), "Set A").percent, 67, "2 of 3");
});
await test("AN37", "a side quest with no planned item in the window has the status no data and no percent", () => {
  const c = byQuest(cards(), "Set C");
  eq([c.planned, c.percent, c.status], [0, null, "no data"], "set-c");
  eq(P.STATUS_CLASS["no data"], "h-none", "grey class");
});
await test("AN38", "the lines of Effort", () => {
  eq([P.NO_PLAN, P.READ_FAILED], ["No Plan data yet.", "The effort did not load. Try again later."], "lines");
  eq("HEADING" in P, false, "Effort has no second heading");
});

// The periods of Effort (AN44 to AN46): the chips of Stats, with the first planned day in place of the first route. The plan has tests on 1 Oct and 12 Dec 2026.
const tested = (extra = []) => { const p = plan({ extra }); p.planning.entries = [{ id: "t1", kind: "test", from: "2026-10-01" }, { id: "t2", kind: "test", from: "2026-12-12" }]; return p; };
const ctxOf = (p) => P.effortContext(p, NOW);
const range = (p, kind, back = 0) => { const r = P.effortPeriod(p, kind, back, NOW); return [r.period.label, r.dates.length, r.dates[0] ?? null, r.dates.at(-1) ?? null, r.end]; };
const percentA = (p, kind, back, days) => { const r = P.effortPeriod(p, kind, back, NOW); return byQuest(P.effortCards(p, catalog(), days, r.dates, r.end), "Set A"); };
const tickAll = (dates) => Object.fromEntries(dates.map((d) => [d, day(d, ["exercise:set-a:ex-b"])]));
await test("AN46", "the first planned day is the date of the first start entry of the activations; a plan without one gives none", () => {
  eq(P.firstPlannedDay(plan()), "2026-01-01", "first");
  eq(P.firstPlannedDay(plan({ start: "2025-06-01" })), "2025-06-01", "an earlier start");
  eq(P.firstPlannedDay({ planning: { activations: [], entries: [] } }), null, "none");
  eq(P.firstPlannedDay(null), null, "no plan");
});
await test("AN44", "the periods run up to today: the current cycle, quarter and year; a later day than today never counts", () => {
  const p = tested();
  eq(range(p, "cycle"), ["12 Dec – 25 Dec", 14, "2026-12-12", "2026-12-25", "2026-12-25"], "cycle");
  eq(range(p, "quarter"), ["Q4 2026", 86, "2026-10-01", "2026-12-25", "2026-12-25"], "quarter ends today, not on 31 Dec");
  eq(range(p, "year"), ["2026", 359, "2026-01-01", "2026-12-25", "2026-12-25"], "year ends today, not on 31 Dec");
  eq(range(p, "all"), [null, 359, "2026-01-01", "2026-12-25", "2026-12-25"], "all time from the first planned day");
});
await test("AN44", "the share is counted over the chosen period: a cycle of 14 days, a quarter of 86, a year of 359 and All time of 359", () => {
  const p = tested();
  const days = tickAll(P.daysBetween("2026-10-01", "2026-12-25").filter((d, i) => i % 2 === 0)); // 43 of the 86 days of the quarter
  const at = (kind) => { const c = percentA(p, kind, 0, days); return [c.planned, c.ticked, c.percent, c.status]; };
  eq(at("quarter"), [86, 43, 50, "fair"], "quarter");
  eq(at("cycle"), [14, 7, 50, "fair"], "cycle: 12 Dec is the 72nd day of the quarter, so 7 of the 14 days are ticked");
  eq(at("year"), [359, 43, 12, "low"], "year: 43 of 359");
  eq(at("all"), [359, 43, 12, "low"], "all time");
});
await test("AN44", "planned items only: an item that the plan does not plan, or that the climber added, is not counted in a long period either", () => {
  const p = tested();
  const days = { "2026-11-10": day("2026-11-10", [], { "added:exercise:set-a:ex-a": { done: true, exercise: "ex-a", values: [], added: 1 } }) };
  eq(percentA(p, "quarter", 0, days).ticked, 0, "added item");
});
await test("AN45", "the step is the one that Planning has active on the last day of the period: an earlier period shows its own step, the current one today's", () => {
  const p = tested([{ id: "9", date: "2026-11-01", change: "stop", side_quest: "set-a", exercise: "ex-b" }, { id: "10", date: "2026-11-01", change: "start", side_quest: "set-a", exercise: "ex-c" }]);
  const stepOf = (kind, back) => { const r = P.effortPeriod(p, kind, back, NOW), c = byQuest(P.effortCards(p, catalog(), {}, r.dates, r.end), "Set A"); return [r.period.label, r.end, c.step, c.filled]; };
  eq(stepOf("cycle", 0), ["12 Dec – 25 Dec", "2026-12-25", "Exercise C", 3], "today");
  eq(stepOf("cycle", 1), ["1 Oct – 11 Dec", "2026-12-11", "Exercise C", 3], "the cycle before");
  eq(stepOf("cycle", 2), ["1 Jan – 30 Sep", "2026-09-30", "Exercise B", 2], "an earlier step on the last day of an earlier cycle");
});
await test("AN46", "the limits of the steps: next is disabled at the current period; previous is disabled at the first period that holds a planned item", () => {
  const p = tested();
  const lim = (kind, back) => { const x = P.effortPeriod(p, kind, back, NOW).period; return [x.hasPrev, x.hasNext]; };
  eq([lim("cycle", 0), lim("cycle", 1), lim("cycle", 2)], [[true, false], [true, true], [false, true]], "cycle: 12 Dec, 1 Oct, then the first cycle from 1 Jan");
  eq([lim("quarter", 0), lim("quarter", 3), lim("year", 0)], [[true, false], [false, true], [false, false]], "quarter back to Q1 2026, and the year 2026 is the first");
  eq(P.effortPeriod(p, "year", 4, NOW).period.label, "2026", "a step past the first period stays on it");
  eq(P.effortPeriod(p, "quarter", 9, NOW).period.label, "Q1 2026", "a quarter past the first stays on Q1 2026");
});
await test("AN46", "a plan with nothing planned gives no dates, and every card is grey with no data", () => {
  const p = plan(); p.planning.activations = [];
  const r = P.effortPeriod(p, "cycle", 0, NOW);
  eq([r.dates.length, r.period.hasPrev], [0, false], "no dates");
  eq(P.effortCards(p, catalog(), {}, r.dates, r.end).map((c) => c.status), ["no data", "no data", "no data", "no data", "no data"], "grey cards");
});
await test("AN46", "a period that holds no planned day shows grey cards: a plan that starts on 20 Dec has no day before it", () => {
  const p = plan({ start: "2026-12-20" }); p.planning.activations = p.planning.activations.map((a) => ({ ...a, date: "2026-12-20" }));
  const r = P.effortPeriod(p, "cycle", 0, NOW);
  eq([r.period.label, r.dates[0], r.dates.length], ["20 Dec – 25 Dec", "2026-12-20", 6], "the cycle starts at the first planned day");
});
// The numbers dialog of a card (AN57 to AN59): cardDetail(card) gives the lines of the dialog from the card itself.
const LIMITS = "90% and above good, 50–89% fair, 11–49% low, 10% and below very low.";
await test("AN57", "the detail holds the period, the share and status word, the limits, one row for each planned item and the current step", () => {
  const days = Object.fromEntries(WINDOW().filter((_, i) => i % 2 === 0).map((d) => [d, day(d, ["habit:habit-h"])]));
  const c = byQuest(cards(plan(), days), "Set H");
  eq(P.cardDetail(c), {
    period: "12 Dec 2026 to 25 Dec 2026", share: "7 of 14 planned items ticked (50%)", status: "fair", limits: LIMITS,
    rows: [{ title: "Exercise H", ticked: 7, planned: 14 }], step: "Current step: Set H, step 1 of 1, active on 25 Dec 2026",
  }, "set-h detail");
});
await test("AN57", "the rows run in the order of Program and of the set, habits before micro exercises, and add up to the share", () => {
  const days = Object.fromEntries(WINDOW().map((d) => [d, day(d, ["habit:habit-b", "exercise:set-b:ex-d"])]));
  const c = byQuest(cards(plan(), days), "Set B");
  const d = P.cardDetail(c);
  eq(d.rows.map((r) => r.title), ["Exercise G", "Exercise D", "Exercise E"].filter((t) => d.rows.some((r) => r.title === t)), "order");
  eq(d.rows[0].title, "Exercise G", "the habit first");
  eq([d.rows.reduce((n, r) => n + r.ticked, 0), d.rows.reduce((n, r) => n + r.planned, 0)], [c.ticked, c.planned], "rows add up");
  eq(d.step, "Current step: Exercise D, step 1 of 2, active on 25 Dec 2026", "step of the card");
});
await test("AN58", "no planned item gives the line and the status word no data, and no row; no counted day gives its own period line", () => {
  const c = byQuest(cards(), "Set C");
  const d = P.cardDetail(c);
  eq([d.share, d.status, d.rows], ["No planned item in this period.", "no data", []], "set-c has no micro exercise day");
  const p = plan(); p.planning.activations = [];
  const r = P.effortPeriod(p, "cycle", 0, NOW);
  const e = P.cardDetail(P.effortCards(p, catalog(), {}, r.dates, r.end)[0]);
  eq([e.period, e.status], ["No day in this period.", "no data"], "no day");
});
await test("AN59", "the detail agrees with the card: the same status, the same step, for every card and for an earlier period", () => {
  for (const c of cards(plan(), ladderDays(WINDOW()))) {
    const d = P.cardDetail(c);
    eq(d.status, c.status, `status of ${c.quest}`);
    if (c.percent !== null) eq(d.share, `${c.ticked} of ${c.planned} planned items ticked (${c.percent}%)`, `share of ${c.quest}`);
    eq(d.step.includes(c.step) && d.step.includes(`of ${c.steps}`), true, `step of ${c.quest}`);
  }
});
await test("AN57", "a side quest with a set and no active exercise has a step line with no step started (PROVISIONAL)", () => {
  const a = byQuest(cards(plan({ start: "2027-01-01" })), "Set A");
  eq(P.cardDetail(a).step, "Current step: Set A, no step started, 3 steps, on 25 Dec 2026", "no step");
});

await test("AN43", "the choice is clamped to the periods that exist: a step back that passes the first period stays on it", () => {
  const p = tested();
  eq(P.clampBack("cycle", 7, ctxOf(p)), 2, "cycle");
  eq(P.clampBack("year", 3, ctxOf(p)), 0, "year");
  eq(P.clampBack("all", 3, ctxOf(p)), 0, "all");
  eq(P.clampBack("quarter", 1, ctxOf(p)), 1, "a step that exists stays");
});

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
