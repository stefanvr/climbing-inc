// P8 to P10, P20 to P22, P30 to P32, P39 to P43, P46 and P47 (scenarios/plan.md): the data rules for data/maintained/plan.json. Each rule fails on its mutation; the real data passes.
// The decisions of the Plan views live in pure functions of src/plan-logic.ts (bundled and called here, no browser): P16, P23, P26, P33 to P36, P44, P45, P48, P50.
// The check step is scripts/check-plan.mjs; it exits 1 with a message. P10 is the stop in npm test, npm run build and npm run deploy.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validatePlan } from "../scripts/plan-rules.mjs";
import { findHits, planNames, SPEC_FILES } from "./lib/content-names.mjs";

const APP = new URL("..", import.meta.url).pathname;
import { fixtureCatalog as catalog, fixturePlan as plan, fixtureTraining as training } from "./lib/plan-fixture.mjs";

// P1 (architecture.md): every rule fails on its mutation of the small plan fixture (fixtures/plan/, generic items). The real data passes the rules only.
const realPlan = () => JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const realTraining = () => JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
const realCatalog = () => JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));

let failed = 0;
const pending = [];
const test = (id, msg, fn) => {
  try { const r = fn(); if (r?.then) { pending.push(r.then(() => console.log(`PASS ${id} ${msg}`), (e) => { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); })); return; } console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = plan();
  mutate(d);
  const problems = validatePlan(d, catalog(), training());
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});
const yp = (d) => d.strategy.year_plan;
const pr = (d) => d.program;
const sc = (d) => d.schedule;
const sq = (d, name) => pr(d).side_quests.find((q) => q.side_quest === name);

