// The Strategy view (scenarios/plan.md, P2 to P6), the Program view (P15 to P18), the Schedule view (P23 to P29) and the Planning view (P33 to P38). Pure DOM functions: the record comes in as an argument.
import type { Plan, Planning, Program, Schedule } from "./plan";
import type { Exercise, FitnessCatalog, TrainingCatalog } from "./catalog";
import { activeMicroExercises, cap, dayLabel, dayList, doseText, drillGroup, isThisWeek, notesOfWeek, exerciseTitle, NOT_IN_CATALOG, planningRows, rowsOfWeek, routineRows, setLabel, setTitle, sideQuestsInUse, splitWeeks, testLabel, warmupDoseOn, weekLabel, weekStarts } from "./plan-logic";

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
    el("div", { class: "ex" }, [el("p", {}, [s.theme])]),
    el("h2", {}, [`Year plan (${yp.year})`]),
    el("div", { class: "ex" }, [
      boldLine("Year", yp.year_goal),
      ...yp.quarter_goals.map((q) => boldLine(q.quarter.split("-")[1], q.goals.map((g) => g.text).join(" "))),
    ]),
    el("h2", {}, ["How it works"]),
    el("div", { class: "ex" }, [el("ul", {}, s.how_it_works.map((r) => el("li", {}, [r.text])))]),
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

// P55: the mark of an item that the Catalog lacks shows muted, inside the text that the domain made.
const marked = (text: string): (El | string)[] => {
  const [head, ...rest] = text.split(NOT_IN_CATALOG);
  return rest.length ? [head, ...rest.flatMap((r) => [el("span", { class: "mark" }, [NOT_IN_CATALOG]), r])] : [text];
};

const DASH = "–";
// A text cell may hold the mark of an item that the Catalog lacks (P57); `marked` wraps it.
const cell = (c: El | string): (El | string)[] => (typeof c === "string" ? marked(c) : [c]);
export const table = (head: string[], rows: (El | string)[][]): El =>
  el("div", { class: "scroll" }, [el("table", {}, [
    el("thead", {}, [el("tr", {}, head.map((h) => el("th", {}, [h])))]),
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c, i) => el(i === 0 ? "th" : "td", {}, cell(c)))))),
  ])]);
const lines = (titles: string[]): El | string => (titles.length ? el("ul", { class: "items" }, titles.map((t) => el("li", {}, marked(t)))) : DASH);

// P15 to P17, P44: the test values, the side quests in use and the warm-up routines. Titles, set forms and suggested doses come from the Catalog.
// The warm-up dose is the one exception to "Program reads no Planning": the view reads the latest warm-up dose change of Planning on or before `now`.
// A planned dose shows in bold (strong). Without one, the Catalog's suggested dose shows in plain text.
export function renderProgram(g: Program, cat: FitnessCatalog, planning?: Planning, now?: string): El[] {
  const inUse = sideQuestsInUse(g);
  return [
    el("h2", {}, ["Test values"]),
    table(["Test value", "Side quest", "Unit"], g.test_values.map((t) => [
      testLabel(t.id),
      t.side_quest ? setTitle(cat, t.side_quest) : DASH,
      t.kind === "ladder" ? "Per step" : `${t.unit ?? DASH}${t.per_side ? ` per ${t.per_side}` : ""}`,
    ])),
    el("h2", {}, ["Side quests"]),
    table(["Side quest", "Habits", "Micro exercises"], inUse.map((q) => [
      setTitle(cat, q.side_quest),
      lines(q.habits.map((h) => exerciseTitle(cat, h.exercise))),
      q.set ? setLabel(cat, q.set) : DASH,
    ])),
    ...renderWarmupRoutines(g, cat, planning, now, "h2"),
  ];
}

// P17, P44, H4: the warm-up routines of Program, each with a heading and a table of its items. Program shows them with the current date; the
// helper Warm-up (concept/04-track/helpers.md) shows them with the Track date and its own heading level. One function: the rule of the dose is one.
export function renderWarmupRoutines(g: Program, cat: FitnessCatalog, planning: Planning | undefined, now: string | undefined, heading: "h2" | "h3"): El[] {
  // P57: an exercise that the Catalog lacks has no unit and no suggested dose.
  const ex = Object.fromEntries(cat.exercises.map((e) => [e.id, e]));
  const dose = (item: { id: string; exercise: string }): El | string => {
    const latest = warmupDoseOn(planning, item.id, now);
    if (latest) return el("strong", {}, [doseText(latest, ex[item.exercise])]);
    return ex[item.exercise]?.suggested_dose || DASH;
  };
  return g.warmup_routines.flatMap((r) => [
    el(heading, {}, [r.title]),
    table(["Exercise", "Dose"], r.items.map((i) => [exerciseTitle(cat, i.exercise), dose(i)])),
  ]);
}

