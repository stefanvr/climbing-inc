// The Strategy view (scenarios/plan.md, P2 to P6) and the Program view (P15 to P18). Pure DOM functions: the record comes in as an argument.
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
export interface ProgramSideQuest { id: string; side_quest: string; habits: Habit[]; set?: string; micro_exercises?: string[] }
export interface WarmupRoutine { id: string; title: string; items: { id: string; exercise: string }[] }
export interface Program { test_values: TestValue[]; side_quests: ProgramSideQuest[]; warmup_routines: WarmupRoutine[] }
export interface Plan { strategy: Strategy; program?: Program }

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
  const inUse = g.side_quests.filter((q) => q.habits.length || q.set || (q.micro_exercises ?? []).length);
  return [
    el("h2", {}, ["Test values"]),
    table(["Test value", "Side quest", "Unit"], g.test_values.map((t) => [
      testLabel(t.id),
      t.side_quest ? sets[t.side_quest].title : DASH,
      t.kind === "ladder" ? "Per step" : `${t.unit ?? DASH}${t.per_side ? ` per ${t.per_side}` : ""}`,
    ])),
    el("h2", {}, ["Side quests in use"]),
    table(["Side quest", "Habits", "Micro exercises", "Set", "Test values"], inUse.map((q) => [
      sets[q.side_quest].title,
      lines(q.habits.map((h) => title[h.exercise])),
      lines((q.micro_exercises ?? []).map((m) => title[m])),
      q.set ? `${sets[q.set].title} (${sets[q.set].form})` : DASH,
      g.test_values.filter((t) => t.side_quest === q.side_quest).map((t) => testLabel(t.id)).join(", ") || DASH,
    ])),
    ...g.warmup_routines.flatMap((r) => [
      el("h2", {}, [r.title]),
      table(["Exercise", "Dose"], r.items.map((i) => [title[i.exercise], dose[i.exercise]])),
    ]),
  ];
}
