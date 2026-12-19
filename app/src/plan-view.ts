// The Strategy view (scenarios/plan.md, P2 to P6). Pure DOM functions: the record comes in as an argument.
export interface Goal { id: string; text: string }
export interface QuarterGoals { id: string; quarter: string; goals: Goal[] }
export interface Rule { id: string; text: string }
export interface Strategy {
  theme: string;
  year_plan: { year: number; year_goal: string; quarter_goals: QuarterGoals[] };
  how_it_works: Rule[];
}
export interface Plan { strategy: Strategy }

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
