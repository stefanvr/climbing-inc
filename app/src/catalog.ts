// The types of the Catalog records (data/catalog/). Domain module: no DOM.
export interface Source { title: string; url?: string }
export interface Skill { id: string; title: string; type: string; level: string; description: string; look_at: string[]; common_errors: string[]; sources: Source[]; drills: string[] }
export interface Drill { id: string; title: string; short_description: string; complete_description: string[]; check: string }
export interface TrainingCatalog { skills: Skill[]; drills: Drill[] }
export interface Picture { alt: string; caption?: string }
export interface Exercise { id: string; title: string; type: string; unit?: string | string[]; per_side?: string; draft?: boolean; how?: string; look_at?: string[]; common_errors?: string[]; stop?: string; suggested_dose?: string; coaching_note?: string; safety_note?: string; picture?: Picture; content_gaps?: string[] }
// A ladder lists `steps` (exercises of rising difficulty, in order). A set lists `exercises` (a group, no order of difficulty).
export interface SideQuestSet { id: string; title: string; form: "ladder" | "set"; steps?: string[]; exercises?: string[] }

// The exercise ids of a side quest set, in data order: the steps of a ladder or the exercises of a set (C10, C25, P39).
export const setExercises = (set: SideQuestSet | undefined): string[] => set?.steps ?? set?.exercises ?? [];
export interface Hero { title: string; tagline: string }
export interface FitnessCatalog { hero: Hero; how_to_use: string[]; footer: string; exercises: Exercise[]; side_quest_sets: SideQuestSet[] }

// The skill types in the order of the Training filter (scenarios/catalog.md, C40).
export const SKILL_TYPE_ORDER = ["move", "body", "feet"];

// C40: the skills that the filter shows: those of the types that are on; with none on, every skill.
export const skillsOfTypes = (skills: Skill[], on: string[]): Skill[] => (on.length ? skills.filter((s) => on.includes(s.type)) : skills);

// C2: the skills by level, beginner first; the skills of one level keep the data order. The input stays as it is.
export const LEVEL_ORDER = ["beginner", "intermediate", "advanced"];
export const skillsByLevel = (skills: Skill[]): Skill[] =>
  skills.map((s, i) => ({ s, i })).sort((a, b) => (LEVEL_ORDER.indexOf(a.s.level) - LEVEL_ORDER.indexOf(b.s.level)) || (a.i - b.i)).map((x) => x.s);

// The exercise types in the order of the Fitness filter (scenarios/catalog.md, C30). Warm-up is the first and the one pressed at the start.
export const EXERCISE_TYPE_ORDER = ["warmup", "core", "mobility", "strength", "balance"];

// Cards follow the side quest sets: the sets in data order, each set's exercises in order. An exercise in
// no set comes after them, in data order (C25).
export function setOrder(catalog: FitnessCatalog): Exercise[] {
  const rank = new Map<string, number>();
  for (const sq of catalog.side_quest_sets) for (const id of setExercises(sq)) if (!rank.has(id)) rank.set(id, rank.size);
  const key = (e: Exercise): number => rank.get(e.id) ?? rank.size;
  return catalog.exercises.map((e, i) => ({ e, i })).sort((a, b) => key(a.e) - key(b.e) || a.i - b.i).map((x) => x.e);
}

// The cards that the filter shows: the exercises of one type, in set order (C25, C30).
export const exercisesOfType = (catalog: FitnessCatalog, type: string): Exercise[] => setOrder(catalog).filter((e) => e.type === type);
