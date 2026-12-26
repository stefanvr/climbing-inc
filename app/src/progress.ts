// Analyse › Progress (concept/06-analyse.md, Progress; scenarios/analyse.md, AN33 to AN38): the card of each side quest of Program: its
// current step, the steps of its set, and the status from the share of planned items that the climber ticked in the chosen period.
// Pure functions: no DOM, no Firebase. The view (progress-view.ts) and the store (progress-store.ts) use them.
import { setExercises } from "./catalog";
import type { FitnessCatalog } from "./catalog";
import { activeMicroExercises, addDays, exerciseKey, exerciseTitle, habitKey, setTitle } from "./plan-logic";
import { MONTHS, clampBack, period, testDates } from "./period";
import type { Period, PeriodChoice, PeriodContext } from "./period";
import { plannedWork } from "./today";
import type { TodayPlan } from "./today";
import type { StoredDay } from "./today-log";

export const HEADING = "Side quest steps"; // PROVISIONAL: the heading is a default of the director
export const READ_FAILED = "The progress did not load. Try again later."; // PROVISIONAL: the wording
export const NO_PLAN = "No Plan data yet.";

// The status words are the hidden text of a card. PROVISIONAL: the words are defaults of the director.
export type Status = "good" | "fair" | "low" | "very low" | "no data";
export const STATUS_CLASS: Record<Status, string> = { good: "h-ok", fair: "h-caution", low: "h-alert", "very low": "h-danger", "no data": "h-none" };

// AN36: 90 and above good, 50 to 89 fair, 11 to 49 low, 10 and below very low. No planned item gives "no data".
export function statusOf(percent: number | null): Status {
  if (percent === null) return "no data";
  return percent >= 90 ? "good" : percent >= 50 ? "fair" : percent >= 11 ? "low" : "very low";
}

// AN35: the dates from `from` to `to`, oldest first; none when `from` is after `to`.
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

// AN44, AN46: the first planned day is the date of the first start entry of the activations of Planning; null when there is none.
// PROVISIONAL: the first start entry stands for the first planned item.
export function firstPlannedDay(plan: unknown): string | null {
  const acts = (plan as { planning?: { activations?: unknown } } | null)?.planning?.activations;
  if (!Array.isArray(acts)) return null;
  const dates = acts.filter((a) => a && a.change === "start" && typeof a.date === "string").map((a) => a.date as string).sort();
  return dates[0] ?? null;
}

// The period context of Progress: the test dates of Planning, and the first planned day in place of the first route.
export const progressContext = (plan: unknown, now: string): PeriodContext => ({ now, tests: testDates(plan), first: firstPlannedDay(plan) });

// AN44, AN45: the period of a choice, the dates that it counts and the day whose step shows. The dates run from the first planned day (no
// planned day before it) up to today (a later day never counts). `end` is the last day of the period, or today for the current one.
export interface ProgressRange { period: Period; dates: string[]; end: string }
export function progressPeriod(plan: unknown, kind: PeriodChoice["kind"], back: number, now: string): ProgressRange {
  const ctx = progressContext(plan, now);
  const p = period(kind, clampBack(kind, back, ctx), ctx);
  const end = p.to !== null && p.to < now ? p.to : now;
  const from = ctx.first === null || ctx.first === undefined ? null : p.from !== null && p.from > ctx.first ? p.from : ctx.first;
  return { period: p, dates: from === null ? [] : daysBetween(from, end), end };
}
export { clampBack };

export interface Card {
  quest: string; // the title of the side quest set
  step: string; // the name of the current step
  steps: number; // the segments of the bar
  filled: number; // the segments up to and including the current step
  status: Status;
  planned: number; // the planned items of the period
  ticked: number; // the planned items that carry a tick
  percent: number | null; // the whole percent; null without a planned item
  end: string; // the last day of the period, the day whose step shows
  first: string | null; // the first counted day of the period; null without a counted day
  last: string | null; // the last counted day of the period
  rows: ItemRow[]; // the planned items of the side quest: habits first, then the micro exercises in the order of the set
}
export interface ItemRow { title: string; ticked: number; planned: number }

