// The Strategy view (scenarios/plan.md, P2 to P6), the Program view (P15 to P18), the Schedule view (P23 to P29) and the Planning view (P33 to P38). Pure DOM functions: the record comes in as an argument.
import type { FitnessCatalog, TrainingCatalog } from "./catalog-view";
import { KIND_LABEL, WEEKDAYS, cap, dayLabel, doseText, mondayOf, shortDay, weekLabel, weekdayOf } from "./plan-logic";

export interface Goal { id: string; text: string }
export interface QuarterGoals { id: string; quarter: string; goals: Goal[] }
export interface Rule { id: string; text: string }
export interface Strategy {
  theme: string;
  year_plan: { year: number; year_goal: string; quarter_goals: QuarterGoals[] };
  how_it_works: Rule[];
}
export interface TestValue { id: string; kind: "ladder" | "own"; side_quest?: string; unit?: string; per_side?: string }
export interface Habit { id: string; exercise: string }
export interface ProgramSideQuest { id: string; side_quest: string; habits: Habit[]; set?: string }
export interface WarmupRoutine { id: string; title: string; items: { id: string; exercise: string }[] }
export interface Program { test_values: TestValue[]; side_quests: ProgramSideQuest[]; warmup_routines: WarmupRoutine[] }
export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";
export type ActivityKind = "climbing" | "fitness" | "test";
export interface Session { focus?: string }
export interface RhythmWeek { id: string; week: string; sessions: Partial<Record<Weekday, Session>> }
export interface Rhythm { id: string; activity_type: "climbing" | "fitness"; from: string; weeks: RhythmWeek[] }
export interface ScheduleSideQuest { id: string; side_quest: string; micro_exercise_days: Weekday[] }
export interface Cycle { retest_every_weeks: number; retest_day: Weekday; retest_replaces: string; review: string }
export interface Schedule {
  weekly_routine: Record<Weekday, ActivityKind | null>;
  rhythms: Rhythm[];
  side_quests: ScheduleSideQuest[];
  cycle: Cycle;
}
export interface Dose { reps?: number; target?: number; edge_mm?: number; kg?: number }
export interface Activation { id: string; date: string; change: "start" | "dose" | "stop"; side_quest: string; habit?: string; exercise?: string; dose?: Dose }
export interface PlanningEntry { id: string; kind: "note" | "event"; from: string; until?: string; text: string; retest?: boolean }
export interface WarmupDose { date: string; item: string; dose: Dose }
export interface DrillEntry { id: string; kind: "drills"; week: string; date?: string; items: { id: string }[]; text?: string }
export interface Planning { activations: Activation[]; entries: (PlanningEntry | DrillEntry)[]; warmup_doses?: WarmupDose[] }
export interface Plan { strategy: Strategy; program?: Program; schedule?: Schedule; planning?: Planning }

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

const boldLine = (label: string, text: string) => el("p", {}, [el("strong", {}, [`${label}:`]), ` ${text}`]);

// P2 to P4: the theme, the year plan and the rules.
export function renderStrategy(p: Plan): El[] {
  const s = p.strategy;
  const yp = s.year_plan;
  return [
    el("h2", {}, ["Theme"]),
    el("p", {}, [s.theme]),
    el("h2", {}, [`Year plan (${yp.year})`]),
    boldLine("Year", yp.year_goal),
    ...yp.quarter_goals.map((q) => boldLine(q.quarter.split("-")[1], q.goals.map((g) => g.text).join(" "))),
    el("h2", {}, ["How it works"]),
    el("ul", {}, s.how_it_works.map((r) => el("li", {}, [r.text]))),
  ];
}

// P5: a climber without a plan record.
export function renderNoPlan(): El {
  return el("p", { class: "empty" }, ["No Strategy data yet."]);
}

// P18: a climber without a plan record, or with a record without a program.
export function renderNoProgram(): El {
  return el("p", { class: "empty" }, ["No Program data yet."]);
}

// P28: a climber without a plan record, or with a record without a schedule.
export function renderNoSchedule(): El {
  return el("p", { class: "empty" }, ["No Schedule data yet."]);
}

