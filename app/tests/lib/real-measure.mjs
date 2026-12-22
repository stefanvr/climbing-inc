// The signed-in Measure check runs on the real plan record, because the app bundles the real Catalog (P1, architecture.md).
// It names no item: this helper picks the rows and the steps from the data by structure and works out the lines that the page shows.
// The rules of the rows (order, units, sides, lines) have literal rows on the fixture in measure-data.check.mjs.
import { readFileSync } from "node:fs";

const json = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8"));
const label = (id) => { const t = id.replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };

export function realMeasure() {
  const plan = json("data/maintained/plan.json"), cat = json("data/catalog/fitness-catalog.json");
  const exercise = (id) => cat.exercises.find((e) => e.id === id);
  const unitOf = (id) => [].concat(exercise(id)?.unit ?? [])[0];
  const rows = plan.program.test_values.map((t) => {
    const q = plan.program.side_quests.find((x) => x.side_quest === t.side_quest);
    const set = cat.side_quest_sets.find((s) => s.id === q?.set);
    return { id: t.id, kind: t.kind, label: label(t.id), steps: t.kind === "ladder" ? set?.steps ?? [] : [], own: t };
  });
  const ladders = rows.filter((r) => r.kind === "ladder");
  const known = (s) => ["reps", "seconds", "kg"].includes(unitOf(s));
  // A ladder row with a step that has a unit and no side, a ladder row with a step that has a side, an own row without a side.
  const plain = ladders.map((r) => ({ row: r, step: r.steps.find((s) => known(s) && !exercise(s).per_side) })).find((x) => x.step);
  const sided = ladders.map((r) => ({ row: r, step: r.steps.find((s) => known(s) && exercise(s).per_side) })).find((x) => x.step);
  const own = rows.find((r) => r.kind === "own" && !r.own.per_side);
  const result = (row, step, side, value) => ({ id: row.id, side, value, step, unit: step ? unitOf(step) : row.own.unit });
  // The line of a result in the history, as the page shows it.
  const line = (r) => {
    const row = rows.find((x) => x.id === r.id);
    return `${row?.label ?? r.id}${r.side ? `, ${r.side}` : ""}: ${r.value} ${r.unit}${r.step ? ` (${exercise(r.step)?.title ?? r.step})` : ""}`;
  };
  const seed = json("data/seed/track/measures.json");
  return { rows, plain, sided, own, result, line, seed, title: (id) => exercise(id).title };
}
