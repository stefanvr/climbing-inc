// The Strategy view (scenarios/plan.md, P2 to P6), the Program view (P15 to P18) and the Schedule view (P23 to P29). Pure DOM functions: the record comes in as an argument.
import type { FitnessCatalog } from "./catalog-view";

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
export interface Session { focus?: string; title?: string }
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
export interface Plan { strategy: Strategy; program?: Program; schedule?: Schedule }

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

const DASH = "–";
const testLabel = (id: string) => { const t = id.replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const table = (head: string[], rows: (El | string)[][]): El =>
  el("div", { class: "scroll" }, [el("table", {}, [
    el("thead", {}, [el("tr", {}, head.map((h) => el("th", {}, [h])))]),
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c, i) => el(i === 0 ? "th" : "td", {}, [c]))))),
  ])]);
const lines = (titles: string[]): El | string => (titles.length ? el("ul", { class: "items" }, titles.map((t) => el("li", {}, [t]))) : DASH);

// P15 to P17: the test values, the side quests in use and the warm-up routines. Titles, set forms and suggested doses come from the Catalog.
export function renderProgram(g: Program, cat: FitnessCatalog): El[] {
  const title = Object.fromEntries(cat.exercises.map((e) => [e.id, e.title]));
  const dose = Object.fromEntries(cat.exercises.map((e) => [e.id, e.suggested_dose ?? DASH]));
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
      table(["Exercise", "Dose"], r.items.map((i) => [title[i.exercise], dose[i.exercise]])),
    ]),
  ];
}

const WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const shortDay = (d: Weekday) => cap(d).slice(0, 3);
const KIND_LABEL: Record<ActivityKind, string> = { climbing: "Climbing", fitness: "Fitness", test: "Test" };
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
    ...(fitness ? [el("h3", {}, ["Fitness"]), rhythmTable(fitness, "Session", (x) => x.title ?? "")] : []),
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
