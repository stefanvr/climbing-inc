// C11 (scenarios/catalog.md): the rules for the catalog data. Returns the list of problems; an empty list means the data is valid.
export const SKILL_TYPES = ["feet", "body", "move"];
export const LEVELS = ["beginner", "intermediate", "advanced"];
export const EXERCISE_TYPES = ["warmup", "core", "mobility", "strength", "balance"];

export function validateCatalog(training, fitness) {
  const problems = [];
  const ids = (name, list) => {
    const seen = new Set();
    for (const r of list) {
      if (seen.has(r.id)) problems.push(`${name}: repeated id "${r.id}"`);
      seen.add(r.id);
    }
    return seen;
  };
  const drills = ids("drills", training.drills);
  ids("skills", training.skills);
  const exercises = ids("exercises", fitness.exercises);
  ids("side quest sets", fitness.side_quest_sets);

  for (const s of training.skills) {
    if (!SKILL_TYPES.includes(s.type)) problems.push(`skill ${s.id}: skill type "${s.type}" is not in the concept`);
    if (!LEVELS.includes(s.level)) problems.push(`skill ${s.id}: skill level "${s.level}" is not in the concept`);
    for (const d of s.drills) if (!drills.has(d)) problems.push(`skill ${s.id}: unknown drill "${d}"`);
  }
  for (const e of fitness.exercises) {
    if (!EXERCISE_TYPES.includes(e.type)) problems.push(`exercise ${e.id}: exercise type "${e.type}" is not in the concept`);
    const hasDose = e.suggested_dose !== undefined && e.suggested_dose !== null && e.suggested_dose !== "";
    if (e.type === "warmup" && !hasDose) problems.push(`exercise ${e.id}: a warm-up exercise needs a suggested dose`);
    if (e.type !== "warmup" && hasDose) problems.push(`exercise ${e.id}: only a warm-up exercise has a suggested dose`);
  }
  for (const q of fitness.side_quest_sets) {
    const steps = q.form === "levels" ? Object.values(q.levels ?? {}).flat() : q.steps ?? [];
    for (const x of steps) if (!exercises.has(x)) problems.push(`side quest ${q.id}: unknown exercise "${x}"`);
  }
  return problems;
}
