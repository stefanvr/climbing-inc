// The planned work of one date (scenarios/track.md, T2 to T8): the activity, the habits and the micro exercises.
// Track reads the plan record (Schedule, Program, Planning) and the Catalog; the Plan never reads Track. No DOM here.
import type { Exercise, FitnessCatalog } from "./catalog-view";
import type { Dose, Plan, Rhythm } from "./plan-view";
import { KIND_LABEL, activeItems, cap, doseText, exerciseKey, habitKey, weekLabel, weekdayOf } from "./plan-logic";

export interface TodayRow { title: string; dose: string | null; sideQuest: string | null }
export interface TodayModel {
  date: string;
  // label: "Climbing", "Fitness", "Re-test" or "No activity"; focus: the focus of the rhythm, or null.
  activity: { label: string; focus: string | null };
  habits: TodayRow[];
  micro: TodayRow[];
}
// The part of the plan record that Today reads. Each part is required: a record without one shows "No Plan data yet.".
export type TodayPlan = Required<Pick<Plan, "program" | "schedule" | "planning">>;

export const hasTodayData = (p: Plan | null | undefined): p is Plan & TodayPlan => !!p && !!p.program && !!p.schedule && !!p.planning;

// The focus of a rhythm on a date. A date before the `from` date of the rhythm has none. A rhythm with only one week runs every week.
function focusOf(r: Rhythm | undefined, date: string): string | null {
  if (!r || date < r.from) return null;
  const week = r.weeks.length === 1 ? r.weeks[0] : r.weeks.find((w) => w.week === weekLabel(date));
  const focus = week?.sessions[weekdayOf(date)]?.focus;
  return focus === undefined ? null : r.activity_type === "climbing" ? cap(focus) : focus;
}

export function plannedWork(plan: TodayPlan, cat: FitnessCatalog, date: string): TodayModel {
  const { program, schedule, planning } = plan;
  const weekday = weekdayOf(date);
  const ex = new Map<string, Exercise>(cat.exercises.map((e) => [e.id, e]));
  const sets = new Map(cat.side_quest_sets.map((s) => [s.id, s]));
  // An id that the Catalog lacks shows as the id, with a console error: Today does not break.
  const exTitle = (id: string) => { const e = ex.get(id); if (!e) { console.error(`Today: the Catalog has no exercise "${id}".`); return id; } return e.title; };
  const setTitle = (id: string) => { const s = sets.get(id); if (!s) { console.error(`Today: the Catalog has no side quest set "${id}".`); return id; } return s.title; };
  const dose = (d: { dose?: Dose }, id: string) => (d.dose ? doseText(d.dose, ex.get(id)) : null);

  // A re-test date is a date with an event that carries the marker `retest`. Without it the date is no re-test date.
  const retest = planning.entries.some((e) => e.kind === "event" && e.retest === true && e.from === date);
  const kind = schedule.weekly_routine[weekday];
  const activity = retest ? { label: "Re-test", focus: null }
    : kind === "climbing" || kind === "fitness" ? { label: KIND_LABEL[kind], focus: focusOf(schedule.rhythms.find((r) => r.activity_type === kind), date) }
    : { label: "No activity", focus: null }; // no activity, or a test day that is not a re-test date

  const active = activeItems(planning.activations, date);
  const habits: TodayRow[] = [];
  for (const q of program.side_quests) for (const h of q.habits) {
    const a = active.get(habitKey(h.id));
    if (a) habits.push({ title: exTitle(h.exercise), dose: dose(a, h.exercise), sideQuest: null });
  }
  const micro: TodayRow[] = [];
  for (const q of program.side_quests) {
    if (!q.set) continue;
    const days = schedule.side_quests.find((s) => s.side_quest === q.side_quest)?.micro_exercise_days ?? [];
    if (!days.includes(weekday)) continue;
    const steps = sets.get(q.set)?.steps ?? [];
    const prefix = exerciseKey(q.side_quest, "");
    const ids = [...active.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
    const order = (id: string) => { const i = steps.indexOf(id); return i < 0 ? steps.length : i; };
    ids.sort((a, b) => order(a) - order(b)); // the sort is stable: ids that the set lacks keep their order
    for (const id of ids) {
      if (retest && id === schedule.cycle.retest_replaces) continue; // the re-test replaces this exercise
      micro.push({ title: exTitle(id), dose: dose(active.get(exerciseKey(q.side_quest, id))!, id), sideQuest: setTitle(q.side_quest) });
    }
  }
  return { date, activity, habits, micro };
}
