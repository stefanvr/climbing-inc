// The Catalog views (scenarios/catalog.md). Pure DOM functions: the data comes in as arguments.
// Markup and labels follow the proof of concept (app/app.js, "catalog views").
export interface Source { title: string; url?: string }
export interface Skill { id: string; title: string; type: string; level: string; description: string; look_at: string[]; common_errors: string[]; sources: Source[]; drills: string[] }
export interface Drill { id: string; title: string; short_description: string; complete_description: string[]; check: string }
export interface TrainingCatalog { skills: Skill[]; drills: Drill[] }
export interface Exercise { id: string; title: string; type: string; unit?: string | string[]; per_side?: string; draft?: boolean; how?: string; look_at?: string[]; common_errors?: string[]; stop?: string; suggested_dose?: string }
export interface SideQuestSet { id: string; title: string; form: string; steps?: string[]; levels?: Record<string, string[]> }
export interface FitnessCatalog { exercises: Exercise[]; side_quest_sets: SideQuestSet[] }

type El = HTMLElement;
function el(tag: string, attrs: Record<string, string> = {}, kids: (El | string)[] = []): El {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
const items = (list: string[]): El => el("ul", {}, list.map((t) => el("li", {}, [t])));
const line = (label: string, text: string): El => el("p", {}, [el("span", { class: "label" }, [label + ":"]), " " + text]);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const byId = <T extends { id: string }>(list: T[]): Record<string, T> => Object.fromEntries(list.map((r) => [r.id, r]));

// Display labels of the concept (concept/01-catalog.md); the data holds lowercase ids.
const SKILL_TYPE: Record<string, string> = { feet: "FEET", body: "BODY", move: "MOVE" };
const LEVEL: Record<string, string> = { beginner: "Beginner · up to 5b", intermediate: "Intermediate · 5c–6b", advanced: "Advanced · 6b+" };
const LEVEL_ORDER = ["beginner", "intermediate", "advanced"];
const EXERCISE_TYPE: Record<string, string> = { warmup: "Warm-up", core: "Core", mobility: "Mobility", strength: "Strength", balance: "Balance" };
const EXERCISE_TYPE_ORDER = ["warmup", "core", "mobility", "strength", "balance"];
const UNIT_CARD: Record<string, string> = { seconds: "Seconds", reps: "Reps", kg: "Kg", "mm-edge": "Edge mm" };
const SIDE_CARD: Record<string, string> = { leg: "per leg", hand: "per hand" };

function drillBlock(d: Drill): El {
  return el("details", { class: "dr" }, [
    el("summary", {}, [el("b", { class: "dr-title" }, [d.title]), el("span", { class: "dr-short" }, [d.short_description])]),
    el("div", { class: "dr-desc" }, [items(d.complete_description)]),
    el("div", { class: "dr-check" }, [el("span", { class: "label" }, ["Check:"]), " " + d.check]),
  ]);
}

function skillCard(skill: Skill, drills: Record<string, Drill>): El {
  return el("article", { class: "skill", id: "skill-" + skill.id }, [
    el("h2", {}, [skill.title]),
    el("p", { class: "meta" }, [el("span", { class: "type" }, [SKILL_TYPE[skill.type]]), " · ", el("span", { class: "level" }, [LEVEL[skill.level]])]),
    el("p", { class: "desc" }, [skill.description]),
    el("h3", {}, ["What to look at"]), items(skill.look_at),
    el("h3", {}, ["Common errors"]), items(skill.common_errors),
    el("h3", {}, ["Sources"]),
    el("ul", {}, skill.sources.map((src) => el("li", {}, [src.url ? el("a", { href: src.url, rel: "noopener" }, [src.title]) : src.title]))),
    el("h3", {}, ["Drills"]),
    el("div", { class: "drills" }, skill.drills.map((id) => drillBlock(drills[id]))),
  ]);
}

// The view title (h1) is the caller's. Skills sort by level; skills of one level keep the data order.
export function renderTraining(catalog: TrainingCatalog): El[] {
  const drills = byId(catalog.drills);
  const sorted = catalog.skills
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (LEVEL_ORDER.indexOf(a.s.level) - LEVEL_ORDER.indexOf(b.s.level)) || (a.i - b.i))
    .map((x) => x.s);
  return sorted.map((s) => skillCard(s, drills));
}

function exerciseCard(e: Exercise): El {
  const meta: (El | string)[] = [EXERCISE_TYPE[e.type]];
  if (e.draft) meta.push(" · ", el("span", { class: "draft" }, ["Draft"]));
  const kids: (El | string)[] = [el("h3", {}, [e.title]), el("p", { class: "meta" }, meta)];
  if (e.how) kids.push(line("How", e.how));
  if (e.look_at?.length) kids.push(el("h4", {}, ["Look at"]), items(e.look_at));
  if (e.common_errors?.length) kids.push(el("h4", {}, ["Common errors"]), items(e.common_errors));
  if (e.stop) kids.push(line("Stop", e.stop));
  if (e.suggested_dose) kids.push(line("Suggested dose", e.suggested_dose));
  // No unit: no line (C7).
  const units = ([] as string[]).concat(e.unit ?? []);
  if (units.length) kids.push(line("Log unit", units.map((u) => UNIT_CARD[u]).join(", ") + (e.per_side ? " " + SIDE_CARD[e.per_side] : "")));
  return el("article", { class: "ex", id: "ex-" + e.id }, kids);
}

function sideQuestCard(sq: SideQuestSet, exercises: Record<string, Exercise>): El {
  const title = (id: string): string => exercises[id].title;
  const kids: El[] = [el("h3", {}, [sq.title])];
  if (sq.form === "levels") {
    for (const lv of LEVEL_ORDER) kids.push(el("h4", {}, [cap(lv)]), items((sq.levels?.[lv] ?? []).map(title)));
  } else {
    // A ladder: points on a line, all alike, because done and current steps are climber data.
    kids.push(el("ol", { class: "lsteps" }, (sq.steps ?? []).map((id) => el("li", {}, [title(id)]))));
  }
  return el("li", { class: "lcard" }, kids);
}

// A section of Fitness folds open and closed (C23). It starts closed; nothing saves its state.
function fold(title: string, body: El[]): El {
  return el("details", { class: "fold" }, [el("summary", {}, [el("h2", {}, [title])]), ...body]);
}

// Cards follow the side quest ladders: the sets in data order, each set's steps in order. An exercise on
// no ladder (a levels set has no steps) comes after them, in data order (C25).
function ladderOrder(catalog: FitnessCatalog): Exercise[] {
  const rank = new Map<string, number>();
  for (const sq of catalog.side_quest_sets) for (const id of sq.steps ?? []) if (!rank.has(id)) rank.set(id, rank.size);
  const key = (e: Exercise): number => rank.get(e.id) ?? rank.size;
  return catalog.exercises.map((e, i) => ({ e, i })).sort((a, b) => key(a.e) - key(b.e) || a.i - b.i).map((x) => x.e);
}

export function renderFitness(catalog: FitnessCatalog): El[] {
  const exercises = byId(catalog.exercises);
  const ordered = ladderOrder(catalog);
  const out: El[] = [fold("Side quests", [el("ul", { class: "lgrid" }, catalog.side_quest_sets.map((sq) => sideQuestCard(sq, exercises)))])];
  for (const t of EXERCISE_TYPE_ORDER) {
    const list = ordered.filter((e) => e.type === t);
    if (list.length) out.push(fold(EXERCISE_TYPE[t], list.map(exerciseCard)));
  }
  return out;
}