test("P8", "the fixture plan passes", () => {
  const problems = validatePlan(plan(), catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("P8", "the real data passes", () => {
  const problems = validatePlan(realPlan(), realCatalog(), realTraining());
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
expectProblem("P20", (d) => { delete sq(d, "set-c").habits[0].id; }, "id is required");
expectProblem("P20", (d) => { pr(d).warmup_routines[0].items[1].id = pr(d).warmup_routines[0].items[0].id; }, "repeated id");
expectProblem("P20", (d) => { delete pr(d).warmup_routines[0].items[0].id; }, "id is required");
expectProblem("P20", (d) => { pr(d).warmup_routines[1] = { ...pr(d).warmup_routines[0] }; }, "repeated id");
// P21: references into the Catalog
expectProblem("P21", (d) => { pr(d).side_quests[1].side_quest = pr(d).side_quests[0].side_quest; }, "repeated side quest");
expectProblem("P21", (d) => { pr(d).side_quests[0].side_quest = "nope"; }, "side quest \"nope\"");
expectProblem("P21", (d) => { sq(d, "set-e").habits[0].exercise = "nope"; }, "exercise \"nope\"");
expectProblem("P21", (d) => { sq(d, "set-c").set = "nope"; }, "set \"nope\"");
expectProblem("P21", (d) => { sq(d, "set-c").set = "set-e"; }, "is not the set of");
expectProblem("P21", (d) => { sq(d, "set-c").micro_exercises = ["exercise-e"]; }, "holds micro_exercises");
expectProblem("P21", (d) => { sq(d, "set-e").micro_exercises = []; }, "holds micro_exercises");
test("P21", "the real data holds no micro_exercises", () => {
  if (JSON.stringify(realPlan()).includes("micro_exercises")) throw new Error("micro_exercises in plan.json");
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
expectProblem("P22", (d) => { delete own(d, "test-e").unit; }, "an own measure needs a unit");
expectProblem("P22", (d) => { own(d, "test-e").unit = "stones"; }, "unit must be");
expectProblem("P22", (d) => { own(d, "test-d").per_side = "foot"; }, "per side must be");
expectProblem("P22", (d) => { own(d, "test-d").with_step = true; }, "an own measure holds no with step");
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
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.sunday.title = "Title A"; }, "holds a title");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.sunday.dose = "30 min"; }, "holds a dose");
expectProblem("P30", (d) => { wk(d, "week-a", "fitness").sessions.sunday.intensity = "easy"; }, "holds intensity");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.tuesday.dose = "3 x 5"; }, "holds a dose");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.monday = { focus: "endurance" }; }, "monday is not a climbing day");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.wednesday = { focus: "endurance" }; }, "wednesday is not a climbing day");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.tuesday.focus = "power"; }, "focus must be");
expectProblem("P30", (d) => { delete wk(d, "week-a").sessions.tuesday.focus; }, "focus must be");
expectProblem("P30", (d) => { wk(d, "week-a").sessions.saturday.additions = [{ id: "x", text: "bouldering" }]; }, "holds additions");
expectProblem("P30", (d) => { wk(d, "week-b").sessions.thursday.intensity = "hard"; }, "holds intensity");
// P31: the side quest days and the cycle
const sd = (d, name) => sc(d).side_quests.find((q) => q.side_quest === name);
expectProblem("P31", (d) => { sc(d).side_quests[0].side_quest = "nope"; }, "side quest \"nope\" is not a side quest of the program");
expectProblem("P31", (d) => { sc(d).side_quests[1].side_quest = sc(d).side_quests[0].side_quest; }, "repeated side quest");
expectProblem("P31", (d) => { sc(d).side_quests[1].id = sc(d).side_quests[0].id; }, "repeated id");
expectProblem("P31", (d) => { sd(d, "set-c").micro_exercise_days[0] = "someday"; }, "day \"someday\"");
expectProblem("P31", (d) => { sd(d, "set-c").micro_exercise_days.push("tuesday"); }, "repeated day");
expectProblem("P31", (d) => { sd(d, "set-c").dose = "3 x 5"; }, "holds a dose");
expectProblem("P31", (d) => { sc(d).cycle.test_every_weeks = 0; }, "interval must be a whole number of weeks");
expectProblem("P31", (d) => { sc(d).cycle.test_every_weeks = 2.5; }, "interval must be a whole number of weeks");
expectProblem("P31", (d) => { sc(d).cycle.test_day = "someday"; }, "cycle: day must be a weekday");
expectProblem("P31", (d) => { sc(d).cycle.test_day = "monday"; }, "does not hold the test");
expectProblem("P31", (d) => { sc(d).cycle.test_replaces = "nope"; }, "exercise \"nope\" is not in the catalog");
expectProblem("P31", (d) => { delete sc(d).cycle.review; }, "review is required");
expectProblem("P31", (d) => { delete sc(d).cycle; }, "cycle is required");
// P39: the activations (the planning field)
const pl = (d) => d.planning;
const ent = (d, id) => pl(d).entries.find((e) => e.id === id);
const act = (d, id) => pl(d).activations.find((a) => a.id === id);
const A_DEAD = "start-a";
const A_FINGER = "start-d";
const A_PLANK = "start-c";
const A_TEETH = "start-b";
expectProblem("P39", (d) => { delete d.planning; }, "planning is required");
expectProblem("P39", (d) => { delete act(d, A_DEAD).id; }, "id is required");
expectProblem("P39", (d) => { pl(d).activations[1].id = pl(d).activations[0].id; }, "repeated id");
expectProblem("P39", (d) => { pl(d).entries[0].id = pl(d).activations[0].id; }, "repeated id");
expectProblem("P39", (d) => { act(d, A_DEAD).change = "begin"; }, "change must be start, dose or stop");
expectProblem("P39", (d) => { delete act(d, A_DEAD).change; }, "change must be start, dose or stop");
expectProblem("P39", (d) => { act(d, A_DEAD).date = "2026-02-30"; }, "date is required");
expectProblem("P39", (d) => { act(d, A_DEAD).date = "2026-13-45"; }, "date is required");
expectProblem("P41", (d) => { pl(d).entries[0].from = "2026-13-45"; }, "from is required");
expectProblem("P41", (d) => { ent(d, "note-entry-a").until = "2026-13-45"; }, "until must be a date");
expectProblem("P39", (d) => { delete pl(d).activations; }, "activations must be a list");
expectProblem("P39", (d) => { pl(d).activations = "none"; }, "activations must be a list");
expectProblem("P41", (d) => { delete pl(d).entries; }, "entries must be a list");
expectProblem("P41", (d) => { pl(d).entries = {}; }, "entries must be a list");
test("P39", "empty lists of activations and entries pass", () => {
  const d = plan();
  pl(d).activations = [];
  pl(d).entries = [];
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
expectProblem("P39", (d) => { delete act(d, A_DEAD).date; }, "date is required");
expectProblem("P39", (d) => { act(d, A_DEAD).habit = "habit-b"; }, "names both a habit and an exercise");
expectProblem("P39", (d) => { delete act(d, A_DEAD).exercise; }, "names neither a habit nor an exercise");
expectProblem("P39", (d) => { act(d, A_DEAD).side_quest = "nope"; }, "side quest \"nope\" is not a side quest of the program");
expectProblem("P39", (d) => { act(d, A_PLANK).habit = "nope"; }, "habit \"nope\" is not a habit of side quest \"set-e\"");
expectProblem("P39", (d) => { act(d, A_PLANK).habit = "habit-a"; }, "is not a habit of side quest \"set-e\"");
expectProblem("P39", (d) => { act(d, A_DEAD).exercise = "exercise-b"; }, "exercise \"exercise-b\" is not an exercise of the set of side quest \"set-b\"");
test("P39", "a set (form set) lets Planning start any of its exercises, in any order; an exercise outside it fails", () => {
  const cat = catalog();
  const q = cat.side_quest_sets.find((s) => s.id === "set-a");
  q.form = "set"; q.exercises = q.steps; delete q.steps;
  const d = plan();
  pl(d).activations.push({ id: "start-set-other", date: "2026-12-19", change: "start", side_quest: "set-a", exercise: q.exercises[0] });
  const problems = validatePlan(d, cat, training());
  if (problems.length) throw new Error(JSON.stringify(problems));
  act(d, "start-d").exercise = "exercise-a";
  if (!validatePlan(d, cat, training()).some((p) => p.includes("is not an exercise of the set of side quest \"set-a\""))) throw new Error("an outside exercise passes");
});
expectProblem("P39", (d) => { act(d, A_DEAD).side_quest = "set-e"; delete act(d, A_DEAD).dose; }, "the program gives side quest \"set-e\" no set");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "again", date: "2026-12-16", change: "start", side_quest: "set-b", exercise: "exercise-a" }); }, "which is active on 2026-12-16");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "again-same-day", date: "2026-12-14", change: "start", side_quest: "set-b", exercise: "exercise-a" }); }, "which is active on 2026-12-14");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "stop-early", date: "2026-12-10", change: "stop", side_quest: "set-b", exercise: "exercise-a" }); }, "a stop of \"exercise-a\" is not active on 2026-12-10");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "dose-never", date: "2026-12-20", change: "dose", side_quest: "set-b", exercise: "exercise-d", dose: { reps: 2 } }); }, "a dose change of \"exercise-d\" is not active on 2026-12-20");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "stop-habit-never", date: "2026-12-20", change: "stop", side_quest: "set-f", habit: "habit-c" }); }, "a stop of \"exercise-i\" is not active on 2026-12-20");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "dose-no-dose", date: "2026-12-20", change: "dose", side_quest: "set-b", exercise: "exercise-a" }); }, "a dose change has no dose");
expectProblem("P39", (d) => { pl(d).activations.push({ id: "stop-dose", date: "2026-12-20", change: "stop", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 3 } }); }, "a stop has a dose");
// A dose change, a stop and a new start after the stop pass; the stop date itself is off, so a start on the stop date passes.
test("P39", "a dose change, a stop, and a new start on the stop date pass", () => {
  const d = plan();
  pl(d).activations.push(
    { id: "dose-a", date: "2026-12-20", change: "dose", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 2, target: 20 } },
    { id: "stop-a", date: "2026-12-24", change: "stop", side_quest: "set-b", exercise: "exercise-a" },
    { id: "start-again", date: "2026-12-24", change: "start", side_quest: "set-b", exercise: "exercise-a" },
  );
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
expectProblem("P39", (d) => { pl(d).week_picks = []; }, "week_picks");

// P40: the dose
expectProblem("P40", (d) => { act(d, A_DEAD).dose = 3; }, "dose must be an object");
expectProblem("P40", (d) => { act(d, A_TEETH).dose = { reps: 1 }; }, "exercise \"exercise-g\" without a unit");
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
test("P40", "a dose with reps, an edge and a weight passes; a dose with reps and a target of a one-unit exercise passes", () => {
  const d = plan();
  act(d, A_FINGER).dose = { reps: 3, edge_mm: 20, kg: 10 };
  act(d, A_PLANK).dose = { reps: 2, target: 45.5 };
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("P40", "a dose with only an edge, or only a weight, passes", () => {
  for (const dose of [{ reps: 3, edge_mm: 20 }, { reps: 3, kg: 10 }]) {
    const d = plan();
    act(d, A_FINGER).dose = dose;
    const problems = validatePlan(d, catalog(), training());
    if (problems.length) throw new Error(JSON.stringify(problems));
  }
});

// P41: notes, tests and skips: kinds, dates and texts
expectProblem("P41", (d) => { delete pl(d).entries[0].id; }, "id is required");
expectProblem("P41", (d) => { pl(d).entries[1].id = pl(d).entries[0].id; }, "repeated id");
expectProblem("P41", (d) => { pl(d).entries[0].kind = "task"; }, "kind must be note, test, skip or drills");
expectProblem("P41", (d) => { delete pl(d).entries[0].kind; }, "kind must be note, test, skip or drills");
expectProblem("P41", (d) => { delete pl(d).entries[0].from; }, "from is required");
expectProblem("P41", (d) => { pl(d).entries[0].from = "14 Dec"; }, "from is required");
expectProblem("P41", (d) => { ent(d, "note-entry-a").text = " "; }, "text is required");
expectProblem("P41", (d) => { delete ent(d, "note-entry-a").text; }, "text is required");
expectProblem("P41", (d) => { ent(d, "test-entry-a").kind = "event"; }, "kind must be note, test, skip or drills");
expectProblem("P41", (d) => { ent(d, "note-entry-a").until = "2026-12-20"; }, "until is before from");
expectProblem("P41", (d) => { ent(d, "note-entry-a").until = "soon"; }, "until must be a date");
test("P41", "a note with until equal to from passes", () => {
  const d = plan();
  ent(d, "note-entry-a").until = "2026-12-21";
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// P42: the structure of Planning (the fixture holds every kind of entry; the real data holds no old shape)
test("P42", "the fixture planning holds starts, notes, tests, a skip and drill entries; the real planning holds the lists activations and entries and no week picks", () => {
  const kinds = new Set(pl(plan()).entries.map((e) => e.kind));
  for (const k of ["note", "test", "skip", "drills"]) if (!kinds.has(k)) throw new Error(`the fixture holds no ${k}`);
  const keys = Object.keys(pl(realPlan()));
  if (!keys.includes("activations") || !keys.includes("entries")) throw new Error(`keys: ${keys}`);
  if (keys.some((k) => !["activations", "entries", "warmup_doses"].includes(k))) throw new Error(`keys: ${keys} (no week picks)`);
});
test("P42", "a drill entry holds no field date; no entry has the kind event (fixture and real data)", () => {
  for (const d of [plan(), realPlan()]) {
    const es = pl(d).entries;
    if (es.some((e) => e.kind === "drills" && e.date !== undefined)) throw new Error("a drill entry holds a date");
    if (es.some((e) => e.kind === "event")) throw new Error("an event is left");
  }
});

// P43: tests and skips
expectProblem("P43", (d) => { ent(d, "test-entry-b").until = "2027-01-30"; }, "a test is one date");
expectProblem("P43", (d) => { ent(d, "skip-entry-a").until = "2027-01-02"; }, "a skip is one date");
expectProblem("P43", (d) => { delete ent(d, "skip-entry-a").text; }, "text is required");
expectProblem("P43", (d) => { ent(d, "skip-entry-a").text = " "; }, "text is required");
expectProblem("P43", (d) => { ent(d, "test-entry-b").text = " "; }, "text must not be empty");
expectProblem("P43", (d) => { delete ent(d, "test-entry-b").from; }, "from is required");
test("P43", "a test without a text passes; a test or a skip on a day that is not the cycle weekday passes", () => {
  const d = plan();
  delete ent(d, "test-entry-a").text;
  ent(d, "test-entry-b").from = "2027-01-28";
  ent(d, "skip-entry-a").from = "2027-01-04";
  const problems = validatePlan(d, catalog(), training());
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// P46: the warm-up dose changes (planning.warmup_doses)
const WD = { date: "2026-12-14", item: "item-a", dose: { reps: 3 } };
const withWd = (d, ...entries) => { pl(d).warmup_doses = entries; };
test("P46", "a plan without the list warmup_doses passes; an empty list and a valid change pass", () => {
  const a = plan(); delete pl(a).warmup_doses;
  const b = plan(); withWd(b);
  const c = plan(); withWd(c, WD, { date: "2027-01-04", item: "item-a", dose: { reps: 5 } });
  for (const d of [a, b, c]) { const p = validatePlan(d, catalog(), training()); if (p.length) throw new Error(JSON.stringify(p)); }
});
expectProblem("P46", (d) => { pl(d).warmup_doses = "none"; }, "warmup_doses must be a list");
expectProblem("P46", (d) => { withWd(d, { item: "item-a", dose: { reps: 3 } }); }, "date is required");
expectProblem("P46", (d) => { withWd(d, { ...WD, date: "2026-02-30" }); }, "date is required");
expectProblem("P46", (d) => { withWd(d, { ...WD, item: "nope" }); }, "is not a warm-up item of the program");
expectProblem("P46", (d) => { withWd(d, { date: WD.date, dose: { reps: 3 } }); }, "is not a warm-up item of the program");
expectProblem("P46", (d) => { withWd(d, { date: WD.date, item: "item-a" }); }, "dose is required");
expectProblem("P46", (d) => { withWd(d, { ...WD, dose: 3 }); }, "dose must be an object");
expectProblem("P46", (d) => { withWd(d, { ...WD, dose: { reps: 0 } }); }, "reps must be a positive whole number");
expectProblem("P46", (d) => { withWd(d, { ...WD, dose: { seconds: 10 } }); }, "dose holds \"seconds\"");

// P47: the drill entries
const drill = (d, id) => pl(d).entries.find((e) => e.id === id);
const D1 = "drills-entry-b";
expectProblem("P47", (d) => { delete drill(d, D1).week; }, "week is required");
expectProblem("P47", (d) => { drill(d, D1).week = "2026-12-15"; }, "is not a Monday");
expectProblem("P47", (d) => { drill(d, D1).week = "soon"; }, "week is required");
expectProblem("P47", (d) => { drill(d, D1).date = "2026-12-15"; }, "holds \"date\"");
expectProblem("P47", (d) => { drill(d, "drills-entry-a").date = "2026-12-13"; }, "holds \"date\"");
expectProblem("P47", (d) => { drill(d, D1).items = "TEST-101"; }, "items must be a list");
expectProblem("P47", (d) => { drill(d, D1).items = []; }, "no items and no text");
expectProblem("P47", (d) => { delete drill(d, D1).items; }, "no items and no text");
expectProblem("P47", (d) => { drill(d, D1).items = [{}]; }, "item id is required");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "NOPE-001" }]; }, "\"NOPE-001\" is not a skill or a drill of the Training catalog");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "NOPE-002" }]; }, "\"NOPE-002\" is not a skill or a drill of the Training catalog");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "TEST-101", title: "Title A" }]; }, "holds \"title\"");
expectProblem("P47", (d) => { drill(d, D1).text = " "; }, "text must not be empty");
expectProblem("P47", (d) => { drill(d, D1).id = "drills-entry-c"; }, "repeated id");
expectProblem("P47", (d) => { drill(d, D1).from = "2026-12-14"; }, "holds \"from\"");
// Once: one week holds an item id at most once, across its drill entries (also inside one entry).
expectProblem("P47", (d) => { drill(d, "drills-entry-c").items.push({ id: "TEST-101" }); }, "\"TEST-101\" is more than once in the week of 2026-12-14");
expectProblem("P47", (d) => { drill(d, D1).items.push({ id: "TEST-101" }); }, "\"TEST-101\" is more than once in the week of 2026-12-14");
const ok = (name, mut) => test("P47", name, () => {
  const d = plan();
  mut(d);
  const p = validatePlan(d, catalog(), training());
  if (p.length) throw new Error(JSON.stringify(p));
});
ok("a drill entry with a skill, a drill of the Training catalog and no text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-28", items: [{ id: "TEST-001" }, { id: "TEST-101" }] }));
ok("an entry with an empty items list and a text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-07", items: [], text: "Text A" }));
ok("an entry with no items list and a text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-07", text: "Text A" }));
ok("the same item id in two different weeks passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-21", items: [{ id: "TEST-101" }] }));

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

