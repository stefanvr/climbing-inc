// The planned work of one date (scenarios/track/, T2 to T8): the activity, the habits and the micro exercises.
// Track reads the plan record (Schedule, Program, Planning) and the Catalog; the Plan never reads Track. No DOM here.
import { setExercises } from "./catalog";
import type { Exercise, FitnessCatalog } from "./catalog";
import type { Dose, Plan, Rhythm } from "./plan";
import { KIND_LABEL, activeItems, cap, doseText, exerciseKey, habitKey, weekLabel, weekdayOf } from "./plan-logic";
import { activityKey, addedKey } from "./today-log";

// key: the item key of the day record (concept/04-track/today.md, Day record); exercise: the Catalog id of its exercise;
// doseRaw: the dose of the date, as the plan holds it; dose: the same, as text.
export interface TodayRow { title: string; dose: string | null; sideQuest: string | null; key: string; exercise: string; doseRaw: Dose | null }
export interface TodayModel {
  date: string;
  // label: "Climbing", "Fitness", "Test" or "No activity"; focus: the focus of the rhythm, or null;
  // key: the item key of the activity, null for "No activity" (it has no tick).
  activity: { label: string; focus: string | null; key: string | null };
  habits: TodayRow[];
  micro: TodayRow[];
  // The dose of the date of each item that is active on it, by item key (habit or micro exercise). An added item of the
  // same key shows this dose, also when its side quest has no micro exercise day on the weekday.
  doses: Record<string, { dose: string | null; doseRaw: Dose | null }>;
}
// The part of the plan record that Today reads. Each part is required: a record without one shows "No Plan data yet.".
export type TodayPlan = Required<Pick<Plan, "program" | "schedule" | "planning">>;

export const hasTodayData = (p: Plan | null | undefined): p is Plan & TodayPlan => !!p && !!p.program && !!p.schedule && !!p.planning;
// T11: what the shell shows for the plan record. Nothing while it loads or after a failed read; the line "No Plan data yet." for a record
// that lacks Schedule, Program or Planning; Today otherwise.
export type TodayGate = { show: "nothing" } | { show: "no-data" } | { show: "view"; plan: Plan & TodayPlan };
export const todayGate = (p: Plan | null | "failed" | undefined): TodayGate => (p === undefined || p === "failed" ? { show: "nothing" } : hasTodayData(p) ? { show: "view", plan: p } : { show: "no-data" });

// The focus text of a rhythm on a date, as the plan holds it. A date before the `from` date of the rhythm has none. A rhythm with
// only one week runs every week.
function rhythmFocus(r: Rhythm | undefined, date: string): string | null {
  if (!r || date < r.from) return null;
  const week = r.weeks.length === 1 ? r.weeks[0] : r.weeks.find((w) => w.week === weekLabel(date));
  return week?.sessions[weekdayOf(date)]?.focus ?? null;
}
// The focus that Today shows: climbing with a capital, as Schedule does; fitness as it is.
function focusOf(r: Rhythm | undefined, date: string): string | null {
  const focus = rhythmFocus(r, date);
  return focus === null ? null : r?.activity_type === "climbing" ? cap(focus) : focus;
}

// S4: the focus that the climbing rhythm gives to a date, as the plan holds it ("technique"). A date whose weekday is not a climbing
// activity, a date before the rhythm and a plan without Schedule give none.
export function plannedClimbingFocus(plan: Plan | null | undefined, date: string): string | null {
  const s = plan?.schedule;
  if (!s || s.weekly_routine[weekdayOf(date)] !== "climbing") return null;
  return rhythmFocus(s.rhythms.find((r) => r.activity_type === "climbing"), date);
}

// The activity of a date, as Today's Activity row decides it: a test date is "test", else the kind of the weekly routine ("climbing" or
// "fitness"), else "none". A plan without Schedule cannot tell: null. Session reads it to decide whether its form starts open (S22).
export type DayActivity = "climbing" | "fitness" | "test" | "none";
function activityOf(schedule: NonNullable<Plan["schedule"]>, planning: Plan["planning"], date: string): DayActivity {
  if ((planning?.entries ?? []).some((e) => e.kind === "test" && e.from === date)) return "test";
  const kind = schedule.weekly_routine[weekdayOf(date)];
  return kind === "climbing" || kind === "fitness" ? kind : "none";
}
export const dayActivity = (plan: Plan | null | undefined, date: string): DayActivity | null => (plan?.schedule ? activityOf(plan.schedule, plan.planning, date) : null);