// P37: a climber without a plan record, or with a record without Planning data.
export function renderNoPlanning(): El {
  return el("p", { class: "empty" }, ["No Planning data yet."]);
}

const DASH = "–";
const SUGGESTED = " (suggested)";
// The dose of the latest warm-up dose change of an item on or before `now`; on one date the later in data order wins.
function warmupDoseOn(planning: Planning | undefined, item: string, now?: string): Dose | undefined {
  if (!now) return undefined;
  let best: WarmupDose | undefined;
  for (const c of planning?.warmup_doses ?? []) if (c.item === item && c.date <= now && (!best || c.date >= best.date)) best = c;
  return best?.dose;
}
const testLabel = (id: string) => { const t = id.replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const table = (head: string[], rows: (El | string)[][]): El =>
  el("div", { class: "scroll" }, [el("table", {}, [
    el("thead", {}, [el("tr", {}, head.map((h) => el("th", {}, [h])))]),
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c, i) => el(i === 0 ? "th" : "td", {}, [c]))))),
  ])]);
const lines = (titles: string[]): El | string => (titles.length ? el("ul", { class: "items" }, titles.map((t) => el("li", {}, [t]))) : DASH);

// P15 to P17, P44: the test values, the side quests in use and the warm-up routines. Titles, set forms and suggested doses come from the Catalog.
// The warm-up dose is the one exception to "Program reads no Planning": the view reads the latest warm-up dose change of Planning on or before `now`.
// Without one, the Catalog's suggested dose shows, marked " (suggested)".
export function renderProgram(g: Program, cat: FitnessCatalog, planning?: Planning, now?: string): El[] {
  const title = Object.fromEntries(cat.exercises.map((e) => [e.id, e.title]));
  const ex = Object.fromEntries(cat.exercises.map((e) => [e.id, e]));
  const dose = (item: { id: string; exercise: string }) => {
    const latest = warmupDoseOn(planning, item.id, now);
    if (latest) return doseText(latest, ex[item.exercise]);
    const suggested = ex[item.exercise].suggested_dose;
    return suggested ? `${suggested}${SUGGESTED}` : DASH;
  };
  const sets = Object.fromEntries(cat.side_quest_sets.map((x) => [x.id, x]));
  const inUse = g.side_quests.filter((q) => q.habits.length || q.set);
  return [
    el("h2", {}, ["Test values"]),
    table(["Test value", "Side quest", "Unit"], g.test_values.map((t) => [
      testLabel(t.id),
      t.side_quest ? sets[t.side_quest].title : DASH,
      t.kind === "ladder" ? "Per step" : `${t.unit ?? DASH}${t.per_side ? ` per ${t.per_side}` : ""}`,
    ])),
    el("h2", {}, ["Side quests in use"]),
    table(["Side quest", "Habits", "Micro exercises"], inUse.map((q) => [
      sets[q.side_quest].title,
      lines(q.habits.map((h) => title[h.exercise])),
      q.set ? `${sets[q.set].title} (${sets[q.set].form})` : DASH,
    ])),
    ...g.warmup_routines.flatMap((r) => [
      el("h2", {}, [r.title]),
      table(["Exercise", "Dose"], r.items.map((i) => [title[i.exercise], dose(i)])),
    ]),
  ];
}

// P26: a run of 3 or more consecutive days is a range ("Tue–Fri"); other days are a comma list ("Wed, Fri, Sun").
function dayList(days: Weekday[]): string {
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
// A table without column heads: the first cell of each row is a row head.
const headless = (rows: string[][]): El =>
  el("div", { class: "scroll" }, [el("table", {}, [
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c, i) => el(i === 0 ? "th" : "td", {}, [c]))))),
  ])]);

