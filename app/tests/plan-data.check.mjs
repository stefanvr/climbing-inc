// P8 to P10, P20 to P22, P30 to P32, P39 to P43, P46 and P47 (scenarios/plan.md): the data rules for data/plan/plan.json. Each rule fails on its mutation; the real data passes.
// The check step is scripts/check-plan.mjs; it exits 1 with a message. P10 is the stop in npm test, npm run build and npm run deploy.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { validatePlan } from "../scripts/plan-rules.mjs";

const APP = new URL("..", import.meta.url).pathname;
const real = () => JSON.parse(readFileSync(new URL("../../data/plan/plan.json", import.meta.url), "utf8"));
const training = () => JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
const catalog = () => JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = real();
  mutate(d);
  const problems = validatePlan(d, catalog(), training());
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});
const yp = (d) => d.strategy.year_plan;
const pr = (d) => d.program;
const sc = (d) => d.schedule;
const sq = (d, name) => pr(d).side_quests.find((q) => q.side_quest === name);

test("P8", "the real data passes", () => {
  const problems = validatePlan(real(), catalog(), training());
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

// P39: the activations (the planning field)
const pl = (d) => d.planning;
const ent = (d, id) => pl(d).entries.find((e) => e.id === id);
const act = (d, id) => pl(d).activations.find((a) => a.id === id);
const A_DEAD = "2026-12-14-start-dead-hang";
const A_FINGER = "2026-12-18-start-fingerboard";
const A_PLANK = "2026-12-15-start-core-plank";
const A_TEETH = "2026-12-15-start-balance-one-leg-while-brushing-teeth";
expectProblem("P39", (d) => { delete d.planning; }, "planning is required");
expectProblem("P39", (d) => { delete act(d, A_DEAD).id; }, "id is required");
expectProblem("P39", (d) => { pl(d).activations[1].id = pl(d).activations[0].id; }, "repeated id");
expectProblem("P39", (d) => { pl(d).entries[0].id = pl(d).activations[0].id; }, "repeated id");
expectProblem("P39", (d) => { act(d, A_DEAD).change = "begin"; }, "change must be start, dose or stop");
expectProblem("P39", (d) => { delete act(d, A_DEAD).change; }, "change must be start, dose or stop");
expectProblem("P39", (d) => { act(d, A_DEAD).date = "2026-02-30"; }, "date is required");
expectProblem("P39", (d) => { act(d, A_DEAD).date = "2026-13-45"; }, "date is required");
expectProblem("P41", (d) => { pl(d).entries[0].from = "2026-13-45"; }, "from is required");
expectProblem("P41", (d) => { ent(d, "2026-12-21-holiday-minimum").until = "2026-13-45"; }, "until must be a date");
expectProblem("P39", (d) => { delete pl(d).activations; }, "activations must be a list");
expectProblem("P39", (d) => { pl(d).activations = "none"; }, "activations must be a list");
expectProblem("P41", (d) => { delete pl(d).entries; }, "entries must be a list");
expectProblem("P41", (d) => { pl(d).entries = {}; }, "entries must be a list");
test("P39", "empty lists of activations and entries pass", () => {
  const d = real();
  pl(d).activations = [];
  pl(d).entries = [];
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
expectProblem("P39", (d) => { delete act(d, A_DEAD).date; }, "date is required");
expectProblem("P39", (d) => { act(d, A_DEAD).habit = "core-plank"; }, "names both a habit and an exercise");
expectProblem("P39", (d) => { delete act(d, A_DEAD).exercise; }, "names neither a habit nor an exercise");
expectProblem("P39", (d) => { act(d, A_DEAD).side_quest = "nope"; }, "side quest \"nope\" is not a side quest of the program");
expectProblem("P39", (d) => { act(d, A_PLANK).habit = "nope"; }, "habit \"nope\" is not a habit of side quest \"core\"");
expectProblem("P39", (d) => { act(d, A_PLANK).habit = "balance-one-leg-while-brushing-teeth"; }, "is not a habit of side quest \"core\"");
expectProblem("P39", (d) => { act(d, A_DEAD).exercise = "fingerboard"; }, "exercise \"fingerboard\" is not a step of the set of side quest \"pull-up\"");
expectProblem("P39", (d) => { act(d, A_DEAD).side_quest = "core"; delete act(d, A_DEAD).dose; }, "the program gives side quest \"core\" no set");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "again", date: "2026-12-16", change: "start", side_quest: "pull-up", exercise: "dead-hang" }); }, "which is active on 2026-12-16");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "again-same-day", date: "2026-12-14", change: "start", side_quest: "pull-up", exercise: "dead-hang" }); }, "which is active on 2026-12-14");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "stop-early", date: "2026-12-10", change: "stop", side_quest: "pull-up", exercise: "dead-hang" }); }, "a stop of \"dead-hang\" is not active on 2026-12-10");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "dose-never", date: "2026-12-20", change: "dose", side_quest: "pull-up", exercise: "scapular-pulls", dose: { reps: 2 } }); }, "a dose change of \"scapular-pulls\" is not active on 2026-12-20");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "stop-habit-never", date: "2026-12-20", change: "stop", side_quest: "mobility", habit: "mobility-deep-squat" }); }, "a stop of \"deep-squat\" is not active on 2026-12-20");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "dose-no-dose", date: "2026-12-20", change: "dose", side_quest: "pull-up", exercise: "dead-hang" }); }, "a dose change has no dose");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "stop-dose", date: "2026-12-20", change: "stop", side_quest: "pull-up", exercise: "dead-hang", dose: { reps: 3 } }); }, "a stop has a dose");
// A dose change, a stop and a new start after the stop pass; the stop date itself is off, so a start on the stop date passes.
test("P39", "a dose change, a stop, and a new start on the stop date pass", () => {
  const d = real();
  pl(d).activations.push(
    { id: "dead-hang-dose", date: "2026-12-20", change: "dose", side_quest: "pull-up", exercise: "dead-hang", dose: { reps: 2, target: 20 } },
    { id: "dead-hang-stop", date: "2026-12-24", change: "stop", side_quest: "pull-up", exercise: "dead-hang" },
    { id: "dead-hang-again", date: "2026-12-24", change: "start", side_quest: "pull-up", exercise: "dead-hang" },
  );
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
expectProblem("P39", (d) => { pl(d).week_picks = []; }, "week_picks");

// P40: the dose
expectProblem("P40", (d) => { act(d, A_DEAD).dose = 3; }, "dose must be an object");
expectProblem("P40", (d) => { act(d, A_TEETH).dose = { reps: 1 }; }, "exercise \"one-leg-while-brushing-teeth\" without a unit");
expectProblem("P40", (d) => { act(d, A_DEAD).dose.reps = 0; }, "reps must be a positive whole number");
expectProblem("P40", (d) => { act(d, A_DEAD).dose.reps = 2.5; }, "reps must be a positive whole number");
expectProblem("P40", (d) => { act(d, A_DEAD).dose.reps = "3"; }, "reps must be a positive whole number");
expectProblem("P40", (d) => { act(d, A_DEAD).dose.target = 0; }, "target must be a positive number");
expectProblem("P40", (d) => { act(d, A_PLANK).dose.target = -5; }, "target must be a positive number");
expectProblem("P40", (d) => { act(d, A_PLANK).dose.edge_mm = 20; }, "edge_mm needs the unit mm-edge");
expectProblem("P40", (d) => { act(d, A_PLANK).dose.kg = 5; }, "kg needs the unit kg");
expectProblem("P40", (d) => { act(d, A_FINGER).dose.target = 10; }, "an exercise with several units takes no target");
expectProblem("P40", (d) => { act(d, A_FINGER).dose.seconds = 10; }, "dose holds \"seconds\"");
expectProblem("P40", (d) => { act(d, A_FINGER).dose.edge_mm = 0; }, "edge_mm must be a positive number");
expectProblem("P40", (d) => { act(d, A_FINGER).dose.kg = -1; }, "kg must be a positive number");
expectProblem("P40", (d) => { act(d, A_FINGER).dose.kg = "ten"; }, "kg must be a positive number");
test("P40", "a fingerboard dose with reps, an edge and a weight passes; a dose with reps and a target of a one-unit exercise passes", () => {
  const d = real();
  act(d, A_FINGER).dose = { reps: 3, edge_mm: 20, kg: 10 };
  act(d, A_PLANK).dose = { reps: 2, target: 45.5 };
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("P40", "a fingerboard dose with only an edge, or only a weight, passes", () => {
  for (const dose of [{ reps: 3, edge_mm: 20 }, { reps: 3, kg: 10 }]) {
    const d = real();
    act(d, A_FINGER).dose = dose;
    const problems = validatePlan(d, catalog(), training());
    if (problems.length) throw new Error(JSON.stringify(problems));
  }
});

// P41: notes and events
expectProblem("P41", (d) => { delete pl(d).entries[0].id; }, "id is required");
expectProblem("P41", (d) => { pl(d).entries[1].id = pl(d).entries[0].id; }, "repeated id");
expectProblem("P41", (d) => { pl(d).entries[0].kind = "task"; }, "kind must be note, event or drills");
expectProblem("P41", (d) => { delete pl(d).entries[0].kind; }, "kind must be note, event or drills");
expectProblem("P41", (d) => { delete pl(d).entries[0].from; }, "from is required");
expectProblem("P41", (d) => { pl(d).entries[0].from = "14 Dec"; }, "from is required");
expectProblem("P41", (d) => { pl(d).entries[0].text = " "; }, "text is required");
expectProblem("P41", (d) => { delete pl(d).entries[0].text; }, "text is required");
expectProblem("P41", (d) => { ent(d, "2026-12-21-holiday-minimum").until = "2026-12-20"; }, "until is before from");
expectProblem("P41", (d) => { ent(d, "2026-12-21-holiday-minimum").until = "soon"; }, "until must be a date");
test("P41", "an event or note with until equal to from passes", () => {
  const d = real();
  ent(d, "2026-12-21-holiday-minimum").until = "2026-12-21";
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// P42: the real data
test("P42", "the real planning: 8 starts as in v1, the fingerboard dose is {reps: 3}, 1 note and 5 events, no week picks, the 3 drill entries", () => {
  const p = pl(real());
  const starts = p.activations.map((a) => [a.id, a.date, a.change, a.side_quest, a.habit ?? a.exercise, a.dose ? JSON.stringify(a.dose) : "-"].join("|"));
  const want = [
    "2026-12-14-start-dead-hang|2026-12-14|start|pull-up|dead-hang|{\"reps\":3}",
    "2026-12-15-start-balance-one-leg-while-brushing-teeth|2026-12-15|start|balance|balance-one-leg-while-brushing-teeth|-",
    "2026-12-15-start-core-plank|2026-12-15|start|core|core-plank|{\"reps\":1,\"target\":30}",
    "2026-12-18-start-fingerboard|2026-12-18|start|grip-strength|fingerboard|{\"reps\":3}",
    "2026-12-22-start-mobility-deep-squat|2026-12-22|start|mobility|mobility-deep-squat|{\"reps\":1,\"target\":60}",
    "2026-12-29-start-slackline-board-standing|2026-12-29|start|balance|slackline-board-standing|-",
    "2027-01-05-start-balance-board-squat|2027-01-05|start|balance|balance-board-squat|-",
    "2027-01-13-start-knee-push-ups|2027-01-13|start|push-up|knee-push-ups|-",
  ];
  if (JSON.stringify(starts) !== JSON.stringify(want)) throw new Error(JSON.stringify(starts));
  const entries = p.entries.filter((e) => e.kind !== "drills").map((e) => [e.id, e.kind, e.from, e.until ?? "-", e.text].join("|"));
  const wantE = [
    "2026-12-14-baseline-test|event|2026-12-14|-|Baseline test",
    "2026-12-21-holiday-minimum|note|2026-12-21|2027-01-03|Holiday minimum: 2 climbing sessions a week",
    "2027-01-01-full-logging|event|2027-01-01|-|Full logging starts",
    "2027-01-02-monthly-review|event|2027-01-02|2027-01-03|Monthly review, no re-test. It makes January final.",
    "2027-01-29-re-test|event|2027-01-29|-|Re-test, in place of the weighted fingerboard",
    "2027-01-30-monthly-review|event|2027-01-30|2027-01-31|Monthly review",
  ];
  if (JSON.stringify(entries) !== JSON.stringify(wantE)) throw new Error(JSON.stringify(entries));
  if (JSON.stringify(Object.keys(p).sort()) !== JSON.stringify(["activations", "entries"])) throw new Error(`keys: ${Object.keys(p)}`);
});
test("P42", "the real drill entries: the 3 entries of the earlier version whose items are in the Training catalog, with their ids, weeks and texts, and no field date", () => {
  const got = pl(real()).entries.filter((e) => e.kind === "drills").map((e) => JSON.stringify([e.id, e.week, e.date ?? null, e.items, e.text ?? null]));
  const want = [
    ["2026-12-13-before-plan", "2026-12-07", null, [{ id: "FOOT-001" }, { id: "FOOT-002" }], "Done before the plan"],
    ["2026-12-15-drills", "2026-12-14", null, [{ id: "FOOT-005" }, { id: "MOV-002" }], null],
    ["2026-12-17-drills", "2026-12-14", null, [{ id: "BODY-001" }, { id: "MOV-003" }], null],
  ].map((x) => JSON.stringify(x));
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(JSON.stringify(got));
});
test("P42", "the re-test is a dated event in Planning and a rule in Schedule: Friday 2027-01-29, every 4 weeks on Friday", () => {
  const d = real();
  const e = ent(d, "2027-01-29-re-test");
  if (new Date(e.from + "T00:00:00Z").getUTCDay() !== 5) throw new Error("not a Friday");
  if (sc(d).cycle.retest_every_weeks !== 4 || sc(d).cycle.retest_day !== "friday") throw new Error("cycle");
});

// P43: the marker retest on an event
expectProblem("P43", (d) => { ent(d, "2026-12-21-holiday-minimum").retest = true; }, "only an event can be the re-test");
expectProblem("P43", (d) => { ent(d, "2027-01-29-re-test").retest = "yes"; }, "retest must be true");
expectProblem("P43", (d) => { ent(d, "2027-01-29-re-test").retest = false; }, "retest must be true");
expectProblem("P43", (d) => { ent(d, "2027-01-29-re-test").until = "2027-01-30"; }, "re-test has an until date");
expectProblem("P43", (d) => { ent(d, "2026-12-14-baseline-test").retest = true; }, "is not the retest day of the cycle");
expectProblem("P43", (d) => { ent(d, "2027-01-29-re-test").from = "2027-01-28"; }, "is not the retest day of the cycle");
test("P43", "a plan without any marker passes", () => {
  const d = real();
  pl(d).entries.forEach((e) => { delete e.retest; });
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("P43", "the real data marks the event of 2027-01-29 only; the baseline test of Monday 2026-12-14 has no marker", () => {
  const d = real();
  const marked = pl(d).entries.filter((e) => e.retest !== undefined).map((e) => e.id);
  if (JSON.stringify(marked) !== JSON.stringify(["2027-01-29-re-test"])) throw new Error(JSON.stringify(marked));
  if (ent(d, "2026-12-14-baseline-test").retest !== undefined) throw new Error("the baseline test is marked");
});

// P46: the warm-up dose changes (planning.warmup_doses)
const WD = { date: "2026-12-14", item: "ankle-circles", dose: { reps: 3 } };
const withWd = (d, ...entries) => { pl(d).warmup_doses = entries; };
test("P46", "a plan without the list warmup_doses passes; an empty list and a valid change pass", () => {
  const a = real(); delete pl(a).warmup_doses;
  const b = real(); withWd(b);
  const c = real(); withWd(c, WD, { date: "2027-01-04", item: "ankle-circles", dose: { reps: 5 } });
  for (const d of [a, b, c]) { const p = validatePlan(d, catalog(), training()); if (p.length) throw new Error(JSON.stringify(p)); }
});
expectProblem("P46", (d) => { pl(d).warmup_doses = "none"; }, "warmup_doses must be a list");
expectProblem("P46", (d) => { withWd(d, { item: "ankle-circles", dose: { reps: 3 } }); }, "date is required");
expectProblem("P46", (d) => { withWd(d, { ...WD, date: "2026-02-30" }); }, "date is required");
expectProblem("P46", (d) => { withWd(d, { ...WD, item: "nope" }); }, "is not a warm-up item of the program");
expectProblem("P46", (d) => { withWd(d, { date: WD.date, dose: { reps: 3 } }); }, "is not a warm-up item of the program");
expectProblem("P46", (d) => { withWd(d, { date: WD.date, item: "ankle-circles" }); }, "dose is required");
expectProblem("P46", (d) => { withWd(d, { ...WD, dose: 3 }); }, "dose must be an object");
expectProblem("P46", (d) => { withWd(d, { ...WD, dose: { reps: 0 } }); }, "reps must be a positive whole number");
expectProblem("P46", (d) => { withWd(d, { ...WD, dose: { seconds: 10 } }); }, "dose holds \"seconds\"");

// P47: the drill entries
const drill = (d, id) => pl(d).entries.find((e) => e.id === id);
const D1 = "2026-12-15-drills";
expectProblem("P47", (d) => { delete drill(d, D1).week; }, "week is required");
expectProblem("P47", (d) => { drill(d, D1).week = "2026-12-15"; }, "is not a Monday");
expectProblem("P47", (d) => { drill(d, D1).week = "soon"; }, "week is required");
expectProblem("P47", (d) => { drill(d, D1).date = "2026-12-15"; }, "holds \"date\"");
expectProblem("P47", (d) => { drill(d, "2026-12-13-before-plan").date = "2026-12-13"; }, "holds \"date\"");
expectProblem("P47", (d) => { drill(d, D1).items = "FOOT-005"; }, "items must be a list");
expectProblem("P47", (d) => { drill(d, D1).items = []; }, "no items and no text");
expectProblem("P47", (d) => { delete drill(d, D1).items; }, "no items and no text");
expectProblem("P47", (d) => { drill(d, D1).items = [{}]; }, "item id is required");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "NOPE-001" }]; }, "\"NOPE-001\" is not a skill or a drill of the Training catalog");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "MOV-001" }]; }, "\"MOV-001\" is not a skill or a drill of the Training catalog");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "FOOT-005", title: "Edging" }]; }, "holds \"title\"");
expectProblem("P47", (d) => { drill(d, D1).text = " "; }, "text must not be empty");
expectProblem("P47", (d) => { drill(d, D1).id = "2026-12-17-drills"; }, "repeated id");
expectProblem("P47", (d) => { drill(d, D1).from = "2026-12-14"; }, "holds \"from\"");
// Once: one week holds an item id at most once, across its drill entries (also inside one entry).
expectProblem("P47", (d) => { drill(d, "2026-12-17-drills").items.push({ id: "FOOT-005" }); }, "\"FOOT-005\" is more than once in the week of 2026-12-14");
expectProblem("P47", (d) => { drill(d, D1).items.push({ id: "FOOT-005" }); }, "\"FOOT-005\" is more than once in the week of 2026-12-14");
const ok = (name, mut) => test("P47", name, () => {
  const d = real();
  mut(d);
  const p = validatePlan(d, catalog(), training());
  if (p.length) throw new Error(JSON.stringify(p));
});
ok("a drill entry with a skill, a drill of the Training catalog and no text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-28", items: [{ id: "FOOT-001" }, { id: "DRILL-001" }] }));
ok("an entry with an empty items list and a text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-07", items: [], text: "Rest week" }));
ok("an entry with no items list and a text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-07", text: "Rest week" }));
ok("the same item id in two different weeks passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-21", items: [{ id: "FOOT-005" }] }));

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
