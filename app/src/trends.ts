// Analyse › Progress › Trends (concept/06-analyse.md, Trends; scenarios/analyse.md, AN48 to AN51): the trend of each test value of Program over
// the measures of the chosen period. Pure functions: no DOM, no Firebase. The view (trends-view.ts) and the store (progress-store.ts) use them.
import type { FitnessCatalog } from "./catalog";
import type { Program } from "./plan";
import { readMeasures, testRows, type Side } from "./measure";
import { clampBack, period, type Period, type PeriodChoice } from "./period";
import { progressContext } from "./progress";

export const NO_VALUE = "No value in this period."; // PROVISIONAL: the wording
export const NO_TESTS = "No test values in Program."; // PROVISIONAL: the wording
export const READ_FAILED = "The trends did not load. Try again later."; // PROVISIONAL: the wording
export const NO_PLAN = "No Plan data yet.";

// The reads of the view: the plan record and the measures of a range. Both reads ask the server and write nothing.
export interface TrendsStore {
  plan(): Promise<unknown>;
  // AN52: the stored measures with a date from `from` to `to` (both included, null is open), as stored and unchecked.
  measures(from: string | null, to: string | null): Promise<unknown[]>;
}

// AN50, AN54: the period of a choice, with the rule of Progress for the first period (the first planned day). `from` is null on All time; `to` is the last day of
// the period, or today for the current one: a later day has no measure.
export interface TrendsRange { period: Period; from: string | null; to: string }
export function trendsPeriod(plan: unknown, choice: PeriodChoice, now: string): TrendsRange {
  const ctx = progressContext(plan, now);
  const p = period(choice.kind, clampBack(choice.kind, choice.back, ctx), ctx);
  return { period: p, from: p.from, to: p.to !== null && p.to < now ? p.to : now };
}

export interface TrendPoint { date: string; value: number; unit: string; step: string | null; stepTitle: string | null }
export interface TrendSeries { side: Side | null; points: TrendPoint[] } // the points run oldest first
export interface Trend { id: string; title: string; series: TrendSeries[]; latest: { side: Side | null; text: string }[] }

const sideRank = (s: Side | null) => (s === null ? 0 : s === "left" ? 1 : 2);
export const SIDE_WORD: Record<Side, string> = { left: "Left", right: "Right" };

// AN48 to AN51: one trend for each test value of Program, in plan order. `from` and `to` bound the period (both days count; null is open). A
// result of a test value that Program lacks, and a result that the stored record does not read, stay out. A test value with no measure keeps its trend with no series.
export function trends(program: Program | null | undefined, cat: FitnessCatalog, measures: unknown[], from: string | null, to: string | null): Trend[] {
  const rows = testRows(program, cat);
  const inPeriod = readMeasures(measures, rows.map((r) => r.id)).filter((m) => (from === null || m.date >= from) && (to === null || m.date <= to)).reverse(); // oldest first
  const titleOf = (step: string | null) => (step === null ? null : cat.exercises.find((e) => e.id === step)?.title ?? step);
  return rows.map((row) => {
    const bySide = new Map<Side | null, TrendPoint[]>();
    for (const m of inPeriod) {
      for (const r of m.results) {
        if (r.id !== row.id) continue;
        const list = bySide.get(r.side) ?? [];
        list.push({ date: m.date, value: r.value, unit: r.unit, step: r.step, stepTitle: titleOf(r.step) });
        bySide.set(r.side, list);
      }
    }
    const series = [...bySide].map(([side, points]) => ({ side, points })).sort((a, b) => sideRank(a.side) - sideRank(b.side));
    // AN48: the name is the title of the side quest set (the name on the card of Progress), else the label of the test value. In brackets: the step of the
    // latest measure of the period for a ladder test, the unit for an own test value. PROVISIONAL: a ladder test with no measure has no brackets.
    const set = cat.side_quest_sets.find((x) => x.id === program?.test_values.find((t) => t.id === row.id)?.side_quest);
    const lastPoint = series.flatMap((x) => x.points).reduce<TrendPoint | null>((best, p) => (best === null || p.date >= best.date ? p : best), null);
    const used = row.kind === "own" ? row.unit : lastPoint?.stepTitle ?? null;
    const title = `${set?.title ?? row.label}${used ? ` (${used})` : ""}`;
    const latest = series.map((s) => { const p = s.points[s.points.length - 1]; return { side: s.side, text: `${p.value} ${p.unit}` }; });
    return { id: row.id, title, series, latest };
  });
}

// AN48, AN49: the geometry of the chart in the box W x H. The oldest date is on the left, a higher value is higher up; the x of a date is the
// same in every series. A single date stands in the middle. A mark is the dashed line between two points of a series whose steps differ.
export const CHART = { w: 240, h: 64, padX: 10, padY: 10 };
export interface PlottedPoint extends TrendPoint { x: number; y: number }
export interface Layout { series: { side: Side | null; points: PlottedPoint[] }[]; marks: { x: number; step: string }[] }
const dayNumber = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000;
export function layout(t: Trend): Layout {
  const all = t.series.flatMap((s) => s.points);
  if (!all.length) return { series: [], marks: [] };
  const days = all.map((p) => dayNumber(p.date)), values = all.map((p) => p.value);
  const t0 = Math.min(...days), t1 = Math.max(...days), lo = Math.min(...values), hi = Math.max(...values);
  const { w, h, padX, padY } = CHART;
  const X = (date: string) => (t1 === t0 ? w / 2 : padX + ((dayNumber(date) - t0) / (t1 - t0)) * (w - 2 * padX));
  const Y = (v: number) => (hi === lo ? h / 2 : h - padY - ((v - lo) / (hi - lo)) * (h - 2 * padY));
  const series = t.series.map((s) => ({ side: s.side, points: s.points.map((p) => ({ ...p, x: X(p.date), y: Y(p.value) })) }));
  const marks: Layout["marks"] = [];
  for (const s of series) {
    s.points.forEach((p, i) => {
      const before = s.points[i - 1];
      if (!before || !p.step || !before.step || p.step === before.step) return;
      const x = (before.x + p.x) / 2, step = p.stepTitle ?? p.step;
      if (!marks.some((m) => m.x === x && m.step === step)) marks.push({ x, step });
    });
  }
  return { series, marks };
}
