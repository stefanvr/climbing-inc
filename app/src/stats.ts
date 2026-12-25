// Analyse › Stats (scenarios/analyse.md, AN1 to AN12, AN21 to AN27): the numbers of the logged routes. Pure functions, no DOM and no
// Firebase: which routes count, what a send is, the six tiles, the rows of the table, the repeats filter, the rows of the pyramid, the
// grade order and the periods (the cycle bounds from the test dates, quarter, year, the limits of the arrows, the filter by period). The view (stats-view.ts) renders the result; the store (stats-store.ts) reads the routes.
import { addDays } from "./plan-logic";
import { GRADE, LETTERS, readRoute } from "./route-log";

export const EMPTY = "No stats yet. They appear here once routes are logged.";
export const ONLY_REPEATS = "Only repeats are logged so far.";
export const READ_FAILED = "The stats did not load. Try again later.";
export const NO_ROUTES = "No routes in this period.";
// The toggle chip in the dock: the label stays; the pressed state shows that the repeats are hidden (AN15).
export const REPEATS_LABEL = "Hide repeats";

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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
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

// AN27: the test dates of the plan record as far as it can be read: the `from` date of each entry of the kind test, sorted, without a
// double. A skip and a note are no test date. A record that is no map, or entries that are no list, give none.
export function testDates(plan: unknown): string[] {
  const entries = typeof plan === "object" && plan !== null ? (plan as { planning?: { entries?: unknown } }).planning?.entries : undefined;
  if (!Array.isArray(entries)) return [];
  const out = new Set<string>();
  for (const e of entries) {
    if (typeof e !== "object" || e === null) continue;
    const { kind, from } = e as { kind?: unknown; from?: unknown };
    if (kind === "test" && typeof from === "string" && DATE.test(from)) out.add(from);
  }
  return [...out].sort();
}

// AN21 to AN26: the period of the numbers. `back` counts the steps back from the current period (0 is the current one). `from` and `to`
// are the first and the last day (null: no bound).
export type PeriodKind = "all" | "cycle" | "quarter" | "year";
// `short` is the name that the chip shows on a narrow screen (AN21); the full `label` stays the accessible name.
export const PERIODS: { kind: PeriodKind; label: string; short: string; steps: boolean }[] = [
  { kind: "all", label: "All time", short: "All", steps: false },
  { kind: "cycle", label: "Cycle", short: "Cycle", steps: true },
  { kind: "quarter", label: "Quarter", short: "Q", steps: true },
  { kind: "year", label: "Year", short: "Year", steps: true },
];
export const DEFAULT_PERIOD: PeriodKind = "cycle";
export interface Period { kind: PeriodKind; from: string | null; to: string | null; label: string | null; hasPrev: boolean; hasNext: boolean }
export interface PeriodContext { now: string; tests: string[]; routes: StatRoute[] }

const pad = (n: number): string => String(n).padStart(2, "0");
const dayMonth = (d: string): string => `${parseInt(d.slice(8), 10)} ${MONTHS[parseInt(d.slice(5, 7), 10) - 1]}`;

export function period(kind: PeriodKind, back: number, ctx: PeriodContext): Period {
  const { now } = ctx;
  const first = ctx.routes.map((r) => r.date).filter((d): d is string => d !== null).sort()[0] ?? null;
  // A period has a step back while it starts after the first counted route.
  const made = (from: string | null, to: string | null, label: string | null, steps: boolean): Period =>
    ({ kind, from, to, label, hasPrev: steps && first !== null && from !== null && from > first, hasNext: steps && back > 0 });
  if (kind === "all") return made(null, null, null, false);
  const year = Number(now.slice(0, 4));
  if (kind === "year") {
    const y = year - back;
    return made(`${y}-01-01`, `${y}-12-31`, String(y), true);
  }
  if (kind === "quarter") {
    const n = year * 4 + Math.floor((Number(now.slice(5, 7)) - 1) / 3) - back, y = Math.floor(n / 4), q = n % 4;
    const next = q === 3 ? `${y + 1}-01-01` : `${y}-${pad(3 * (q + 1) + 1)}-01`;
    return made(`${y}-${pad(3 * q + 1)}-01`, addDays(next, -1), `Q${q + 1} ${y}`, true);
  }
  // A cycle starts at a test date up to today. Before the first test date the cycle starts at the first counted route.
  const starts = ctx.tests.filter((t) => t <= now).sort();
  if (first !== null && (starts.length === 0 || first < starts[0])) starts.unshift(first);
  if (starts.length === 0) starts.push(now);
  const i = Math.max(0, starts.length - 1 - back);
  const from = starts[i], to = i + 1 < starts.length ? addDays(starts[i + 1], -1) : now;
  return { ...made(from, to, `${dayMonth(from)} – ${dayMonth(to)}`, true), hasNext: i < starts.length - 1 };
}

// AN26: the counted routes of the period. A route without a date is in All time only.
export function routesIn(routes: StatRoute[], p: Period): StatRoute[] {
  if (p.from === null && p.to === null) return routes;
  return routes.filter((r) => r.date !== null && (p.from === null || r.date >= p.from) && (p.to === null || r.date <= p.to));
}

// Where the view reads: every logged route of the climber, across all dates, and the plan record (for the test dates).
export interface StatsStore { all(): Promise<{ id: string; data: unknown }[]>; plan(): Promise<unknown> }
