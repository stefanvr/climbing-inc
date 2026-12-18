// C11 (scenarios/catalog.md): the data rules. Each rule fails on its fixture; the real data passes.
// The build step is scripts/check-catalog.mjs; it stops the build with exit code 1.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateCatalog } from "../scripts/catalog-rules.mjs";

const DIR = new URL("../../data/catalog/", import.meta.url).pathname;
const real = () => ({
  training: JSON.parse(readFileSync(DIR + "training-catalog.json", "utf8")),
  fitness: JSON.parse(readFileSync(DIR + "fitness-catalog.json", "utf8")),
});

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = real();
  mutate(d);
  const problems = validateCatalog(d.training, d.fitness);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});

test("C11", "the real data passes", () => {
  const d = real();
  const problems = validateCatalog(d.training, d.fitness);
  if (problems.length) throw new Error(JSON.stringify(problems));
});

const firstOf = (list, pred) => list.find(pred);
expectProblem("C11", (d) => { d.training.skills[1].id = d.training.skills[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.training.drills[1].id = d.training.drills[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.fitness.exercises[1].id = d.fitness.exercises[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.fitness.side_quest_sets[1].id = d.fitness.side_quest_sets[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.training.skills[0].drills.push("DRILL-NOPE"); }, "unknown drill");
expectProblem("C11", (d) => { d.fitness.side_quest_sets[0].steps.push("no-such-exercise"); }, "unknown exercise");
expectProblem("C11", (d) => { delete firstOf(d.fitness.exercises, (e) => e.type === "warmup").suggested_dose; }, "suggested dose");
expectProblem("C11", (d) => { firstOf(d.fitness.exercises, (e) => e.type !== "warmup").suggested_dose = "2 min"; }, "suggested dose");
expectProblem("C11", (d) => { d.training.skills[0].type = "head"; }, "skill type");
expectProblem("C11", (d) => { d.training.skills[0].level = "expert"; }, "skill level");
expectProblem("C11", (d) => { d.fitness.exercises[0].type = "cardio"; }, "exercise type");

test("C11", "the build step exits 1 with a message on a bad data folder, 0 on the real folder", () => {
  const run = (dir) => spawnSync("node", ["scripts/check-catalog.mjs", ...(dir ? [dir] : [])], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  const ok = run();
  if (ok.status !== 0) throw new Error(`real data: exit ${ok.status}: ${ok.stderr}`);
  const dir = mkdtempSync(join(tmpdir(), "catalog-bad-"));
  const d = real();
  d.training.skills[0].drills.push("DRILL-NOPE");
  writeFileSync(join(dir, "training-catalog.json"), JSON.stringify(d.training));
  writeFileSync(join(dir, "fitness-catalog.json"), JSON.stringify(d.fitness));
  const bad = run(dir);
  if (bad.status !== 1) throw new Error(`bad data: exit ${bad.status}`);
  if (!/unknown drill/.test(bad.stderr)) throw new Error(`no message: ${bad.stderr}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
