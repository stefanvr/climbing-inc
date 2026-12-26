// Drives AN48 to AN51 (scenarios/analyse.md): the pure model of the trends (src/trends.ts): one trend for each test value of Program, the
// measures of the chosen period only, the latest line, the points of the chart, the dashed step marks and the two sides. No browser, no
// Firebase. The module is bundled with vite. The Program and the measures are the generic fixture of tests/lib/progress-fixture.mjs.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MEASURES, catalog, measure, res, withTests } from "./lib/progress-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "trends-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "t"), emptyOutDir: true, minify: false, lib: { entry: SRC + "trends.ts", formats: ["es"], fileName: "t" } } });
const T = await import(pathToFileURL(join(out, "t", "t.js")).href);

const program = () => withTests().program;
const all = (ms = MEASURES, from = null, to = null) => T.trends(program(), catalog(), ms, from, to);
const by = (ts, id) => ts.find((t) => t.id === id);

await test("AN48", "one trend for each test value of Program, in the order of Program, with its title and the values oldest first", () => {
  const ts = all([...MEASURES].reverse());
  eq(ts.map((t) => [t.id, t.title]), [["push-test", "Push test"], ["grip-test", "Grip test"], ["weight-test", "Weight test (kg)"]], "order and titles");
  eq(by(ts, "push-test").series[0].points.map((p) => [p.date, p.value]), [["2026-10-05", 8], ["2026-11-02", 10], ["2026-11-30", 5], ["2026-12-14", 7]], "oldest first");
});
await test("AN48", "the latest line gives the number, the unit and, for a ladder test, the step title in brackets; an own value has no step", () => {
  const ts = all();
  eq(by(ts, "push-test").latest, [{ side: null, text: "7 reps (Exercise B)" }], "ladder");
  eq(by(ts, "weight-test").latest, [{ side: null, text: "63.5 kg" }], "own");
});
await test("AN48", "the points of the chart: the oldest on the left, a higher value higher up, the same x for a date in every series, the middle for one point", () => {
  const ps = by(all(), "push-test");
  const l = T.layout(ps);
  eq(l.series[0].points.map((p) => p.x), [10, 10 + (28 / 70) * 220, 10 + (56 / 70) * 220, 230], "x by date (first 10, last 230)");
  eq(l.series[0].points.map((p) => p.y).every((y, i, a) => i === 0 || (ps.series[0].points[i].value > ps.series[0].points[i - 1].value ? y < a[i - 1] : y > a[i - 1])), true, "up is higher");
  eq([Math.min(...l.series[0].points.map((p) => p.y)), Math.max(...l.series[0].points.map((p) => p.y))], [10, 54], "the extremes use the padding");
  const one = T.layout(by(all(MEASURES, "2026-12-01", "2026-12-25"), "push-test"));
  eq(one.series[0].points.map((p) => [p.x, p.y]), [[120, 32]], "one point in the middle");
});
await test("AN49", "a dashed mark stands between two points whose step differs, with the new step; none for the same step and none for an own value", () => {
  const ts = all();
  eq(T.layout(by(ts, "push-test")).marks.map((m) => [m.step, Math.round(m.x)]), [["Exercise B", Math.round((10 + (28 / 70) * 220 + 10 + (56 / 70) * 220) / 2)]], "one mark, at the middle of the two points");
  eq(T.layout(by(ts, "weight-test")).marks, [], "own value");
  eq(T.layout(by(all(MEASURES.slice(0, 2)), "push-test")).marks, [], "same step");
});
await test("AN50", "only the measures of the period count, the first and the last day of it included", () => {
  const dates = (ts) => by(ts, "push-test").series[0]?.points.map((p) => p.date) ?? [];
  eq(dates(all(MEASURES, "2026-11-02", "2026-11-30")), ["2026-11-02", "2026-11-30"], "both ends count");
  eq(dates(all(MEASURES, "2026-11-03", "2026-11-29")), [], "outside");
  eq(dates(all(MEASURES, null, "2026-11-02")), ["2026-10-05", "2026-11-02"], "no first date");
  eq(dates(all(MEASURES, null, null)).length, 4, "no bounds, all time");
});
await test("AN50", "a test value with no measure in the period keeps its trend with no series; one measure gives one point", () => {
  const ts = all(MEASURES, "2026-12-01", "2026-12-25");
  eq(ts.map((t) => [t.id, t.series.length]), [["push-test", 1], ["grip-test", 0], ["weight-test", 1]], "grip has no measure");
  eq(by(ts, "grip-test").latest, [], "no latest line");
  eq(by(ts, "push-test").series[0].points.length, 1, "one point");
  eq(T.layout(by(ts, "grip-test")), { series: [], marks: [] }, "nothing to draw");
});
await test("AN51", "a test value with two sides has two series, left then right, and a latest line for each side", () => {
  const g = by(all(), "grip-test");
  eq(g.series.map((s) => [s.side, s.points.map((p) => p.value)]), [["left", [12, 14]], ["right", [10, 11]]], "series");
  eq(g.latest, [{ side: "left", text: "14 seconds (Exercise F)" }, { side: "right", text: "11 seconds (Exercise F)" }], "latest");
  eq(T.layout(g).series.map((s) => s.side), ["left", "right"], "layout keeps both");
});
await test("AN51", "a result that the app cannot read is left out; a result of a test value that Program lacks is left out", () => {
  const bad = [measure("2026-12-14", [res("push-test", null, 7, "ex-b", "reps"), { id: "push-test", side: "up", value: 1 }, res("old-test", null, 3, null, "reps")])];
  const ts = all(bad);
  eq(by(ts, "push-test").series[0].points.map((p) => p.value), [7], "the readable result");
  eq(ts.length, 3, "only the test values of Program");
});
await test("AN48", "the title of a step that the Catalog lacks is its id", () => {
  const ts = all([measure("2026-12-14", [res("push-test", null, 7, "gone", "reps")])]);
  eq(by(ts, "push-test").latest, [{ side: null, text: "7 reps (gone)" }], "id");
});
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