// P59: the progression of the plan record: the evaluations of the skills. Each rule fails on its mutation; the real data passes.
const evals = (d) => d.progression.evaluations;
const evalOf = (d, id) => evals(d).find((e) => e.id === id);
expectProblem("P59", (d) => { delete d.progression; }, "progression is required");
expectProblem("P59", (d) => { d.progression = []; }, "progression is required");
expectProblem("P59", (d) => { delete d.progression.evaluations; }, "evaluations must be a list");
expectProblem("P59", (d) => { d.progression.extra = 1; }, "progression holds \"extra\"");
expectProblem("P59", (d) => { delete evalOf(d, "eval-a").id; }, "id is required");
expectProblem("P59", (d) => { evalOf(d, "eval-b").id = "eval-a"; }, "repeated id \"eval-a\"");
expectProblem("P59", (d) => { delete evalOf(d, "eval-a").date; }, "date is required");
expectProblem("P59", (d) => { evalOf(d, "eval-a").date = "2026-02-30"; }, "date is required");
expectProblem("P59", (d) => { delete evalOf(d, "eval-a").skill; }, "is not a skill of the Training catalog");
expectProblem("P59", (d) => { evalOf(d, "eval-a").skill = "TEST-999"; }, "skill \"TEST-999\" is not a skill of the Training catalog");
expectProblem("P59", (d) => { evalOf(d, "eval-a").skill = "TEST-101"; }, "skill \"TEST-101\" is not a skill of the Training catalog");
expectProblem("P59", (d) => { evalOf(d, "eval-a").stage = "master"; }, "stage must be learning, refining, validating, familiar or not-a-priority");
expectProblem("P59", (d) => { delete evalOf(d, "eval-a").stage; }, "stage must be");
expectProblem("P59", (d) => { evalOf(d, "eval-c").reason = " "; }, "reason must not be empty");
expectProblem("P59", (d) => { evalOf(d, "eval-a").note = "x"; }, "holds \"note\"");
test("P59", "the five stages, a reason, an empty list and several evaluations of one skill on one date pass", () => {
  const d = plan();
  for (const stage of ["learning", "refining", "validating", "familiar", "not-a-priority"]) evals(d).push({ id: `s-${stage}`, date: "2026-12-21", skill: "TEST-002", stage });
  const e = plan(); e.progression.evaluations = [];
  for (const x of [d, e]) { const p = validatePlan(x, catalog(), training()); if (p.length) throw new Error(JSON.stringify(p)); }
});
test("P59", "the real data has the ten evaluations in order, each id is <date>-<skill id in lower case>, and the reason is a line in the climber's words", () => {
  const r = realPlan();
  const got = r.progression.evaluations.map((e) => `${e.date} ${e.skill} ${e.stage}`);
  if (got.length !== 10 || r.progression.evaluations.some((e) => e.id !== `${e.date}-${e.skill.toLowerCase()}`)) throw new Error(JSON.stringify(got));
  if (r.progression.evaluations.filter((e) => e.reason !== undefined).length !== 1) throw new Error("one reason expected");
});

