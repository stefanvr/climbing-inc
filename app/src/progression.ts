// Plan › Progress (concept/03-plan.md, Progress; scenarios/plan.md, P58 to P64): the Fitness cards and the Climbing stages. Domain module: no DOM,
// no Firebase. It reads the plan record (Program, Planning, progression), the Fitness Catalog and the Training catalog; `now` is today (YYYY-MM-DD).
import type { FitnessCatalog, TrainingCatalog } from "./catalog";
import { setExercises } from "./catalog";
import { MONTHS } from "./period";
import type { Plan, Stage } from "./plan";
import { activeSteps, catalogTitle, exerciseTitle, setTitle } from "./plan-logic";

export const NO_PROGRESS = "No Progress data yet.";
export const NO_EVALUATION = "No evaluation yet."; // PROVISIONAL: the wording
export const NO_START = "No start planned."; // PROVISIONAL: the wording
export const NOT_STARTED = "not started";

// The stages in the order of the view, with their meaning (the user's words). The label of "not-a-priority" is a director default (PROVISIONAL).
export const STAGES: { id: Stage; label: string; meaning: string }[] = [
  { id: "learning", label: "Learning", meaning: "Not yet familiar, I am learning it." },
  { id: "refining", label: "Refining", meaning: "I can use it, I improve timing and consistency." },
  { id: "validating", label: "Validating", meaning: "I check how well and how naturally I use it." },
  { id: "familiar", label: "Familiar", meaning: "I know it and have used it." },
  { id: "not-a-priority", label: "Not a current priority", meaning: "I leave it for later." },
];

// A date as "13 Dec"; with `now` the year follows when it is not the year of `now`.
export const shortDate = (d: string, now?: string): string => `${parseInt(d.slice(8), 10)} ${MONTHS[parseInt(d.slice(5, 7), 10) - 1]}${now === undefined || d.slice(0, 4) === now.slice(0, 4) ? "" : ` ${d.slice(0, 4)}`}`;

// P61: one card for each side quest of Program with a ladder. `filled` is the highest active step (0: none). `line` is the text under the bar.
export interface FitnessCard { quest: string; step: string; steps: number; filled: number; line: string | null }
// P60: a skill with its latest evaluation on or before `now`. `type` is null for a skill that the Catalog lacks.
export interface ClimbSkill { id: string; title: string; type: string | null; date: string; reason: string | null; missing: boolean }
export interface ClimbStage { id: Stage; label: string; meaning: string; skills: ClimbSkill[] }
export interface ProgressModel { fitness: FitnessCard[]; stages: ClimbStage[] }

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// P61: a later start of a step of the side quest (a micro exercise, or a habit whose exercise is on the ladder): the earliest date after
// `now`; on one date the first in data order.
function nextStart(plan: Plan, q: { side_quest: string; habits: { id: string; exercise: string }[] }, ladder: string[], now: string): { date: string; exercise: string } | null {
  let best: { date: string; exercise: string } | null = null;
  for (const a of plan.planning?.activations ?? []) {
    if (a.change !== "start" || a.date <= now || a.side_quest !== q.side_quest) continue;
    const exercise = a.exercise ?? q.habits.find((h) => h.id === a.habit)?.exercise;
    if (exercise === undefined || !ladder.includes(exercise)) continue;
    if (!best || a.date < best.date) best = { date: a.date, exercise };
  }
  return best;
}

export function fitnessCards(plan: Plan, cat: FitnessCatalog, now: string): FitnessCard[] {
  const out: FitnessCard[] = [];
  for (const q of plan.program?.side_quests ?? []) {
    const set = cat.side_quest_sets.find((s) => s.id === q.set);
    if (!q.set || set?.form !== "ladder") continue;
    const ladder = setExercises(set);
    const active = activeSteps(plan.planning, cat, q, now);
    const filled = Math.max(0, ...active.map((id) => ladder.indexOf(id) + 1));
    const quest = setTitle(cat, q.set);
    const step = active.length ? active.map((id) => exerciseTitle(cat, id)).join(", ") : NOT_STARTED;
    let line: string | null;
    if (active.length) line = filled < ladder.length ? `Next: ${exerciseTitle(cat, ladder[filled])}` : null;
    else {
      const next = nextStart(plan, q, ladder, now);
      line = next ? `Starts ${shortDate(next.date)}: ${exerciseTitle(cat, next.exercise)}` : NO_START;
    }
    out.push({ quest, step, steps: Math.max(ladder.length, 1), filled, line });
  }
  return out;
}

// P60: the stage of a skill is its latest evaluation on or before `now`; on one date the later in data order wins. Older ones stay in the data.
export function climbingStages(plan: Plan, training: TrainingCatalog, now: string): ClimbStage[] {
  const latest = new Map<string, { date: string; stage: Stage; reason: string | null }>();
  for (const e of plan.progression?.evaluations ?? []) {
    if (e.date > now) continue;
    const cur = latest.get(e.skill);
    if (!cur || e.date >= cur.date) latest.set(e.skill, { date: e.date, stage: e.stage, reason: e.reason ?? null });
  }
  const order = training.skills.map((s) => s.id);
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const ids = [...latest.keys()].sort((a, b) => rank(a) - rank(b)); // the sort is stable: a skill that the Catalog lacks comes last, in data order
  return STAGES.map((st) => ({
    ...st,
    skills: ids.filter((id) => latest.get(id)!.stage === st.id).map((id): ClimbSkill => {
      const sk = training.skills.find((s) => s.id === id);
      const l = latest.get(id)!;
      return { id, title: catalogTitle(sk?.title, id), type: sk ? cap(sk.type) : null, date: l.date, reason: l.reason, missing: !sk };
    }),
  })).filter((st) => st.skills.length > 0);
}

// P58: the model of the view, or null when the record has no Program.
export function progressModel(plan: Plan | null | undefined, cat: FitnessCatalog, training: TrainingCatalog, now: string): ProgressModel | null {
  if (!plan || !plan.program) return null;
  return { fitness: fitnessCards(plan, cat, now), stages: climbingStages(plan, training, now) };
}
