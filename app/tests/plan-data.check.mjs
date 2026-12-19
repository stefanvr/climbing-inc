// P8 to P10 (scenarios/plan.md): the data rules for data/plan/plan.json. Each rule fails on its mutation; the real data passes.
// The check step is scripts/check-plan.mjs; it exits 1 with a message. P10 is the stop in npm test, npm run build and npm run deploy.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { validatePlan } from "../scripts/plan-rules.mjs";

const APP = new URL("..", import.meta.url).pathname;
const real = () => JSON.parse(readFileSync(new URL("../../data/plan/plan.json", import.meta.url), "utf8"));

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = real();
  mutate(d);
  const problems = validatePlan(d);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});
const yp = (d) => d.strategy.year_plan;

test("P8", "the real data passes", () => {
  const problems = validatePlan(real());
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// P8: required parts
expectProblem("P8", (d) => { delete d.strategy; }, "strategy is required");
expectProblem("P8", (d) => { d.strategy.theme = " "; }, "theme is required");
expectProblem("P8", (d) => { delete yp(d).year; }, "year is required");
expectProblem("P8", (d) => { delete yp(d).year_goal; }, "year goal is required");
expectProblem("P8", (d) => { yp(d).quarter_goals = []; }, "at least one quarter");
expectProblem("P8", (d) => { d.strategy.how_it_works = []; }, "at least one rule");
// P9: ids, texts, labels, unique ids
expectProblem("P9", (d) => { delete yp(d).quarter_goals[0].id; }, "id is required");
expectProblem("P9", (d) => { yp(d).quarter_goals[1].id = yp(d).quarter_goals[0].id; }, "repeated id");
expectProblem("P9", (d) => { delete yp(d).quarter_goals[0].quarter; }, "label is required");
expectProblem("P9", (d) => { yp(d).quarter_goals[0].goals = []; }, "at least one goal");
expectProblem("P9", (d) => { delete yp(d).quarter_goals[0].goals[0].id; }, "id is required");
expectProblem("P9", (d) => { yp(d).quarter_goals[0].goals[1].id = yp(d).quarter_goals[0].goals[0].id; }, "repeated id");
expectProblem("P9", (d) => { delete yp(d).quarter_goals[0].goals[0].text; }, "text is required");
expectProblem("P9", (d) => { delete d.strategy.how_it_works[0].id; }, "id is required");
expectProblem("P9", (d) => { d.strategy.how_it_works[1].id = d.strategy.how_it_works[0].id; }, "repeated id");
expectProblem("P9", (d) => { d.strategy.how_it_works[0].text = ""; }, "text is required");

// P10: the check step exits 1 on bad data
const runStep = (file) => spawnSync("node", ["scripts/check-plan.mjs", ...(file ? [file] : [])], { cwd: APP, encoding: "utf8" });
test("P8", "the check step exits 0 on the real data", () => {
  const r = runStep();
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
});
test("P10", "the check step exits 1 on fixture plan-bad-no-rules.json and names the rule", () => {
  const r = runStep(new URL("./fixtures/plan-bad-no-rules.json", import.meta.url).pathname);
  if (r.status !== 1) throw new Error(`exit ${r.status}`);
  if (!r.stderr.includes("at least one rule")) throw new Error(`no message: ${r.stderr}`);
});
for (const f of ["scripts/test.mjs", "scripts/deploy.mjs"]) test("P10", `${f} runs the plan data check`, () => {
  if (!readFileSync(APP + f, "utf8").includes("check-plan.mjs")) throw new Error("no check-plan.mjs");
});
test("P10", "npm run build runs the plan data check", () => {
  if (!JSON.parse(readFileSync(APP + "package.json", "utf8")).scripts.build.includes("check-plan.mjs")) throw new Error("not in build");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