// P49 (P1): the Plan specs and scenarios name no item of the real plan or of the catalogs that it uses. The names are read from the data.
test("P49", "the Plan specs and scenarios name no rule, focus, plan item, exercise, side quest set, skill or drill of the data", () => {
  const hits = findHits(SPEC_FILES.plan, planNames());
  if (hits.length) throw new Error(`${hits.length} hits: ${hits.join("; ")}`);
});

// The decisions of the Plan views, called on the module that the views call (architecture.md › Layers of the code).
const { build } = await import("vite");
const outDir = mkdtempSync(join(tmpdir(), "plan-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir, emptyOutDir: true, minify: false, lib: { entry: APP + "src/plan-logic.ts", formats: ["es"], fileName: "p" } } });
const L = await import(pathToFileURL(join(outDir, "p.js")).href);
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const fn = (name) => { if (typeof L[name] !== "function") throw new Error(`plan-logic.ts exports no ${name}`); return L[name]; };
const fixPlan = plan();
const FXP = fixPlan.program, FXC = catalog(), FXT = training();
// The Planning of the view check: every kind of change, notes that end in the same and in another week, a test with no text, a skip.
const fx = {
  activations: [
    { id: "a1", date: "2027-03-01", change: "start", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 3 } },
    { id: "a2", date: "2027-03-02", change: "start", side_quest: "set-e", habit: "habit-b", dose: { reps: 1, target: 30 } },
    { id: "a3", date: "2027-03-03", change: "start", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 3, edge_mm: 20, kg: 10 } },
    { id: "a4", date: "2027-03-04", change: "dose", side_quest: "set-e", habit: "habit-b", dose: { reps: 2, target: 45 } },
    { id: "a5", date: "2027-03-05", change: "dose", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 4, kg: 12 } },
    { id: "a6", date: "2027-03-06", change: "stop", side_quest: "set-b", exercise: "exercise-a" },
    { id: "a7", date: "2027-03-15", change: "start", side_quest: "set-c", habit: "habit-a" },
    { id: "a8", date: "2027-03-16", change: "start", side_quest: "set-d", exercise: "exercise-j", dose: { reps: 1 } },
  ],
  entries: [
    { id: "n1", kind: "note", from: "2027-03-03", until: "2027-03-04", text: "Short note" },
    { id: "n2", kind: "note", from: "2027-03-05", until: "2027-03-10", text: "Long note" },
    { id: "n3", kind: "note", from: "2027-03-07", text: "Open note." },
    { id: "e1", kind: "skip", from: "2027-03-06", text: "Weekend skip" },
    { id: "e2", kind: "test", from: "2027-03-05" },
  ],
};
const FX_WEEK1 = [
  ["Mon", "Start Exercise A in Set B, 3 reps"], ["Tue", "Start Exercise H (habit), 1 × 30 s"],
  ["Wed", "Start Exercise B in Set A, 3 reps, 20 mm edge, 10 kg per hand"], ["Thu", "Exercise H (habit): 2 × 45 s"],
  ["Fri", "Exercise B in Set A: 4 reps, 12 kg per hand"], ["Fri", "Test"], ["Sat", "Stop Exercise A in Set B"], ["Sat", "Weekend skip."],
];
const cell = (rows) => rows.map((r) => [r.day, r.text]);
const rowsOf = (pl, monday) => L.rowsOfWeek(fn("planningRows")(pl, FXP, FXC), monday);

