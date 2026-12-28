// Plan › Progress (scenarios/plan.md, P58 to P64): the section "Fitness" with one card for each side quest that has a ladder, and the section "Climbing"
// with one card for each stage that holds a skill. Read-only: the record comes in as an argument, the model comes from progression.ts. The look is the style
// guide: health cards (`.hgrid`, `.hcard`, `.hmeter`) in the accent colour (`.h-accent`), and the plan cards (`.ex`).
import type { FitnessCatalog, TrainingCatalog } from "./catalog";
import type { Plan } from "./plan";
import { NO_EVALUATION, NO_PROGRESS, progressModel, shortDate, type ClimbSkill, type ClimbStage, type FitnessCard } from "./progression";
import { NOT_IN_CATALOG } from "./plan-logic";

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (Node | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

// P55: the mark of an item that the Catalog lacks shows muted, inside the text that the domain made.
const marked = (text: string): (El | string)[] => {
  const [head, ...rest] = text.split(NOT_IN_CATALOG);
  return rest.length ? [head, ...rest.flatMap((r) => [el("span", { class: "mark" }, [NOT_IN_CATALOG]), r])] : [text];
};

// P61: the card has the look of the health card with the accent colour, no information button and no status.
function fitnessCard(c: FitnessCard): El {
  const label = c.filled ? `Step ${c.filled} of ${c.steps}` : `No step started, ${c.steps} ${c.steps === 1 ? "step" : "steps"}`;
  return el("div", { class: "hcard h-accent" }, [
    el("div", { class: "hhead" }, [el("span", { class: "hname" }, [el("b", {}, [c.quest]), el("span", { class: "hsep" }, [" — "]), el("span", { class: c.filled ? "hstep" : "hstep none" }, [c.step])])]),
    el("ol", { class: "hmeter", "aria-label": label }, Array.from({ length: c.steps }, (_, i) => el("li", i < c.filled ? { class: "on" } : {}, [String(i + 1)]))),
    ...(c.line ? [el("p", { class: "hline" }, [c.line])] : []),
  ]);
}

// P62: the stage is a label, not a grade: no bar and no number. Each skill shows its title, then muted its type and its date, then its reason.
function skillItem(k: ClimbSkill, now: string): El {
  const meta = [k.type, shortDate(k.date, now)].filter((x) => x !== null).join(" · ");
  return el("li", {}, [
    el("b", { class: "sk-title" }, marked(k.title)),
    el("span", { class: "sk-meta" }, [meta]),
    ...(k.reason ? [el("p", { class: "sk-reason" }, [k.reason])] : []),
  ]);
}
function stageCard(s: ClimbStage, now: string): El {
  return el("div", { class: "stage ex", "data-stage": s.id }, [
    el("h3", {}, [s.label]),
    el("p", { class: "stage-meaning" }, [s.meaning]),
    el("ul", { class: "sk-list" }, s.skills.map((k) => skillItem(k, now))),
  ]);
}

// `now` is today (YYYY-MM-DD). A record without Program, and no record, show the line "No Progress data yet." (P63).
// PROVISIONAL: a Program with no side quest that has a ladder shows no heading "Fitness".
export function renderProgress(plan: Plan | null | undefined, fit: FitnessCatalog, training: TrainingCatalog, now: string): El[] {
  const m = progressModel(plan, fit, training, now);
  if (!m) return [el("p", { class: "empty" }, [NO_PROGRESS])];
  return [
    ...(m.fitness.length ? [el("h2", {}, ["Fitness"]), el("div", { class: "hgrid" }, m.fitness.map(fitnessCard))] : []),
    el("h2", {}, ["Climbing"]),
    ...(m.stages.length ? m.stages.map((s) => stageCard(s, now)) : [el("p", { class: "empty" }, [NO_EVALUATION])]),
  ];
}
