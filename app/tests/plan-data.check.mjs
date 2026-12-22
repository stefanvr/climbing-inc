// P8 to P10, P20 to P22, P30 to P32, P39 to P43, P46 and P47 (scenarios/plan.md): the data rules for data/maintained/plan.json. Each rule fails on its mutation; the real data passes.
// The check step is scripts/check-plan.mjs; it exits 1 with a message. P10 is the stop in npm test, npm run build and npm run deploy.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { validatePlan } from "../scripts/plan-rules.mjs";
import { findHits, planNames, SPEC_FILES } from "./lib/content-names.mjs";

const APP = new URL("..", import.meta.url).pathname;
import { fixtureCatalog as catalog, fixturePlan as plan, fixtureTraining as training } from "./lib/plan-fixture.mjs";

// P1 (architecture.md): every rule fails on its mutation of the small plan fixture (fixtures/plan/, generic items). The real data passes the rules only.
const realPlan = () => JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const realTraining = () => JSON.parse(readFileSync(new URL("../../data/catalog/training-catalog.json", import.meta.url), "utf8"));
const realCatalog = () => JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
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
expectProblem("P31", (d) => { sc(d).cycle.retest_every_weeks = 0; }, "interval must be a whole number of weeks");
expectProblem("P31", (d) => { sc(d).cycle.retest_every_weeks = 2.5; }, "interval must be a whole number of weeks");
expectProblem("P31", (d) => { sc(d).cycle.retest_day = "someday"; }, "cycle: day must be a weekday");
expectProblem("P31", (d) => { sc(d).cycle.retest_day = "monday"; }, "does not hold the test");
expectProblem("P31", (d) => { sc(d).cycle.retest_replaces = "nope"; }, "exercise \"nope\" is not in the catalog");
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
expectProblem("P39", (d) => { act(d, A_DEAD).exercise = "exercise-b"; }, "exercise \"exercise-b\" is not a step of the set of side quest \"set-b\"");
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
test("P42", "a drill entry holds no field date; no entry has the kind event or the marker retest (fixture and real data)", () => {
  for (const d of [plan(), realPlan()]) {
    const es = pl(d).entries;
    if (es.some((e) => e.kind === "drills" && e.date !== undefined)) throw new Error("a drill entry holds a date");
    if (es.some((e) => e.retest !== undefined || e.kind === "event")) throw new Error("a marker or an event is left");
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
expectProblem("P47", (d) => { drill(d, D1).items = "DRILL-001"; }, "items must be a list");
expectProblem("P47", (d) => { drill(d, D1).items = []; }, "no items and no text");
expectProblem("P47", (d) => { delete drill(d, D1).items; }, "no items and no text");
expectProblem("P47", (d) => { drill(d, D1).items = [{}]; }, "item id is required");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "NOPE-001" }]; }, "\"NOPE-001\" is not a skill or a drill of the Training catalog");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "NOPE-002" }]; }, "\"NOPE-002\" is not a skill or a drill of the Training catalog");
expectProblem("P47", (d) => { drill(d, D1).items = [{ id: "DRILL-001", title: "Title A" }]; }, "holds \"title\"");
expectProblem("P47", (d) => { drill(d, D1).text = " "; }, "text must not be empty");
expectProblem("P47", (d) => { drill(d, D1).id = "drills-entry-c"; }, "repeated id");
expectProblem("P47", (d) => { drill(d, D1).from = "2026-12-14"; }, "holds \"from\"");
// Once: one week holds an item id at most once, across its drill entries (also inside one entry).
expectProblem("P47", (d) => { drill(d, "drills-entry-c").items.push({ id: "DRILL-001" }); }, "\"DRILL-001\" is more than once in the week of 2026-12-14");
expectProblem("P47", (d) => { drill(d, D1).items.push({ id: "DRILL-001" }); }, "\"DRILL-001\" is more than once in the week of 2026-12-14");
const ok = (name, mut) => test("P47", name, () => {
  const d = plan();
  mut(d);
  const p = validatePlan(d, catalog(), training());
  if (p.length) throw new Error(JSON.stringify(p));
});
ok("a drill entry with a skill, a drill of the Training catalog and no text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-28", items: [{ id: "SKILL-001" }, { id: "DRILL-001" }] }));
ok("an entry with an empty items list and a text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-07", items: [], text: "Text A" }));
ok("an entry with no items list and a text passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-07", text: "Text A" }));
ok("the same item id in two different weeks passes", (d) => pl(d).entries.push({ id: "x", kind: "drills", week: "2026-12-21", items: [{ id: "DRILL-001" }] }));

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

// P49 (P1): the Plan specs and scenarios name no item of the real plan or of the catalogs that it uses. The names are read from the data.
test("P49", "the Plan specs and scenarios name no rule, focus, plan item, exercise, side quest set, skill or drill of the data", () => {
  const hits = findHits(SPEC_FILES.plan, planNames());
  if (hits.length) throw new Error(`${hits.length} hits: ${hits.join("; ")}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