test("P44", "warmupDoseOn: the latest warm-up dose change on or before the date; on one date the later in data order wins; none without a date or a change", () => {
  const wd = [{ date: "2027-03-03", item: "item-a", dose: { reps: 3 } }, { date: "2027-03-15", item: "item-a", dose: { reps: 5 } }, { date: "2027-03-15", item: "item-a", dose: { reps: 1 } }];
  const pl = { activations: [], entries: [], warmup_doses: wd };
  const f = fn("warmupDoseOn");
  eq([f(pl, "item-a", "2027-03-02"), f(pl, "item-a", "2027-03-03"), f(pl, "item-a", "2027-03-14"), f(pl, "item-a", "2027-03-15")], [undefined, { reps: 3 }, { reps: 3 }, { reps: 1 }], "doses by date");
  eq([f(pl, "item-b", "2027-03-15"), f(pl, "item-a"), f(undefined, "item-a", "2027-03-15"), f({ activations: [], entries: [] }, "item-a", "2027-03-15")], [undefined, undefined, undefined, undefined], "no dose");
});

test("P16", "sideQuestsInUse: the side quests with a habit or a set, in Program order", () => {
  const program = { side_quests: [{ id: "q1", habits: [] }, { id: "q2", habits: [], set: "s" }, { id: "q3", habits: [{ id: "h", exercise: "e" }] }, { id: "q4", habits: [{ id: "h2", exercise: "e" }], set: "s2" }] };
  eq(fn("sideQuestsInUse")(program).map((q) => q.id), ["q2", "q3", "q4"], "in use");
  eq(fn("sideQuestsInUse")({ side_quests: [{ id: "q1", habits: [] }] }), [], "none in use");
});

