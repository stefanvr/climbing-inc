// The small plan of the Plan and Today checks (P1, architecture.md): generic items only, no content of data/.
// The plan is app/tests/fixtures/plan/fixture-plan.json. Its catalog is the catalog fixture (fixtures/catalog/) plus
// fixtures/plan/catalog-extra.json, so that the plan holds habits, ladders with several steps and every unit.
// The dates are those of the shapes that the checks need: every weekday kind, both rhythm weeks, a re-test and a skip.
import { readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL(`../fixtures/${p}`, import.meta.url), "utf8"));

// A fresh copy on each call: a check may change it.
export const fixturePlan = () => read("plan/fixture-plan.json");
export const fixtureTraining = () => read("catalog/training-catalog.json");
export const fixtureCatalog = () => {
  const base = read("catalog/fitness-catalog.json");
  const extra = read("plan/catalog-extra.json");
  return { ...base, exercises: [...base.exercises, ...extra.exercises], side_quest_sets: [...base.side_quest_sets, ...extra.side_quest_sets] };
};