const isTicked = (day: StoredDay | null | undefined, key: string): boolean => {
  const item = (day?.items as Record<string, { done?: unknown } | null> | undefined)?.[key];
  return !!item && typeof item === "object" && item.done === true;
};

// AN33 to AN37. `dates` are the days of the period; `days` holds the stored day of each (null for a date without a record); `end` is the last day
// of the period, the day whose step shows.
export function progressCards(plan: TodayPlan, cat: FitnessCatalog, days: Record<string, StoredDay | null | undefined>, dates: string[], end: string): Card[] {
  // The planned item keys of each date. The model of Today leaves out the item that a test replaces, so it is not planned here either.
  const planned = dates.map((d) => {
    const m = plannedWork(plan, cat, d);
    return [...m.habits, ...m.micro].map((r) => ({ key: r.key, title: r.title }));
  });
  return plan.program.side_quests.map((q) => {
    const habits = new Set(q.habits.map((h) => habitKey(h.id)));
    const prefix = exerciseKey(q.side_quest, "");
    let total = 0, ticked = 0;
    const byKey = new Map<string, ItemRow>();
    dates.forEach((d, i) => {
      for (const { key, title } of planned[i]) {
        if (!habits.has(key) && !key.startsWith(prefix)) continue;
        total++;
        const row = byKey.get(key) ?? { title, ticked: 0, planned: 0 };
        row.planned++;
        byKey.set(key, row);
        if (isTicked(days[d], key)) { ticked++; row.ticked++; }
      }
    });
    const percent = total ? Math.round((ticked / total) * 100) : null;
    const quest = setTitle(cat, q.side_quest);
    const steps = setExercises(cat.side_quest_sets.find((s) => s.id === q.set));
    const active = q.set ? activeMicroExercises(plan.planning, q.side_quest, end) : [];
    // PROVISIONAL: a side quest without a set has one step, named by its title, and the segment is filled; a set with no active exercise fills none.
    const step = !q.set ? quest : active.length ? active.map((id) => exerciseTitle(cat, id)).join(", ") : quest;
    const filled = !q.set ? 1 : Math.max(0, ...active.map((id) => steps.indexOf(id) + 1));
    // The order of Program: the habits as listed, then the micro exercises in the order of the set; an exercise that the set lacks comes last.
    const order = [...q.habits.map((h) => habitKey(h.id)), ...steps.map((id) => exerciseKey(q.side_quest, id))];
    const rank = (k: string) => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
    const rows = [...byKey.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([, r]) => r);
    return { quest, step, steps: q.set ? Math.max(steps.length, 1) : 1, filled, status: statusOf(percent), planned: total, ticked, percent, end, first: dates[0] ?? null, last: dates[dates.length - 1] ?? null, rows };
  });
}

// AN57 to AN59: the lines of the numbers dialog of a card. They come from the card itself, so the dialog and the card never disagree.
export const LIMITS_LINE = "90% and above good, 50–89% fair, 11–49% low, 10% and below very low.";
export const NO_PLANNED = "No planned item in this period."; // PROVISIONAL: the wording
export const NO_DAY = "No day in this period."; // PROVISIONAL: the wording
export interface CardDetail { period: string; share: string; status: Status; limits: string; rows: ItemRow[]; step: string }
const dayText = (d: string): string => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export function cardDetail(c: Card): CardDetail {
  const period = c.first === null || c.last === null ? NO_DAY : `${dayText(c.first)} to ${dayText(c.last)}`;
  const share = c.percent === null ? NO_PLANNED : `${c.ticked} of ${c.planned} planned items ticked (${c.percent}%)`;
  // PROVISIONAL: with no step started the line says so.
  const step = c.filled
    ? `Current step: ${c.step}, step ${c.filled} of ${c.steps}, active on ${dayText(c.end)}`
    : `Current step: ${c.step}, no step started, ${c.steps} ${c.steps === 1 ? "step" : "steps"}, on ${dayText(c.end)}`;
  return { period, share, status: c.status, limits: LIMITS_LINE, rows: c.rows, step };
}

// The reads of the view: the plan record and the stored day of each date. Both reads ask the server and write nothing.
export interface ProgressStore {
  plan(): Promise<unknown>;
  days(dates: string[]): Promise<(StoredDay | null)[]>;
}
