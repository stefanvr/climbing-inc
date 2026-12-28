// Logic that the Plan views and Track share: dates and weeks, the dose text and the active state of an item.
// Plan reads no Track. Track (today.ts) reads this file.
import type { Exercise, FitnessCatalog, TrainingCatalog } from "./catalog";
import type { ActivityKind, Activation, Dose, DrillEntry, Planning, PlanningEntry, Program, ProgramSideQuest, Schedule, TestEntry, WarmupDose, Weekday } from "./plan";

export const WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const shortDay = (d: Weekday) => cap(d).slice(0, 3);
export const KIND_LABEL: Record<ActivityKind, string> = { climbing: "Climbing", fitness: "Fitness", test: "Test" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const UNIT_SHORT: Record<string, string> = { seconds: "s", reps: "reps", kg: "kg" };
const utc = (d: string) => new Date(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const weekdayOf = (d: string): Weekday => WEEKDAYS[(utc(d).getUTCDay() + 6) % 7];
export const mondayOf = (d: string) => addDays(d, -WEEKDAYS.indexOf(weekdayOf(d)));
// "Mon 14 Dec"
export const dayLabel = (d: string) => `${shortDay(weekdayOf(d))} ${parseInt(d.slice(8), 10)} ${MONTHS[parseInt(d.slice(5, 7), 10) - 1]}`;
// "Mon 14 Dec 2026"
export const fullDayLabel = (d: string) => `${dayLabel(d)} ${d.slice(0, 4)}`;
// "Push-ups", "Dead hang": the name of a test value from its id (Program and Measure show it).
export const testLabel = (id: string) => { const t = id.replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
// A date after today (ISO dates compare as text). A later date has no form, no read and no save.
export const isLaterDate = (d: string, now: string) => d > now;

// ISO 8601 week number: week A is an odd week, week B an even one.
export function isoWeek(d: string): number {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + 3 - ((x.getUTCDay() + 6) % 7));
  const jan4 = new Date(Date.UTC(x.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((x.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}
export const weekLabel = (d: string): "A" | "B" => (isoWeek(d) % 2 === 1 ? "A" : "B");

// "3 reps", "1 × 30 s". An edge and a weight follow: "3 reps, 20 mm edge, 10 kg per hand".
// `ex` is the Catalog exercise; without it (an id that the Catalog lacks) the dose has no unit and no side.
export function doseText(dose: Dose, ex?: Exercise): string {
  const reps = dose.reps ?? 1;
  const unit = UNIT_SHORT[([] as string[]).concat(ex?.unit ?? [])[0]] ?? "";
  let t = dose.target !== undefined ? `${reps} × ${dose.target} ${unit}`.trimEnd() : `${reps} ${reps === 1 ? "rep" : "reps"}`;
  if (dose.edge_mm !== undefined) t += `, ${dose.edge_mm} mm edge`;
  if (dose.kg !== undefined) t += `, ${dose.kg} kg${ex?.per_side ? ` per ${ex.per_side}` : ""}`;
  return t;
}

// The key of the item of an activation: one habit, or one micro exercise of one side quest.
export const habitKey = (habit: string) => `habit:${habit}`;
export const exerciseKey = (sideQuest: string, exercise: string) => `exercise:${sideQuest}:${exercise}`;

// The items that are active on a date, with the dose of the newest start or dose change. A start turns an item on from its
// date, a stop turns it off from its date (the stop date is off). On one date the activations apply in data order.
// The map keeps the order in which the items first became active.
export function activeItems(activations: Activation[], date: string): Map<string, { dose?: Dose }> {
  const state = new Map<string, { on: boolean; dose?: Dose }>();
  activations
    .map((a, i) => ({ a, i }))
    .filter((x) => x.a.date <= date)
    .sort((x, y) => (x.a.date < y.a.date ? -1 : x.a.date > y.a.date ? 1 : x.i - y.i))
    .forEach(({ a }) => {
      const key = a.habit !== undefined ? habitKey(a.habit) : exerciseKey(a.side_quest, a.exercise!);
      const cur = state.get(key) ?? { on: false };
      if (a.change === "start") state.set(key, { on: true, dose: a.dose });
      else if (a.change === "dose") state.set(key, { ...cur, dose: a.dose });
      else state.set(key, { ...cur, on: false });
    });
  return new Map([...state].filter(([, v]) => v.on).map(([k, v]) => [k, { dose: v.dose }]));
}

// P25: the micro exercises of one side quest that are active on a date, as Catalog exercise ids, once each in the data order
// of their first activation. It uses activeItems, as Today and Planning do.
export function activeMicroExercises(planning: Planning | undefined, sideQuest: string, date: string): string[] {
  const acts = planning?.activations ?? [];
  const on = activeItems(acts, date);
  const ids: string[] = [];
  for (const a of acts) {
    if (a.habit === undefined && a.side_quest === sideQuest && a.exercise !== undefined && on.has(exerciseKey(sideQuest, a.exercise)) && !ids.includes(a.exercise)) ids.push(a.exercise);
  }
  return ids;
}

// AN34: the active steps of a side quest on a date, as Catalog exercise ids. They are the active micro exercises of the side quest (as above)
// and, for a ladder, each active habit whose exercise is a step of that ladder: a habit on the ladder counts as the step. A habit whose exercise is
// not on the ladder counts for nothing, and a set (form "set") has no habit step. A ladder lists the steps in the order of the ladder; an exercise
// that the ladder lacks comes last, in data order.
export function activeSteps(planning: Planning | undefined, cat: FitnessCatalog, q: ProgramSideQuest, date: string): string[] {
  const micro = q.set ? activeMicroExercises(planning, q.side_quest, date) : [];
  const set = cat.side_quest_sets.find((s) => s.id === q.set);
  if (set?.form !== "ladder") return micro;
  const ladder = set.steps ?? []; // the steps of a ladder (this file takes no value import of ./catalog: the scripts load it as it is)
  const on = activeItems(planning?.activations ?? [], date);
  const ids = [...micro];
  for (const h of q.habits) if (on.has(habitKey(h.id)) && ladder.includes(h.exercise) && !ids.includes(h.exercise)) ids.push(h.exercise);
  const rank = (id: string) => { const i = ladder.indexOf(id); return i < 0 ? ladder.length : i; };
  return ids.sort((a, b) => rank(a) - rank(b)); // the sort is stable
}

// P44: the dose of the latest warm-up dose change of an item on or before `now`; on one date the later in data order wins.
export function warmupDoseOn(planning: Planning | undefined, item: string, now?: string): Dose | undefined {
  if (!now) return undefined;
  let best: WarmupDose | undefined;
  for (const c of planning?.warmup_doses ?? []) if (c.item === item && c.date <= now && (!best || c.date >= best.date)) best = c;
  return best?.dose;
}

// P16: the side quests of Program in use: those with a habit or a set.
export const sideQuestsInUse = (program: Program): ProgramSideQuest[] => program.side_quests.filter((q) => q.habits.length || q.set);

// P26: a run of 3 or more consecutive days is a range ("Tue–Fri"); other days are a comma list ("Wed, Fri, Sun").
export function dayList(days: Weekday[]): string {
  const idx = days.map((d) => WEEKDAYS.indexOf(d)).sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    if (j - i >= 2) out.push(`${shortDay(WEEKDAYS[idx[i]])}–${shortDay(WEEKDAYS[idx[j]])}`);
    else for (let k = i; k <= j; k++) out.push(shortDay(WEEKDAYS[idx[k]]));
    i = j + 1;
  }
  return out.join(", ");
}

// P23: the rows of the weekly routine table. Each row has the short day, the activity and one or two week cells.
// A cell with `span` 2 fills the columns Week A and Week B.
export interface RoutineCell { text: string; span: 1 | 2 }
export interface RoutineRow { day: string; activity: string; cells: RoutineCell[] }
export function routineRows(sc: Schedule): RoutineRow[] {
  return WEEKDAYS.map((d) => {
    const kind = sc.weekly_routine[d];
    const day = shortDay(d);
    if (!kind || kind === "test") return { day, activity: kind ? KIND_LABEL[kind] : "No activity", cells: [{ text: "", span: 2 }] };
    const activity = KIND_LABEL[kind];
    const rhythm = sc.rhythms.find((r) => r.activity_type === kind);
    if (!rhythm) return { day, activity, cells: [{ text: "–", span: 2 }] };
    const text = (week: string) => {
      const focus = rhythm.weeks.find((w) => w.week === week)?.sessions[d]?.focus;
      return focus ? (kind === "climbing" ? cap(focus) : focus) : "–";
    };
    const hasB = rhythm.weeks.some((w) => w.week === "B");
    return { day, activity, cells: hasB ? [{ text: text("A"), span: 1 }, { text: text("B"), span: 1 }] : [{ text: text("A"), span: 2 }] };
  });
}

// P55: the mark of an item that the Catalog lacks. The title of such an item is its raw id followed by the mark.
// `PROVISIONAL: the wording of the mark.`
export const NOT_IN_CATALOG = "(not in Catalog)";
export const catalogTitle = (title: string | undefined, id: string): string => title ?? `${id} ${NOT_IN_CATALOG}`;
// P56: the titles of Program, Schedule and the warm-up routines. A micro set that the Catalog lacks has no form.
export const exerciseTitle = (cat: FitnessCatalog, id: string): string => catalogTitle(cat.exercises.find((e) => e.id === id)?.title, id);
export const setTitle = (cat: FitnessCatalog, id: string): string => catalogTitle(cat.side_quest_sets.find((x) => x.id === id)?.title, id);
export const setLabel = (cat: FitnessCatalog, id: string): string => {
  const set = cat.side_quest_sets.find((x) => x.id === id);
  return set ? `${set.title} (${set.form})` : catalogTitle(undefined, id);
};

const sentence = (t: string) => (/\.$/.test(t) ? t : `${t}.`);
// A day in the week of `monday` shows the weekday only; a day in another week keeps its date.
const dayIn = (monday: string, d: string) => (mondayOf(d) === monday ? shortDay(weekdayOf(d)) : dayLabel(d));

// One line of a Planning card. `day` is the Day cell: the weekday, because a row stands in the card of its own week.
export interface PlanningRow { date: string; day: string; text: string; note: boolean }

// P35, P36, P45, P50: the lines of Planning with their labels, in the order of the cards: the notes of a week stand first,
// in date order; the other rows follow in date order. On one date the starts, changes and stops come first, then the warm-up
// dose changes, then the tests and skips. An action line (start, change, stop, warm-up dose) ends with no period; a note, a test and a skip end with one.
export function planningRows(pl: Planning, program: Program, cat: FitnessCatalog): PlanningRow[] {
  const ex = Object.fromEntries(cat.exercises.map((e) => [e.id, e]));
  const sets = Object.fromEntries(cat.side_quest_sets.map((x) => [x.id, x]));
  const warmupExercise = Object.fromEntries(program.warmup_routines.flatMap((r) => r.items.map((i) => [i.id, i.exercise])));
  const habitExercise = Object.fromEntries(program.side_quests.flatMap((q) => q.habits.map((h) => [h.id, h.exercise])));
  const rows: PlanningRow[] = [];
  const add = (date: string, text: string, note = false) => rows.push({ date, day: shortDay(weekdayOf(date)), text, note });
  pl.activations.forEach((a) => {
    const id = a.habit ? (habitExercise[a.habit] ?? a.habit) : a.exercise!;
    const e: Exercise | undefined = ex[id];
    const name = catalogTitle(e?.title, id) + (a.habit ? " (habit)" : ` in ${catalogTitle(sets[a.side_quest]?.title, a.side_quest)}`);
    add(a.date, a.change === "start" ? `Start ${name}${a.dose ? `, ${doseText(a.dose, e)}` : ""}` : a.change === "stop" ? `Stop ${name}` : `${name}: ${doseText(a.dose!, e)}`);
  });
  (pl.warmup_doses ?? []).forEach((c) => {
    const id = warmupExercise[c.item] ?? c.item;
    const e: Exercise | undefined = ex[id];
    add(c.date, `${catalogTitle(e?.title, id)}: ${doseText(c.dose, e)} (warm-up)`);
  });
  pl.entries.filter((e): e is PlanningEntry => e.kind === "note")
    .forEach((e) => add(e.from, e.until ? `${e.text}, until ${dayIn(mondayOf(e.from), e.until)}.` : sentence(e.text), true));
  // A test with no text shows "Test", with no final period; a test or a skip with text keeps its final period.
  pl.entries.filter((e): e is TestEntry => e.kind === "test" || e.kind === "skip").forEach((e) => add(e.from, e.text ? sentence(e.text) : "Test"));
  return rows.map((r, i) => ({ r, i })).sort((a, b) => (Number(b.r.note) - Number(a.r.note)) || (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : a.i - b.i)).map((x) => x.r);
}

// P33: the Monday of each week that has a row or a drill entry, in date order.
export const weekStarts = (rows: PlanningRow[], pl: Planning): string[] =>
  [...new Set([...rows.map((r) => mondayOf(r.date)), ...pl.entries.filter((e): e is DrillEntry => e.kind === "drills").map((e) => e.week)])].sort();

// P51: the week cards of Planning in two sections. The previous week starts on the Monday before the Monday of `now`.
// Current: the weeks from that Monday on, oldest first. History: the older weeks, newest first. `weeks` is in date order (weekStarts).
export function splitWeeks(weeks: string[], now: string): { current: string[]; history: string[] } {
  const from = addDays(mondayOf(now), -7);
  return { current: weeks.filter((m) => m >= from), history: weeks.filter((m) => m < from).reverse() };
}

// The table rows of the card of the week that starts on `monday`: the rows that are no note (P50).
export const rowsOfWeek = (rows: PlanningRow[], monday: string): PlanningRow[] => rows.filter((r) => !r.note && mondayOf(r.date) === monday);

// P50: the texts of the notes of the week that starts on `monday`, in date order, with no date. They stand above the table.
export const notesOfWeek = (rows: PlanningRow[], monday: string): string[] => rows.filter((r) => r.note && mondayOf(r.date) === monday).map((r) => r.text);

// P34: the card of the week of `now` is the current one.
export const isThisWeek = (monday: string, now: string) => monday === mondayOf(now);

// P48: the group "Drills" of a week: the items of its drill entries in data order, entry by entry ("<title> (<id>)"), then the texts,
// each with a capital first letter and a final period. An entry with no items shows only its text. Null when the week has no drill entry.
export function drillGroup(pl: Planning, training: TrainingCatalog, monday: string): { items: string[]; texts: string[] } | null {
  const es = pl.entries.filter((e): e is DrillEntry => e.kind === "drills" && e.week === monday);
  if (!es.length) return null;
  const titleOf = Object.fromEntries([...training.skills, ...training.drills].map((x) => [x.id, x.title]));
  return {
    items: es.flatMap((e) => (e.items ?? []).map((it) => (titleOf[it.id] ? `${titleOf[it.id]} (${it.id})` : catalogTitle(undefined, it.id)))),
    texts: es.filter((e) => e.text).map((e) => cap(sentence(e.text!))),
  };
}
