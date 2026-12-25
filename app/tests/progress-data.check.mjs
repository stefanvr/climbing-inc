// Drives AN33 to AN38 (scenarios/analyse.md): the pure model of Progress (src/progress.ts): the cards in plan order, the current step and
// the bar, the share of planned items ticked in the last 14 days, the status limits, and the grey card. No browser, no Firebase. The
// module is bundled with vite. The plan and the Catalog are the generic fixture of tests/lib/progress-fixture.mjs; today is fixed.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { NOW, catalog, day, plan } from "./lib/progress-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "progress-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "p"), emptyOutDir: true, minify: false, lib: { entry: SRC + "progress.ts", formats: ["es"], fileName: "p" } } });
const P = await import(pathToFileURL(join(out, "p", "p.js")).href);

const cards = (p = plan(), days = {}) => P.progressCards(p, catalog(), days, NOW);
const byQuest = (cs, q) => cs.find((c) => c.quest === q);
// Every day of the window ticks the items of set-a (key "exercise:set-a:ex-b") from `from` on, `n` of them from the oldest planned day.
const ladderDays = (dates) => Object.fromEntries(dates.map((d) => [d, day(d, ["exercise:set-a:ex-b"])]));
const lastDays = (n) => Array.from({ length: n }, (_, i) => P.windowDates(NOW)[13 - i]);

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
await test("AN35", "the window is the last 14 days, today included, oldest first", () => {
  const w = P.windowDates(NOW);
  eq([w.length, w[0], w[13]], [14, "2026-12-12", "2026-12-25"], "window");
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
    const p = plan({ start: P.windowDates(NOW)[14 - n] });
    return byQuest(cards(p, ladderDays(tickedDays)), "Set A");
  };
  const g = st(10, lastDays(9)), f = st(10, lastDays(5)), l = st(9, lastDays(1)), v = st(10, lastDays(1));
  eq([g.planned, g.percent, g.status], [10, 90, "good"], "90");
  eq([f.percent, f.status], [50, "fair"], "50");
  eq([l.planned, l.percent, l.status], [9, 11, "low"], "11");
  eq([v.percent, v.status], [10, "very low"], "10");
});
await test("AN36", "the percent is rounded to a whole number before the limits apply (PROVISIONAL)", () => {
  const p = plan({ start: P.windowDates(NOW)[14 - 3] });
  eq(byQuest(cards(p, ladderDays(lastDays(2))), "Set A").percent, 67, "2 of 3");
});
await test("AN37", "a side quest with no planned item in the window has the status no data and no percent", () => {
  const c = byQuest(cards(), "Set C");
  eq([c.planned, c.percent, c.status], [0, null, "no data"], "set-c");
  eq(P.STATUS_CLASS["no data"], "h-none", "grey class");
});
await test("AN38", "the lines of Progress", () => {
  eq([P.HEADING, P.NO_PLAN, P.READ_FAILED], ["Side quest steps", "No Plan data yet.", "The progress did not load. Try again later."], "lines");
});

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