test("P26", "dayList: a run of 3 or more consecutive days is a range, other days are a comma list", () => {
  const f = fn("dayList");
  eq([f(["monday", "tuesday", "wednesday", "friday"]), f(["friday", "thursday", "wednesday", "tuesday"]), f(["wednesday", "friday", "sunday"]), f(["monday", "tuesday"]), f(["saturday", "sunday", "monday"]), f([])],
    ["Mon–Wed, Fri", "Tue–Fri", "Wed, Fri, Sun", "Mon, Tue", "Mon, Sat, Sun", ""], "day lists");
  // The threshold: exactly 3 days make a range, 2 days do not, wherever they sit in the list. The example days of the scenario.
  eq([f(["wednesday", "thursday", "friday"]), f(["monday", "tuesday", "thursday", "friday"]), f(["tuesday", "wednesday", "friday", "saturday", "sunday"]), f(["wednesday", "sunday"]), f(["friday"])],
    ["Wed–Fri", "Mon, Tue, Thu, Fri", "Tue, Wed, Fri–Sun", "Wed, Sun", "Fri"], "the 3-day threshold");
});

test("P35", "planningRows: the lines for a start, a dose change, a stop, a note, a test with no text and a skip, with the doses (P36)", () => {
  eq(cell(rowsOf(fx, "2027-03-01")), FX_WEEK1, "week 1");
  eq(cell(rowsOf(fx, "2027-03-15")), [["Mon", "Start Exercise G (habit)"], ["Tue", "Start Exercise J in Set D, 1 rep"]], "week 3");
  eq(cell(rowsOf({ activations: [{ id: "x", date: "2027-03-01", change: "start", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 2, edge_mm: 15 } }], entries: [] }, "2027-03-01")), [["Mon", "Start Exercise B in Set A, 2 reps, 15 mm edge"]], "edge only");
  const rows = rowsOf(fx, "2027-03-01");
  const acts = rows.filter((r) => !r.note && !/\.$/.test(r.text));
  eq(acts.length, 7, "action lines and the test with no text have no final period");
  eq(rows.filter((r) => /note|skip|test/i.test(r.text) && r.text !== "Test").every((r) => r.text.endsWith(".")), true, "a sentence line ends with a period");
});

test("P36", "planningRows: a start without a dose shows no dose", () => {
  const r = fn("planningRows")(fx, FXP, FXC).find((x) => x.date === "2027-03-15");
  eq(r.text, "Start Exercise G (habit)", "no dose");
});

test("P50", "notesOfWeek: the note texts of a week in date order, with no date; the table rows of the week hold no note", () => {
  const all = fn("planningRows")(fx, FXP, FXC);
  eq(L.notesOfWeek(all, "2027-03-01"), ["Short note, until Thu.", "Long note, until Wed 10 Mar.", "Open note."], "notes of week 1");
  eq(L.notesOfWeek(all, "2027-03-15"), [], "no note in the other week");
  eq(rowsOf(fx, "2027-03-01").some((r) => r.note), false, "no note row in the table");
});