// A table without column heads: the first cell of each row is a row head.
const headless = (rows: string[][]): El =>
  el("div", { class: "scroll" }, [el("table", {}, [
    el("tbody", {}, rows.map((r) => el("tr", {}, r.map((c, i) => el(i === 0 ? "th" : "td", {}, cell(c)))))),
  ])]);

// P23 to P27: the weekly routine with the rhythms, the side quests with their days, and the cycle.
// Schedule reads the side quests and habits of Program (may be absent) and the titles of the Catalog. The view also reads the
// micro exercises of Planning (may be absent) that are active on `now` (YYYY-MM-DD); the data of Schedule holds nothing of Planning.
export function renderSchedule(sc: Schedule, program: Program | undefined, cat: FitnessCatalog, planning?: Planning, now?: string): El[] {
  const c = sc.cycle;
  return [
    el("h2", {}, ["Weekly routine"]),
    el("div", { class: "scroll" }, [el("table", {}, [
      el("thead", {}, [el("tr", {}, ["Day", "Activity", "Week A", "Week B"].map((h) => el("th", {}, [h])))]),
      el("tbody", {}, routineRows(sc).map((r) => el("tr", {}, [
        el("th", {}, [r.day]),
        el("td", {}, [r.activity]),
        ...r.cells.map((c) => el("td", c.span === 2 ? { colspan: "2" } : {}, [c.text])),
      ]))),
    ])]),
    el("h2", {}, ["Side quests"]),
    table(["Side quest", "Habits", "Micro exercise days"], (program?.side_quests ?? []).map((q) => {
      const days = sc.side_quests.find((x) => x.side_quest === q.side_quest)?.micro_exercise_days ?? [];
      // The current step: the active micro exercises by title, else the set name. PROVISIONAL: more than one active step shows joined with ", " in data order.
      const steps = now ? activeMicroExercises(planning, q.side_quest, now).map((id) => exerciseTitle(cat, id)) : [];
      const step = steps.length ? steps.join(", ") : setTitle(cat, q.side_quest);
      return [setTitle(cat, q.side_quest), lines(q.habits.map((h) => `Daily: ${exerciseTitle(cat, h.exercise)}`)), days.length ? `${dayList(days)}: ${step}` : DASH];
    })),
    el("h2", {}, ["Cycle test"]),
    headless([
      ["Every", `${c.test_every_weeks} weeks`],
      ["Day", cap(c.test_day)],
      ["Note", `Replaces ${exerciseTitle(cat, c.test_replaces)}`],
      ["Review", c.review],
    ]),
  ];
}

// P33 to P36, P48, P51 to P54: the timeline of Planning. One card per week that has an item: a table of Day and Change in date order.
// The cards stand in the section Current and in the fold section History (closed at each show); the domain splits them.
// Planning reads the habits of Program and the titles, the units and the sides of the Catalog. `now` is the current date (YYYY-MM-DD).
export function renderPlanning(pl: Planning, program: Program, cat: FitnessCatalog, now: string, training: TrainingCatalog): El[] {
  const ordered = planningRows(pl, program, cat);
  const drillList = (m: string): El | null => {
    const g = drillGroup(pl, training, m);
    if (!g) return null;
    return el("div", { class: "drills" }, [
      el("h4", {}, ["Drills"]),
      ...(g.items.length ? [el("ul", { class: "items" }, g.items.map((t) => el("li", {}, marked(t))))] : []),
      ...g.texts.map((t) => el("p", {}, [t])),
    ]);
  };
  const card = (m: string): El => {
    const thisWeek = isThisWeek(m, now);
    const head: (El | string)[] = [`Week of ${dayLabel(m)} (${weekLabel(m)})`];
    if (thisWeek) head.push(" ", el("span", { class: "mark" }, ["this week"]));
    const inWeek = rowsOfWeek(ordered, m);
    const notes = notesOfWeek(ordered, m);
    const group = drillList(m);
    return el("div", { class: "week ex", ...(thisWeek ? { "aria-current": "date" } : {}) }, [
      el("h3", {}, head),
      ...(notes.length ? [el("div", { class: "week-notes" }, [notes.length === 1 ? el("p", {}, [notes[0]]) : el("ul", {}, notes.map((t) => el("li", {}, [t])))])] : []),
      ...(inWeek.length ? [el("div", { class: "scroll" }, [el("table", {}, [
        el("thead", {}, [el("tr", {}, ["Day", "Change"].map((h) => el("th", {}, [h])))]),
        el("tbody", {}, inWeek.map((r) => el("tr", {}, [el("td", { class: "when" }, [r.day]), el("td", {}, marked(r.text))]))),
      ])])] : []),
      ...(group ? [group] : []),
    ]);
  };
  const { current, history } = splitWeeks(weekStarts(ordered, pl), now);
  return [
    ...(current.length ? [el("h2", {}, ["Current"]), ...current.map(card)] : []),
    ...(history.length ? [el("details", { class: "fold-section" }, [el("summary", {}, [el("h2", {}, ["History"])]), ...history.map(card)])] : []),
  ];
}
