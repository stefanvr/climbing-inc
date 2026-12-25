// The periods of Analyse (concept/06-analyse.md, Periods; scenarios/analyse.md, AN21 to AN27, AN43): the bounds of a cycle, a quarter and a
// year, their labels and the limits of the arrows. Stats and Progress share this module and the one choice of the climber (PeriodChoice).
// Pure functions: no DOM, no Firebase. The picker and the chips are drawn by period-view.ts.
import { addDays } from "./plan-logic";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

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
// `first` is the first day of the data: the first counted route on Stats, the first planned day on Progress. A view may give `routes` in its
// place; the first day is then the earliest date of the routes.
export interface PeriodContext { now: string; tests: string[]; routes?: { date: string | null }[]; first?: string | null }
// AN43: the one choice of the climber, shared by the views of Analyse.
export interface PeriodChoice { kind: PeriodKind; back: number }
export const newChoice = (): PeriodChoice => ({ kind: DEFAULT_PERIOD, back: 0 });

const pad = (n: number): string => String(n).padStart(2, "0");
const dayMonth = (d: string): string => `${parseInt(d.slice(8), 10)} ${MONTHS[parseInt(d.slice(5, 7), 10) - 1]}`;
const firstOf = (ctx: PeriodContext): string | null =>
  ctx.first !== undefined ? ctx.first : (ctx.routes ?? []).map((r) => r.date).filter((d): d is string => d !== null).sort()[0] ?? null;

export function period(kind: PeriodKind, back: number, ctx: PeriodContext): Period {
  const { now } = ctx;
  const first = firstOf(ctx);
  // A period has a step back while it starts after the first day of the data.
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
  // A cycle starts at a test date up to today. Before the first test date the cycle starts at the first day of the data.
  const starts = ctx.tests.filter((t) => t <= now).sort();
  if (first !== null && (starts.length === 0 || first < starts[0])) starts.unshift(first);
  if (starts.length === 0) starts.push(now);
  const i = Math.max(0, starts.length - 1 - back);
  const from = starts[i], to = i + 1 < starts.length ? addDays(starts[i + 1], -1) : now;
  return { ...made(from, to, `${dayMonth(from)} – ${dayMonth(to)}`, true), hasNext: i < starts.length - 1 };
}

// AN43, AN46: a step back that passes the first period of a view stays on that period. A choice made on the other view may pass it.
export function clampBack(kind: PeriodKind, back: number, ctx: PeriodContext): number {
  for (let b = 0; b < back; b++) if (!period(kind, b, ctx).hasPrev) return b;
  return back;
}
