// The types of the Catalog records (data/catalog/). Domain module: no DOM.
export interface Source { title: string; url?: string }
export interface Skill { id: string; title: string; type: string; level: string; description: string; look_at: string[]; common_errors: string[]; sources: Source[]; drills: string[] }
export interface Drill { id: string; title: string; short_description: string; complete_description: string[]; check: string }
export interface TrainingCatalog { skills: Skill[]; drills: Drill[] }
export interface Picture { alt: string; caption?: string }
export interface Exercise { id: string; title: string; type: string; unit?: string | string[]; per_side?: string; draft?: boolean; how?: string; look_at?: string[]; common_errors?: string[]; stop?: string; suggested_dose?: string; coaching_note?: string; safety_note?: string; picture?: Picture; content_gaps?: string[] }
export interface SideQuestSet { id: string; title: string; form: string; steps?: string[]; levels?: Record<string, string[]> }
export interface Hero { eyebrow: string; title: string; tagline: string }
export interface FitnessCatalog { hero: Hero; how_to_use: string[]; footer: string; exercises: Exercise[]; side_quest_sets: SideQuestSet[] }

// The exercise types in the order of the Fitness filter (scenarios/catalog.md, C30). Warm-up is the first and the one pressed at the start.
export const EXERCISE_TYPE_ORDER = ["warmup", "core", "mobility", "strength", "balance"];

// Cards follow the side quest ladders: the sets in data order, each set's steps in order. An exercise on
// no ladder (a levels set has no steps) comes after them, in data order (C25).
export function ladderOrder(catalog: FitnessCatalog): Exercise[] {
  const rank = new Map<string, number>();
  for (const sq of catalog.side_quest_sets) for (const id of sq.steps ?? []) if (!rank.has(id)) rank.set(id, rank.size);
  const key = (e: Exercise): number => rank.get(e.id) ?? rank.size;
  return catalog.exercises.map((e, i) => ({ e, i })).sort((a, b) => key(a.e) - key(b.e) || a.i - b.i).map((x) => x.e);
}

// The cards that the filter shows: the exercises of one type, in ladder order (C25, C30).
export const exercisesOfType = (catalog: FitnessCatalog, type: string): Exercise[] => ladderOrder(catalog).filter((e) => e.type === type);