test("P45", "planningRows: a warm-up dose change shows as \"<title>: <dose> (warm-up)\" after the activations of its date", () => {
  const wd = [{ date: "2027-03-03", item: "item-a", dose: { reps: 3 } }, { date: "2027-03-15", item: "item-a", dose: { reps: 5 } }, { date: "2027-03-15", item: "item-a", dose: { reps: 1 } }];
  const pl = { activations: fx.activations, entries: fx.entries, warmup_doses: wd };
  const program = { ...FXP, warmup_routines: [{ id: "w", title: "Warm-up", items: [{ id: "item-b", exercise: "warm-up-b" }, { id: "item-a", exercise: "warm-up-a" }] }] };
  const rows = L.rowsOfWeek(fn("planningRows")(pl, program, FXC), "2027-03-01");
  const i = rows.findIndex((r) => r.text === "Warm-up A: 3 reps (warm-up)");
  eq([rows[i].day, rows[i - 1].text, rows[0].text], ["Wed", FX_WEEK1[2][1], FX_WEEK1[0][1]], "position");
  eq(L.rowsOfWeek(fn("planningRows")(pl, program, FXC), "2027-03-15").map((r) => r.text).filter((t) => t.includes("(warm-up)")), ["Warm-up A: 5 reps (warm-up)", "Warm-up A: 1 rep (warm-up)"], "second week");
  eq(fn("weekStarts")(fn("planningRows")({ activations: [], entries: [], warmup_doses: [wd[0]] }, program, FXC), { activations: [], entries: [] }), ["2027-03-01"], "a warm-up dose change makes a card");
});

test("P33", "weekStarts: one Monday per week with a row or a drill entry, in date order; a week without either has none", () => {
  const rows = fn("planningRows")(fx, FXP, FXC);
  eq(fn("weekStarts")(rows, fx), ["2027-03-01", "2027-03-15"], "weeks");
  const withDrill = { ...fx, entries: [...fx.entries, { id: "d", kind: "drills", week: "2027-03-08", text: "x" }, { id: "d0", kind: "drills", week: "2027-02-01", text: "y" }] };
  eq(fn("weekStarts")(rows, withDrill), ["2027-02-01", "2027-03-01", "2027-03-08", "2027-03-15"], "weeks with drills");
});

test("P33", "the fixture plan: the weeks, the rows of each week and the drills match the expected cards", async () => {
  const { EXPECTED } = await import("./fixtures/plan/planning-rows.mjs");
  const pl = fixPlan.planning;
  const rows = fn("planningRows")(pl, FXP, FXC);
  const got = fn("weekStarts")(rows, pl).map((m) => {
    const g = fn("drillGroup")(pl, FXT, m);
    return [`Week of ${L.dayLabel(m)} (${L.weekLabel(m)})`, cell(L.rowsOfWeek(rows, m)), g ? [...g.items, ...g.texts] : [], L.notesOfWeek(rows, m)];
  });
  eq(got, EXPECTED, "cards");
});

test("P34", "isThisWeek: true for the Monday of the week of the date only", () => {
  const f = fn("isThisWeek");
  const on = (now) => ["2027-03-01", "2027-03-08", "2027-03-15"].map((m) => f(m, now));
  eq([on("2027-03-03"), on("2027-03-07"), on("2027-03-08"), on("2027-03-10"), on("2027-03-15"), on("2027-04-05")],
    [[true, false, false], [true, false, false], [false, true, false], [false, true, false], [false, false, true], [false, false, false]], "this week");
});

test("P51", "splitWeeks: Current holds the weeks from the Monday of the previous week on, oldest first; History holds the older weeks, newest first", () => {
  const f = fn("splitWeeks");
  const weeks = ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04", "2027-01-25"];
  eq(f(weeks, "2027-01-04"), { current: ["2026-12-28", "2027-01-04", "2027-01-25"], history: ["2026-12-21", "2026-12-14", "2026-12-07"] }, "2027-01-04");
  eq(f(weeks, "2027-01-10"), { current: ["2026-12-28", "2027-01-04", "2027-01-25"], history: ["2026-12-21", "2026-12-14", "2026-12-07"] }, "Sunday of the same week");
  eq(f(weeks, "2027-01-11"), { current: ["2027-01-04", "2027-01-25"], history: ["2026-12-28", "2026-12-21", "2026-12-14", "2026-12-07"] }, "Monday of the next week");
  eq(f(weeks, "2026-12-20"), { current: weeks, history: [] }, "all current");
  eq(f(weeks, "2026-03-01"), { current: weeks, history: [] }, "a date before every week");
  eq(f(weeks, "2028-01-01"), { current: [], history: [...weeks].reverse() }, "a date after every week");
  eq(f(["2026-12-14", "2026-12-28"], "2027-01-04"), { current: ["2026-12-28"], history: ["2026-12-14"] }, "a previous week without a card");
  eq(f([], "2027-01-04"), { current: [], history: [] }, "no week");
});

