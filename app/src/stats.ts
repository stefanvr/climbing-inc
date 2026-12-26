// Analyse › Stats (scenarios/analyse.md, AN1 to AN12, AN21 to AN27): the numbers of the logged routes. Pure functions, no DOM and no
// Firebase: which routes count, what a send is, the six tiles, the rows of the table, the repeats filter, the rows of the pyramid, the
// grade order and the periods (the cycle bounds from the test dates, quarter, year, the limits of the arrows, the filter by period). The view (stats-view.ts) renders the result; the store (stats-store.ts) reads the routes.
import { MONTHS } from "./period";
import { GRADE, LETTERS, readRoute } from "./route-log";
import type { Period } from "./period";

// The periods are shared with Progress and live in period.ts (scenarios/analyse.md, AN21 to AN27, AN43).
export { DEFAULT_PERIOD, PERIODS, clampBack, period, testDates } from "./period";
export type { Period, PeriodChoice, PeriodContext, PeriodKind } from "./period";

export const EMPTY = "No stats yet. They appear here once routes are logged.";
export const ONLY_REPEATS = "Only repeats are logged so far.";
export const READ_FAILED = "The stats did not load. Try again later.";
export const NO_ROUTES = "No routes in this period.";
// The toggle chip in the dock: the label stays; the pressed state shows that the repeats are hidden (AN15).
export const REPEATS_LABEL = "Hide repeats";

// The legend button "Hide goes" (AN60 to AN62) hides the go results in the chart; the tiles and the table keep them.
// The caption switches with the state, as the old legend button did. PROVISIONAL: the plural "goes".
export const goesLabel = (hidden: boolean): string => (hidden ? "Show goes" : "Hide goes");
export const NO_SENDS = "No sends to show."; // PROVISIONAL: the line of a chart that keeps no bar (AN61)
export const DIAGRAM_ONLY_KEY = "climbing-inc.statsDiagramOnly";
type Storage1 = Pick<Storage, "getItem" | "setItem" | "removeItem">;
// The rows of the chart: without `diagramOnly` all rows; with it no go, and no row that holds only goes (AN60).
export function diagramRows(rows: StatRow[], diagramOnly: boolean): StatRow[] {
  if (!diagramOnly) return rows;
  return rows.map((r) => ({ ...r, go: 0 })).filter((r) => r.os + r.fl + r.rp > 0);
}
// AN62: the choice stays on the device. A missing or broken value, and a blocked storage, mean not pressed.
export function readDiagramOnly(storage: Storage1 | null): boolean {
  try { return storage?.getItem(DIAGRAM_ONLY_KEY) === "1"; } catch { return false; }
}
export function keepDiagramOnly(storage: Storage1 | null, on: boolean): void {
  try { if (on) storage?.setItem(DIAGRAM_ONLY_KEY, "1"); else storage?.removeItem(DIAGRAM_ONLY_KEY); } catch { /* storage blocked: the choice is not kept */ }
}

// A route that Stats counts: a route (not a boulder) with a grade and a rope. `date` is null when the record holds no date.
export interface StatRoute { date: string | null; grade: string; rope: "top_rope" | "lead"; result: string | null; repeat: boolean }

const DATE = /^\d{4}-\d{2}-\d{2}$/;
// AN2, AN12: the routes of the store, as far as the app can read them. A boulder, a route without a rope and a route without a
// grade are left out.
export function statRoutes(items: { id: string; data: unknown }[]): StatRoute[] {
  const out: StatRoute[] = [];
  for (const { id, data } of items) {
    const row = readRoute(id, data);
    if (!row || row.kind === "boulder" || row.grade === null || (row.rope !== "top_rope" && row.rope !== "lead")) continue;
    const own = typeof data === "object" && data !== null ? (data as { date?: unknown }).date : null;
    const date = typeof own === "string" && DATE.test(own) ? own : DATE.test(id.slice(0, 10)) ? id.slice(0, 10) : null;
    out.push({ date, grade: row.grade, rope: row.rope, result: row.result, repeat: row.repeat });
  }
  return out;
}

// AN11: the order of the grades: a number, then a, a+, b, b+, c, c+ ("4" < "4a" < "4a+" < "4b").
export function gradeRank(grade: string): number {
  const m = GRADE.exec(grade);
  if (!m) return -1;
  return Number(m[1]) * 10 + (m[2] ? 1 + LETTERS.indexOf(m[2]) : 0);
}

// AN3: a send is a route with the result onsight, flash or redpoint. A go and a route without a result are no send.
export const isSend = (r: { result: string | null }): boolean => r.result === "onsight" || r.result === "flash" || r.result === "redpoint";