// P23 to P27: the weekly routine, the rhythms, the side quests with their days, and the cycle.
// Schedule reads the side quests and habits of Program (may be absent) and the titles of the Catalog.
export function renderSchedule(sc: Schedule, program: Program | undefined, cat: FitnessCatalog): El[] {
  const title = Object.fromEntries(cat.exercises.map((e) => [e.id, e.title]));
  const sets = Object.fromEntries(cat.side_quest_sets.map((x) => [x.id, x]));
  const rhythmTable = (r: Rhythm, last: string, text: (x: Session) => string): El => {
    const rows = r.weeks.flatMap((w) => {
      const days = WEEKDAYS.filter((d) => w.sessions[d]);
      return days.map((d, i) => el("tr", {}, [
        ...(i === 0 ? [el("th", { rowspan: String(days.length) }, [`Week ${w.week}`])] : []),
        el("th", {}, [shortDay(d)]),
        el("td", {}, [text(w.sessions[d]!)]),
      ]));
    });
    return el("div", { class: "scroll" }, [el("table", {}, [
      el("thead", {}, [el("tr", {}, ["Week", "Day", last].map((h) => el("th", {}, [h])))]),
      el("tbody", {}, rows),
    ])]);
  };
  const climbing = sc.rhythms.find((r) => r.activity_type === "climbing");
  const fitness = sc.rhythms.find((r) => r.activity_type === "fitness");
  const c = sc.cycle;
  return [
    el("h2", {}, ["Weekly routine"]),
    table(["Day", "Activity"], WEEKDAYS.map((d) => [shortDay(d), sc.weekly_routine[d] ? KIND_LABEL[sc.weekly_routine[d]!] : "No activity"])),
    el("h2", {}, ["Rhythm"]),
    ...(climbing ? [el("h3", {}, ["Climbing"]), rhythmTable(climbing, "Focus", (x) => cap(x.focus ?? ""))] : []),
    ...(fitness ? [el("h3", {}, ["Fitness"]), rhythmTable(fitness, "Focus", (x) => x.focus ?? "")] : []),
    el("h2", {}, ["Side quests"]),
    table(["Side quest", "Habits", "Micro exercise days"], (program?.side_quests ?? []).map((q) => {
      const days = sc.side_quests.find((x) => x.side_quest === q.side_quest)?.micro_exercise_days ?? [];
      return [sets[q.side_quest].title, lines(q.habits.map((h) => title[h.exercise])), days.length ? dayList(days) : DASH];
    })),
    el("h2", {}, ["Cycle"]),
    headless([
      ["Every", `${c.retest_every_weeks} weeks`],
      ["Day", cap(c.retest_day)],
      ["Note", `Replaces ${title[c.retest_replaces]}`],
      ["Review", c.review],
    ]),
  ];
}

// P33 to P36, P48: the timeline of Planning. One card per week that has an item: a table of Day and Change in date order.
// Planning reads the habits of Program and the titles, the units and the sides of the Catalog. `now` is the current date (YYYY-MM-DD).
const sentence = (t: string) => (/\.$/.test(t) ? t : `${t}.`);
// A day in the week of the card shows the weekday only; a day in another week keeps its date.
const dayIn = (monday: string, d: string) => (mondayOf(d) === monday ? shortDay(weekdayOf(d)) : dayLabel(d));

