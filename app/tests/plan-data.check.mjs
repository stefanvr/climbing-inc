// P8 to P10, P20 to P22 and P30 to P32 (scenarios/plan.md): the data rules for data/plan/plan.json. Each rule fails on its mutation; the real data passes.
// The check step is scripts/check-plan.mjs; it exits 1 with a message. P10 is the stop in npm test, npm run build and npm run deploy.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { validatePlan } from "../scripts/plan-rules.mjs";

const APP = new URL("..", import.meta.url).pathname;
const real = () => JSON.parse(readFileSync(new URL("../../data/plan/plan.json", import.meta.url), "utf8"));
const catalog = () => JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = real();
  mutate(d);
  const problems = validatePlan(d, catalog());
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});
const yp = (d) => d.strategy.year_plan;
const pr = (d) => d.program;
const sc = (d) => d.schedule;
const sq = (d, name) => pr(d).side_quests.find((q) => q.side_quest === name);

test("P8", "the real data passes", () => {
  const problems = validatePlan(real(), catalog());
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

// P20: required parts, ids
expectProblem("P20", (d) => { delete d.program; }, "program is required");
expectProblem("P20", (d) => { pr(d).test_values = []; }, "at least one test value");
expectProblem("P20", (d) => { pr(d).side_quests = []; }, "at least one side quest");
expectProblem("P20", (d) => { pr(d).warmup_routines = []; }, "at least one warm-up routine");
expectProblem("P20", (d) => { delete pr(d).warmup_routines[0].title; }, "title is required");
expectProblem("P20", (d) => { pr(d).warmup_routines[0].items = []; }, "at least one item");
expectProblem("P20", (d) => { delete pr(d).test_values[0].id; }, "id is required");
expectProblem("P20", (d) => { pr(d).test_values[1].id = pr(d).test_values[0].id; }, "repeated id");
expectProblem("P20", (d) => { delete pr(d).side_quests[0].id; }, "id is required");
expectProblem("P20", (d) => { pr(d).side_quests[1].id = pr(d).side_quests[0].id; }, "repeated id");
expectProblem("P20", (d) => { delete sq(d, "balance").habits[0].id; }, "id is required");
expectProblem("P20", (d) => { pr(d).warmup_routines[0].items[1].id = pr(d).warmup_routines[0].items[0].id; }, "repeated id");
expectProblem("P20", (d) => { delete pr(d).warmup_routines[0].items[0].id; }, "id is required");
expectProblem("P20", (d) => { pr(d).warmup_routines[1] = { ...pr(d).warmup_routines[0] }; }, "repeated id");
// P21: references into the Catalog
expectProblem("P21", (d) => { pr(d).side_quests[1].side_quest = pr(d).side_quests[0].side_quest; }, "repeated side quest");
expectProblem("P21", (d) => { pr(d).side_quests[0].side_quest = "nope"; }, "side quest \"nope\"");
expectProblem("P21", (d) => { sq(d, "core").habits[0].exercise = "nope"; }, "exercise \"nope\"");
expectProblem("P21", (d) => { sq(d, "balance").set = "nope"; }, "set \"nope\"");
expectProblem("P21", (d) => { sq(d, "balance").set = "core"; }, "is not the set of");
expectProblem("P21", (d) => { sq(d, "balance").micro_exercises = ["balance-board-squat"]; }, "holds micro_exercises");
expectProblem("P21", (d) => { sq(d, "core").micro_exercises = []; }, "holds micro_exercises");
test("P21", "the real data holds no micro_exercises", () => {
  if (JSON.stringify(real()).includes("micro_exercises")) throw new Error("micro_exercises in plan.json");
});
expectProblem("P21", (d) => { pr(d).warmup_routines[0].items[0].exercise = "nope"; }, "exercise \"nope\"");
expectProblem("P21", (d) => { pr(d).test_values[1].side_quest = "nope"; }, "side quest \"nope\"");
// P22: test values (option A) and no rep schemes
const own = (d, id) => pr(d).test_values.find((t) => t.id === id);
expectProblem("P22", (d) => { delete pr(d).test_values[0].kind; }, "kind is required");
expectProblem("P22", (d) => { pr(d).test_values[0].kind = "ladders"; }, "kind is required");
expectProblem("P22", (d) => { pr(d).test_values[1].unit = "seconds"; }, "a ladder test holds no unit");
expectProblem("P22", (d) => { pr(d).test_values[1].per_side = "hand"; }, "a ladder test holds no per side");
expectProblem("P22", (d) => { pr(d).test_values[0].with_step = true; }, "a ladder test holds no with step");
expectProblem("P22", (d) => { delete pr(d).test_values[0].side_quest; }, "a ladder test needs a side quest");
expectProblem("P22", (d) => { delete own(d, "weight").unit; }, "an own measure needs a unit");
expectProblem("P22", (d) => { own(d, "weight").unit = "stones"; }, "unit must be");
expectProblem("P22", (d) => { own(d, "grip-strength").per_side = "foot"; }, "per side must be");
expectProblem("P22", (d) => { own(d, "grip-strength").with_step = true; }, "an own measure holds no with step");
test("P22", "grip strength is an own measure: kg, per hand, side quest grip-strength", () => {
  const g = own(real(), "grip-strength");
  if (JSON.stringify(g) !== JSON.stringify({ id: "grip-strength", kind: "own", side_quest: "grip-strength", unit: "kg", per_side: "hand" })) throw new Error(JSON.stringify(g));
});
expectProblem("P22", (d) => { pr(d).rep_schemes = []; }, "rep_schemes");

// P30: the weekly routine and the rhythm
const wr = (d) => sc(d).weekly_routine;
const rh = (d, type) => sc(d).rhythms.find((r) => r.activity_type === type);
const wk = (d, id, type = "climbing") => rh(d, type).weeks.find((w) => w.id === id);
expectProblem("P30", (d) => { delete d.schedule; }, "schedule is required");
expectProblem("P30", (d) => { delete wr(d).monday; }, "weekly routine: monday is missing");
expectProblem("P30", (d) => { wr(d).sunday = "running"; }, "weekly routine: sunday has the kind \"running\"");
expectProblem("P30", (d) => { wr(d).monday = "recovery"; }, "weekly routine: monday has the kind");
expectProblem("P30", (d) => { wr(d).tuesday = { kind: "climbing", rope: "top-rope" }; }, "weekly routine: tuesday has the kind");
expectProblem("P30", (d) => { delete sc(d).rhythms; }, "rhythms needs at least one rhythm");
expectProblem("P30", (d) => { sc(d).rhythms = []; }, "rhythms needs at least one rhythm");
expectProblem("P30", (d) => { rh(d, "fitness").activity_type = "yoga"; }, "activity type must be climbing or fitness");
expectProblem("P30", (d) => { rh(d, "fitness").activity_type = "climbing"; }, "repeated activity type");
expectProblem("P30", (d) => { delete rh(d, "climbing").from; }, "from is required");
expectProblem("P30", (d) => { rh(d, "fitness").weeks = []; }, "needs at least one week");
expectProblem("P30", (d) => { rh(d, "climbing").weeks[1].id = rh(d, "climbing").weeks[0].id; }, "repeated id");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.tuesday = { focus: "Run" }; }, "tuesday is not a fitness day");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.friday = { focus: "Run" }; }, "friday is not a fitness day");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.wednesday.focus = " "; }, "focus is required");
expectProblem("P30", (d) => { delete wk(d, "week-a", "fitness").sessions.sunday.focus; }, "focus is required");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.sunday.title = "Spinning"; }, "holds a title");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.sunday.dose = "30 min"; }, "holds a dose");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.sunday.intensity = "easy"; }, "holds intensity");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.tuesday.dose = "3 x 5"; }, "holds a dose");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.monday = { focus: "endurance" }; }, "monday is not a climbing day");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.wednesday = { focus: "endurance" }; }, "wednesday is not a climbing day");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.tuesday.focus = "power"; }, "focus must be");
expectProblem("P30", (d) => { delete wk(d, "week-a").sessions.tuesday.focus; }, "focus must be");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.saturday.additions = [{ id: "x", text: "bouldering" }]; }, "holds additions");
expectProblem("P30", (d) => { wk(d, "week-b").sessions.thursday.intensity = "hard"; }, "holds intensity");
test("P30", "the real data: the weekly routine and the rhythm of the decisions", () => {
  const d = real();
  const want = { monday: null, tuesday: "climbing", wednesday: "fitness", thursday: "climbing", friday: "test", saturday: "climbing", sunday: "fitness" };
  if (JSON.stringify(wr(d)) !== JSON.stringify(want)) throw new Error(JSON.stringify(wr(d)));
  const shape = (r, key) => [r.activity_type, r.from, r.weeks.map((w) => [w.week, Object.entries(w.sessions).map(([k, v]) => [k, v[key], Object.keys(v).length])])];
  const got = JSON.stringify(sc(d).rhythms.map((r) => shape(r, "focus")));
  const exp = JSON.stringify([
    ["climbing", "2026-12-15", [["A", [["tuesday", "endurance", 1], ["thursday", "technique", 1], ["saturday", "projecting", 1]]], ["B", [["tuesday", "technique", 1], ["thursday", "strength", 1], ["saturday", "projecting", 1]]]]],
    ["fitness", "2026-12-15", [["A", [["wednesday", "PT program", 1], ["sunday", "Spinning", 1]]]]],
  ]);
  if (got !== exp) throw new Error(got);
});
// P31: the side quest days and the cycle
const sd = (d, name) => sc(d).side_quests.find((q) => q.side_quest === name);
expectProblem("P31", (d) => { sc(d).side_quests[0].side_quest = "nope"; }, "side quest \"nope\" is not a side quest of the program");
expectProblem("P31", (d) => { sc(d).side_quests[1].side_quest = sc(d).side_quests[0].side_quest; }, "repeated side quest");
expectProblem("P31", (d) => { sc(d).side_quests[1].id = sc(d).side_quests[0].id; }, "repeated id");
expectProblem("P31", (d) => { sd(d, "balance").micro_exercise_days[0] = "someday"; }, "day \"someday\"");
expectProblem("P31", (d) => { sd(d, "balance").micro_exercise_days.push("tuesday"); }, "repeated day");
expectProblem("P31", (d) => { sd(d, "balance").dose = "3 x 5"; }, "holds a dose");
expectProblem("P31", (d) => { sc(d).cycle.retest_every_weeks = 0; }, "interval must be a whole number of weeks");
expectProblem("P31", (d) => { sc(d).cycle.retest_every_weeks = 2.5; }, "interval must be a whole number of weeks");
expectProblem("P31", (d) => { sc(d).cycle.retest_day = "someday"; }, "cycle: day must be a weekday");
expectProblem("P31", (d) => { sc(d).cycle.retest_day = "monday"; }, "does not hold the test");
expectProblem("P31", (d) => { sc(d).cycle.retest_replaces = "nope"; }, "exercise \"nope\" is not in the catalog");
expectProblem("P31", (d) => { delete sc(d).cycle.review; }, "review is required");
expectProblem("P31", (d) => { delete sc(d).cycle; }, "cycle is required");
test("P31", "the real data: side quest days and the cycle of the decisions", () => {
  const d = real();
  const days = sc(d).side_quests.map((q) => [q.side_quest, q.micro_exercise_days.join(",")]);
  const want = [["balance", "tuesday,wednesday,thursday,friday"], ["push-up", "wednesday,friday,sunday"], ["pull-up", "wednesday,sunday"], ["grip-strength", "friday"]];
  if (JSON.stringify(days) !== JSON.stringify(want)) throw new Error(JSON.stringify(days));
  const c = sc(d).cycle;
  if (JSON.stringify([c.retest_every_weeks, c.retest_day, c.retest_replaces, c.review]) !== JSON.stringify([4, "friday", "fingerboard", "The weekend after the re-test"])) throw new Error(JSON.stringify(c));
});
// P32: the Strategy rule texts
const rule = (d, id) => d.strategy.how_it_works.find((r) => r.id === id)?.text;
test("P32", "the rule bouldering-optional has the decided text", () => {
  const want = "Bouldering: optional, 20–30 minutes in one session every 2 weeks. Low problems only; climb down instead of jumping off. Skip it at any symptom of the ankle or the knee. Low-intensity movement only, never a second hard part of the session.";
  if (rule(real(), "bouldering-optional") !== want) throw new Error(rule(real(), "bouldering-optional"));
});
test("P32", "the rule retest-every-4-weeks is unchanged", () => {
  if (rule(real(), "retest-every-4-weeks") !== "Test and review every 4 weeks. The numbers show progress, not targets.") throw new Error(rule(real(), "retest-every-4-weeks"));
});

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