export interface Tile { value: string; label: string }
export interface StatRow { grade: string; rope: "top_rope" | "lead"; os: number; fl: number; rp: number; go: number; sends: number; first: number }
export interface Stats { tiles: Tile[]; rows: StatRow[]; onlyRepeats: boolean }

const percent = (x: number, y: number): string => (y === 0 ? "–" : `${Math.round((100 * x) / y)}%`);

function highest(sends: StatRoute[], rope: string): string {
  let best: string | null = null;
  for (const r of sends) if (r.rope === rope && (best === null || gradeRank(r.grade) > gradeRank(best))) best = r.grade;
  return best ?? "–";
}

// AN8: one row for each grade and rope with a route with a result, easiest grade first, top-rope before lead. A route without a
// result has no row.
function tableRows(routes: StatRoute[]): StatRow[] {
  const by = new Map<string, StatRow>();
  for (const r of routes) {
    if (r.result === null) continue;
    const key = `${r.grade}|${r.rope}`;
    let row = by.get(key);
    if (!row) by.set(key, (row = { grade: r.grade, rope: r.rope, os: 0, fl: 0, rp: 0, go: 0, sends: 0, first: 0 }));
    if (r.result === "onsight") row.os++;
    else if (r.result === "flash") row.fl++;
    else if (r.result === "redpoint") row.rp++;
    else if (r.result === "go") row.go++;
    if (isSend(r)) { row.sends++; if (!r.repeat) row.first++; }
  }
  return [...by.values()].sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || (a.rope === b.rope ? 0 : a.rope === "top_rope" ? -1 : 1));
}

// AN1, AN4 to AN9: the stats of the counted routes, or null when there is none. Start reads every counted route, also one without a result. The tiles count all routes; the rows leave the
// repeats out when `hideRepeats` is set (AN9).
export function computeStats(routes: StatRoute[], hideRepeats: boolean): Stats | null {
  if (!routes.length) return null;
  const sends = routes.filter(isSend);
  const first = sends.filter((r) => !r.repeat).length;
  const lead = sends.filter((r) => r.rope === "lead").length;
  const start = routes.map((r) => r.date).filter((d): d is string => d !== null).sort()[0];
  const tiles: Tile[] = [
    { value: start ? `${MONTHS[Number(start.slice(5, 7)) - 1]} ${start.slice(0, 4)}` : "–", label: "Start" },
    { value: highest(sends, "top_rope"), label: "Highest: top-rope" },
    { value: highest(sends, "lead"), label: "Highest: lead" },
    { value: String(sends.length), label: "Ascents logged" },
    { value: percent(first, sends.length), label: `First sends (${first} of ${sends.length})` },
    { value: percent(lead, sends.length), label: `Lead share (${lead} of ${sends.length})` },
  ];
  const rows = tableRows(hideRepeats ? routes.filter((r) => !r.repeat) : routes);
  return { tiles, rows, onlyRepeats: hideRepeats && rows.length === 0 && tableRows(routes).length > 0 };
}

// AN10: one bar of the pyramid: the segments from the middle outward (onsight, flash, redpoint, go) and the sends after it.
export type Kind = "os" | "fl" | "rp" | "go";
export interface Bar { segments: { kind: Kind; n: number }[]; sends: number }
export interface PyramidRow { grade: string; lead: Bar | null; top: Bar | null }
export function pyramidRows(rows: StatRow[]): PyramidRow[] {
  const out: PyramidRow[] = [];
  for (const r of rows) {
    let row = out.find((x) => x.grade === r.grade);
    if (!row) out.push((row = { grade: r.grade, lead: null, top: null }));
    const kinds: Kind[] = ["os", "fl", "rp", "go"];
    const bar: Bar = { segments: kinds.filter((k) => r[k] > 0).map((k) => ({ kind: k, n: r[k] })), sends: r.sends };
    if (r.rope === "lead") row.lead = bar; else row.top = bar;
  }
  return out.sort((a, b) => gradeRank(b.grade) - gradeRank(a.grade));
}

// AN26: the counted routes of the period. A route without a date is in All time only.
export function routesIn(routes: StatRoute[], p: Period): StatRoute[] {
  if (p.from === null && p.to === null) return routes;
  return routes.filter((r) => r.date !== null && (p.from === null || r.date >= p.from) && (p.to === null || r.date <= p.to));
}

// Where the view reads: every logged route of the climber, across all dates, and the plan record (for the test dates).
export interface StatsStore { all(): Promise<{ id: string; data: unknown }[]>; plan(): Promise<unknown> }