test("P48", "drillGroup: the items of the drill entries of a week in data order with their ids, then the texts with a capital and a period; null without an entry", () => {
  const pl = { activations: [], entries: [
    { id: "d2", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-101" }, { id: "TEST-102" }], text: "later entry" },
    { id: "d1", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-001" }], text: "First entry." },
    { id: "d3", kind: "drills", week: "2027-03-08", items: [{ id: "TEST-001" }, { id: "TEST-101" }] },
    { id: "d5", kind: "drills", week: "2027-03-08", items: [], text: "text only entry" },
    { id: "d6", kind: "drills", week: "2027-03-15", text: "Week with no items list" },
    { id: "d4", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-002" }] },
  ] };
  const f = fn("drillGroup");
  eq(f(pl, FXT, "2027-03-01"), { items: ["Drill A (TEST-101)", "Drill B (TEST-102)", "Skill A (TEST-001)", "Skill B (TEST-002)"], texts: ["Later entry.", "First entry."] }, "week 1");
  eq(f(pl, FXT, "2027-03-08"), { items: ["Skill A (TEST-001)", "Drill A (TEST-101)"], texts: ["Text only entry."] }, "week 2");
  eq(f(pl, FXT, "2027-03-15"), { items: [], texts: ["Week with no items list."] }, "week 3");
  eq(f(pl, FXT, "2027-03-22"), null, "no entry");
});

test("P55", "planningRows and drillGroup: an item that the Catalog lacks shows its raw id and the mark, with no failure; the other lines stay", () => {
  const pl = { activations: [
    { id: "z1", date: "2027-03-01", change: "start", side_quest: "set-b", exercise: "exercise-zz", dose: { reps: 3 } },
    { id: "z2", date: "2027-03-02", change: "start", side_quest: "set-zz", exercise: "exercise-a" },
    { id: "z3", date: "2027-03-03", change: "stop", side_quest: "set-e", habit: "habit-zz" },
    { id: "z4", date: "2027-03-04", change: "start", side_quest: "set-b", exercise: "exercise-a", dose: { reps: 1 } },
  ], entries: [], warmup_doses: [{ date: "2027-03-05", item: "item-zz", dose: { reps: 2 } }] };
  eq(rowsOf(pl, "2027-03-01").map((r) => r.text), [
    "Start exercise-zz (not in Catalog) in Set B, 3 reps",
    "Start Exercise A in set-zz (not in Catalog)",
    "Stop habit-zz (not in Catalog) (habit)",
    "Start Exercise A in Set B, 1 rep",
    "item-zz (not in Catalog): 2 reps (warm-up)",
  ], "rows");
  const d = { activations: [], entries: [{ id: "d1", kind: "drills", week: "2027-03-01", items: [{ id: "TEST-999" }, { id: "TEST-001" }] }] };
  eq(fn("drillGroup")(d, FXT, "2027-03-01"), { items: ["TEST-999 (not in Catalog)", "Skill A (TEST-001)"], texts: [] }, "drill items");
  eq(fn("catalogTitle")(undefined, "x-1"), "x-1 (not in Catalog)", "title");
  eq(fn("catalogTitle")("Title", "x-1"), "Title", "known title");
});

test("P56", "exerciseTitle, setTitle and setLabel: an id that the Catalog lacks shows its raw id and the mark, a micro set without its form; a known id keeps its title and form", () => {
  eq(fn("exerciseTitle")(FXC, "exercise-a"), "Exercise A", "known exercise");
  eq(fn("exerciseTitle")(FXC, "exercise-zz"), "exercise-zz (not in Catalog)", "unknown exercise");
  eq(fn("setTitle")(FXC, "set-b"), "Set B", "known set");
  eq(fn("setTitle")(FXC, "set-zz"), "set-zz (not in Catalog)", "unknown set");
  eq(fn("setLabel")(FXC, "set-b"), "Set B (ladder)", "known micro set");
  eq(fn("setLabel")(FXC, "set-zz"), "set-zz (not in Catalog)", "unknown micro set has no form");
});

test("P23", "routineRows: the day, the activity and the week cells of each weekday: the focus of week A and week B, one spanned cell for week A only, an empty spanned cell for a test day or no activity, a dash for no session and for no rhythm", () => {
  const routine = { monday: null, tuesday: "climbing", wednesday: "fitness", thursday: "climbing", friday: "test", saturday: "fitness", sunday: "climbing" };
  const rhythms = [
    { id: "c", activity_type: "climbing", from: "2031-01-06", weeks: [
      { id: "wa", week: "A", sessions: { tuesday: { focus: "alpha" }, thursday: { focus: "beta" } } },
      { id: "wb", week: "B", sessions: { tuesday: { focus: "gamma" } } }] },
    { id: "f", activity_type: "fitness", from: "2031-01-06", weeks: [{ id: "wa", week: "A", sessions: { wednesday: { focus: "Focus X" } } }] }];
  const sched = { weekly_routine: routine, rhythms, side_quests: [], cycle: {} };
  const show = (sc) => fn("routineRows")(sc).map((r) => [r.day, r.activity, r.cells.map((c) => `${c.text}|${c.span}`)]);
  eq(show(sched), [
    ["Mon", "No activity", ["|2"]],
    ["Tue", "Climbing", ["Alpha|1", "Gamma|1"]],
    ["Wed", "Fitness", ["Focus X|2"]],
    ["Thu", "Climbing", ["Beta|1", "–|1"]],
    ["Fri", "Test", ["|2"]],
    ["Sat", "Fitness", ["–|2"]],
    ["Sun", "Climbing", ["–|1", "–|1"]],
  ], "rows");
  const noRhythm = show({ ...sched, rhythms: rhythms.slice(1) });
  eq([noRhythm[1], noRhythm[2]], [["Tue", "Climbing", ["–|2"]], ["Wed", "Fitness", ["Focus X|2"]]], "activity type without a rhythm");
});

await Promise.all(pending);
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
