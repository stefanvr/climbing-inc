// Analyse › Progress (concept/06-analyse.md, Progress; scenarios/analyse.md, AN33 to AN38): the card of each side quest of Program: its
// current step, the steps of its set, and the status from the share of planned items that the climber ticked in the chosen period.
// Pure functions: no DOM, no Firebase. The view (progress-view.ts) and the store (progress-store.ts) use them.
import { setExercises } from "./catalog";
import type { FitnessCatalog } from "./catalog";
import { activeMicroExercises, addDays, exerciseKey, exerciseTitle, habitKey, setTitle } from "./plan-logic";
import { clampBack, period, testDates } from "./period";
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
}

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
    return [...m.habits, ...m.micro].map((r) => r.key);
  });
  return plan.program.side_quests.map((q) => {
    const habits = new Set(q.habits.map((h) => habitKey(h.id)));
    const prefix = exerciseKey(q.side_quest, "");
    let total = 0, ticked = 0;
    dates.forEach((d, i) => {
      for (const key of planned[i]) {
        if (!habits.has(key) && !key.startsWith(prefix)) continue;
        total++;
        if (isTicked(days[d], key)) ticked++;
      }
    });
    const percent = total ? Math.round((ticked / total) * 100) : null;
    const quest = setTitle(cat, q.side_quest);
    const steps = setExercises(cat.side_quest_sets.find((s) => s.id === q.set));
    const active = q.set ? activeMicroExercises(plan.planning, q.side_quest, end) : [];
    // PROVISIONAL: a side quest without a set has one step, named by its title, and the segment is filled; a set with no active exercise fills none.
    const step = !q.set ? quest : active.length ? active.map((id) => exerciseTitle(cat, id)).join(", ") : quest;
    const filled = !q.set ? 1 : Math.max(0, ...active.map((id) => steps.indexOf(id) + 1));
    return { quest, step, steps: q.set ? Math.max(steps.length, 1) : 1, filled, status: statusOf(percent), planned: total, ticked, percent };
  });
}

// The reads of the view: the plan record and the stored day of each date. Both reads ask the server and write nothing.
export interface ProgressStore {
  plan(): Promise<unknown>;
  days(dates: string[]): Promise<(StoredDay | null)[]>;
  // AN52: the stored measures with a date from `from` to `to` (both included, null is open), as stored and unchecked.
  measures(from: string | null, to: string | null): Promise<unknown[]>;
}