export function renderPlanning(pl: Planning, program: Program, cat: FitnessCatalog, now: string, training: TrainingCatalog): El[] {
  const ex = Object.fromEntries(cat.exercises.map((e) => [e.id, e]));
  const sets = Object.fromEntries(cat.side_quest_sets.map((x) => [x.id, x]));
  const warmupExercise = Object.fromEntries(program.warmup_routines.flatMap((r) => r.items.map((i) => [i.id, i.exercise])));
  const habitExercise = Object.fromEntries(program.side_quests.flatMap((q) => q.habits.map((h) => [h.id, h.exercise])));
  type Row = { date: string; day: (monday: string) => string; text: string };
  const rows: Row[] = [];
  pl.activations.forEach((a) => {
    const e = ex[a.habit ? habitExercise[a.habit] : a.exercise!];
    const name = e.title + (a.habit ? " (habit)" : ` in ${sets[a.side_quest].title}`);
    const text = a.change === "start" ? `Start ${name}${a.dose ? `, ${doseText(a.dose, e)}` : ""}` : a.change === "stop" ? `Stop ${name}` : `${name}: ${doseText(a.dose!, e)}`;
    rows.push({ date: a.date, day: (m) => dayIn(m, a.date), text });
  });
  // A warm-up dose change is an action, so it ends with no period: "<exercise title>: <dose> (warm-up)"
  (pl.warmup_doses ?? []).forEach((c) => {
    const e = ex[warmupExercise[c.item]];
    rows.push({ date: c.date, day: (m) => dayIn(m, c.date), text: `${e.title}: ${doseText(c.dose, e)} (warm-up)` });
  });
  const notes = pl.entries.filter((e): e is PlanningEntry => e.kind === "note");
  const events = pl.entries.filter((e): e is PlanningEntry => e.kind === "event");
  const drills = pl.entries.filter((e): e is DrillEntry => e.kind === "drills");
  notes.forEach((e) => rows.push({
    date: e.from, day: (m) => dayIn(m, e.from),
    text: e.until ? `${e.text}, until ${dayIn(mondayOf(e.from), e.until)}.` : sentence(e.text),
  }));
  events.forEach((e) => rows.push({
    date: e.from,
    day: (m) => (!e.until || e.until === e.from ? dayIn(m, e.from) : mondayOf(e.until) === m ? `${shortDay(weekdayOf(e.from))}–${shortDay(weekdayOf(e.until))}` : `${shortDay(weekdayOf(e.from))} – ${dayLabel(e.until)}`),
    text: sentence(e.text),
  }));
  // Date order; on one date the starts, changes and stops come first, then the warm-up dose changes, then the notes, then the events (the order of the list above).
  const ordered = rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r.date < b.r.date ? -1 : a.r.date > b.r.date ? 1 : a.i - b.i)).map((x) => x.r);
  const mondays = [...new Set([...ordered.map((r) => mondayOf(r.date)), ...drills.map((e) => e.week)])].sort();
  // P48: the group "Drills" of a week: the items of its drill entries in date order (an entry without a date counts as its week), then the texts.
  const titleOf = Object.fromEntries([...training.skills, ...training.drills].map((x) => [x.id, x.title]));
  const drillGroup = (m: string): El | null => {
    const es = drills.map((e, i) => ({ e, i })).filter((x) => x.e.week === m)
      .sort((a, b) => { const da = a.e.date ?? a.e.week, db = b.e.date ?? b.e.week; return da < db ? -1 : da > db ? 1 : a.i - b.i; }).map((x) => x.e);
    if (!es.length) return null;
    const texts = es.filter((e) => e.text).map((e) => { const t = sentence(e.text!); return t.charAt(0).toUpperCase() + t.slice(1); });
    return el("div", { class: "drills" }, [
      el("h4", {}, ["Drills"]),
      el("ul", { class: "items" }, es.flatMap((e) => e.items.map((it) => el("li", {}, [`${titleOf[it.id]} (${it.id})`])))),
      ...texts.map((t) => el("p", {}, [t])),
    ]);
  };
  const thisWeek = mondayOf(now);
  return mondays.map((m) => {
    const head: (El | string)[] = [`Week of ${dayLabel(m)} (${weekLabel(m)})`];
    if (m === thisWeek) head.push(" ", el("span", { class: "mark" }, ["this week"]));
    const inWeek = ordered.filter((r) => mondayOf(r.date) === m);
    const group = drillGroup(m);
    return el("div", { class: "week ex", ...(m === thisWeek ? { "aria-current": "date" } : {}) }, [
      el("h3", {}, head),
      ...(inWeek.length ? [el("div", { class: "scroll" }, [el("table", {}, [
        el("thead", {}, [el("tr", {}, ["Day", "Change"].map((h) => el("th", {}, [h])))]),
        el("tbody", {}, inWeek.map((r) => el("tr", {}, [el("td", { class: "when" }, [r.day(m)]), el("td", {}, [r.text])]))),
      ])])] : []),
      ...(group ? [group] : []),
    ]);
  });
}