export function plannedWork(plan: TodayPlan, cat: FitnessCatalog, date: string): TodayModel {
  const { program, schedule, planning } = plan;
  const weekday = weekdayOf(date);
  const ex = new Map<string, Exercise>(cat.exercises.map((e) => [e.id, e]));
  const sets = new Map(cat.side_quest_sets.map((s) => [s.id, s]));
  // An id that the Catalog lacks shows as the id, with a console error: Today does not break.
  const exTitle = (id: string) => { const e = ex.get(id); if (!e) { console.error(`Today: the Catalog has no exercise "${id}".`); return id; } return e.title; };
  const setTitle = (id: string) => { const s = sets.get(id); if (!s) { console.error(`Today: the Catalog has no side quest set "${id}".`); return id; } return s.title; };
  const dose = (d: { dose?: Dose }, id: string) => (d.dose ? doseText(d.dose, ex.get(id)) : null);
  const row = (key: string, id: string, a: { dose?: Dose }, sideQuest: string | null): TodayRow => ({ title: exTitle(id), dose: dose(a, id), sideQuest, key, exercise: id, doseRaw: a.dose ?? null });

  // A test date is a date with a test entry of Planning, the baseline included. A skip date is no test day.
  const kind = activityOf(schedule, planning, date);
  const activity = kind === "test" ? { label: "Test", focus: null, key: activityKey("test") }
    : kind === "climbing" || kind === "fitness" ? { label: KIND_LABEL[kind], focus: focusOf(schedule.rhythms.find((r) => r.activity_type === kind), date), key: activityKey(kind) }
    : { label: "No activity", focus: null, key: null }; // no activity, or a test day that is not a test date

  const active = activeItems(planning.activations, date);
  const habits: TodayRow[] = [];
  for (const q of program.side_quests) for (const h of q.habits) {
    const a = active.get(habitKey(h.id));
    if (a) habits.push(row(habitKey(h.id), h.exercise, a, null));
  }
  const micro: TodayRow[] = [];
  for (const q of program.side_quests) {
    if (!q.set) continue;
    const days = schedule.side_quests.find((s) => s.side_quest === q.side_quest)?.micro_exercise_days ?? [];
    if (!days.includes(weekday)) continue;
    const steps = setExercises(sets.get(q.set));
    const prefix = exerciseKey(q.side_quest, "");
    const ids = [...active.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
    const order = (id: string) => { const i = steps.indexOf(id); return i < 0 ? steps.length : i; };
    ids.sort((a, b) => order(a) - order(b)); // the sort is stable: ids that the set lacks keep their order
    for (const id of ids) {
      if (kind === "test" && id === schedule.cycle.test_replaces) continue; // the test replaces this exercise
      micro.push(row(exerciseKey(q.side_quest, id), id, active.get(exerciseKey(q.side_quest, id))!, setTitle(q.side_quest)));
    }
  }
  const doses: TodayModel["doses"] = {};
  const habitExercise = new Map(program.side_quests.flatMap((q) => q.habits.map((h) => [h.id, h.exercise] as const)));
  for (const [key, a] of active) {
    const id = key.startsWith("habit:") ? habitExercise.get(key.slice("habit:".length)) : key.split(":")[2];
    if (id !== undefined) doses[key] = { dose: dose(a, id), doseRaw: a.dose ?? null };
  }
  return { date, activity, habits, micro, doses };
}

// The choice of an add button. `key` is the item key of the added item; `exercise` is the Catalog id of its exercise, or null for an
// activity.
export interface AddChoice { key: string; title: string; exercise: string | null; kind: "activity" | "habit" | "exercise" }
export interface AddChoices { activity: AddChoice[]; habits: AddChoice[]; micro: { name: string; items: AddChoice[] }[] }

// The three choices of a date (concept/04-track/today.md, Added items). The weekday and the activation do not limit the habits
// and the micro exercises, and the date's own items are offered too. The activity choice leaves out the type that the date plans.
export function addChoices(plan: TodayPlan, cat: FitnessCatalog, model: TodayModel): AddChoices {
  const title = (id: string) => cat.exercises.find((e) => e.id === id)?.title ?? id;
  const setTitle = (id: string) => cat.side_quest_sets.find((s) => s.id === id)?.title ?? id;
  const activity = (["climbing", "fitness"] as const)
    .filter((k) => model.activity.key !== activityKey(k))
    .map((k): AddChoice => ({ key: addedKey(activityKey(k)), title: KIND_LABEL[k], exercise: null, kind: "activity" }));
  // A habit is active on the date when the model holds its dose entry (the model is built from `activeItems`).
  const active = (h: { id: string }) => model.doses[habitKey(h.id)] !== undefined;
  const setOf = (q: { set?: string }) => setExercises(cat.side_quest_sets.find((s) => s.id === q.set));
  // PROVISIONAL: an exercise that is not active as habit on the date leaves "Add habit" when it is an exercise of the set of its side quest;
  // it stands in the group of its side quest then (concept/04-track/today.md, Added items).
  const habits = plan.program.side_quests.flatMap((q) => q.habits
    .filter((h) => active(h) || !setOf(q).includes(h.exercise))
    .map((h): AddChoice => ({ key: addedKey(habitKey(h.id)), title: title(h.exercise), exercise: h.exercise, kind: "habit" })));
  const micro = plan.program.side_quests.filter((q) => q.set).map((q) => ({
    name: setTitle(q.side_quest),
    items: setOf(q).filter((id) => !q.habits.some((h) => h.exercise === id && active(h))).map((id): AddChoice => ({ key: addedKey(exerciseKey(q.side_quest, id)), title: title(id), exercise: id, kind: "exercise" })),
  }));
  return { activity, habits, micro };
}
