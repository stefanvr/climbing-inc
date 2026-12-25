// Drives T2 to T8, T14 and T15 (scenarios/track/): the planned work of a date, from the plan data and the Catalog,
// without a browser. The pure function `plannedWork` of src/today.ts is bundled with vite. Every date is fixed: no
// check reads the real clock.
import { findHits, planNames, SPEC_FILES } from "./lib/content-names.mjs";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
import { fixtureCatalog, fixturePlan } from "./lib/plan-fixture.mjs";

// P1 (architecture.md): the checks run on the plan fixture, with generic items (fixtures/plan/), not on the content data.
const real = fixturePlan();
const cat = fixtureCatalog();
const realPlan = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "today-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "today.ts", formats: ["es"], fileName: "t" } } });
const T = await import(pathToFileURL(join(out, "t.js")).href);

const work = (date, plan = real, c = cat) => T.plannedWork(plan, c, date);
const act = (w) => [w.activity.label, w.activity.focus];
const habits = (w) => w.habits.map((h) => [h.title, h.dose]);
const micro = (w) => w.micro.map((m) => [m.title, m.sideQuest, m.dose]);
const ONE = ["Exercise G", null], PLANK = ["Exercise H", "1 × 30 s"], SQUAT = ["Exercise I", "1 × 60 s"];
const fresh = () => structuredClone(real);

test("T2", "Sunday 2026-12-20 (week A): Fitness, Focus B; two habits; Exercise A in Set B", () => {
  const w = work("2026-12-20");
  eq(act(w), ["Fitness", "Focus B"], "activity");
  eq(habits(w), [ONE, PLANK], "habits");
  eq(micro(w), [["Exercise A", "Set B", "3 reps"]], "micro");
});
test("T3", "Tuesday 2026-12-22 (week B): Climbing, Technique; three habits; no micro exercise", () => {
  const w = work("2026-12-22");
  eq(act(w), ["Climbing", "Technique"], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [], "micro");
});
test("T4", "Friday 2026-12-25: No activity (the routine holds test); three habits; Exercise B in Set A", () => {
  const w = work("2026-12-25");
  eq(act(w), ["No activity", null], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [["Exercise B", "Set A", "3 reps"]], "micro");
});
test("T5", "Wednesday 2027-01-06 (week A): Fitness, Focus A; two rows in Set C, in set order; Exercise A", () => {
  const w = work("2027-01-06");
  eq(act(w), ["Fitness", "Focus A"], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [["Exercise E", "Set C", null], ["Exercise F", "Set C", null], ["Exercise A", "Set B", "3 reps"]], "micro");
});
test("T6", "test date Friday 2027-01-29: Test; no Exercise B; Exercise J", () => {
  const w = work("2027-01-29");
  eq(act(w), ["Test", null], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [["Exercise E", "Set C", null], ["Exercise F", "Set C", null], ["Exercise J", "Set D", null]], "micro");
});
test("T6", "the replaced exercise has a row on the Friday before the test", () => {
  eq(micro(work("2027-01-22")).map((m) => m[0]).includes("Exercise B"), true, "row");
});
test("S22", "dayActivity gives the activity that Today shows: climbing, fitness, test, none; a plan without Schedule gives null", () => {
  const kinds = ["2026-12-22", "2026-12-20", "2027-01-29", "2026-12-25", "2026-12-21"].map((d) => T.dayActivity(real, d));
  eq(kinds, ["climbing", "fitness", "test", "none", "none"], "Tue, Sun, test Friday, plain Friday, Monday");
  eq([T.dayActivity(null, "2026-12-22"), T.dayActivity({ ...real, schedule: undefined }, "2026-12-22")], [null, null], "no Schedule");
  for (const d of ["2026-12-22", "2026-12-20", "2027-01-29", "2026-12-25", "2026-12-21"]) {
    const l = work(d).activity.label;
    eq([T.dayActivity(real, d), l], [{ Climbing: "climbing", Fitness: "fitness", Test: "test", "No activity": "none" }[l], l], `the same as Today's row on ${d}`);
  }
});
test("T6", "a plain Monday shows No activity", () => {
  eq(act(work("2026-12-21")), ["No activity", null], "Monday");
});

// T7: doses. A made-up Planning on the real Program and Schedule.
const withPlanning = (acts, entries = []) => ({ ...real, planning: { activations: acts, entries } });
test("T7", "a dose with an edge and a weight shows both; a dose change gives the new dose from its date; a stop removes the row", () => {
  const plan = withPlanning([
    { id: "a1", date: "2027-03-05", change: "start", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 3, edge_mm: 20, kg: 10 } },
    { id: "a2", date: "2027-03-12", change: "dose", side_quest: "set-a", exercise: "exercise-b", dose: { reps: 4, kg: 12 } },
    { id: "a3", date: "2027-03-19", change: "stop", side_quest: "set-a", exercise: "exercise-b" },
    { id: "h1", date: "2027-03-01", change: "start", side_quest: "set-e", habit: "habit-b", dose: { reps: 1, target: 30 } },
    { id: "h2", date: "2027-03-08", change: "dose", side_quest: "set-e", habit: "habit-b", dose: { reps: 2, target: 45 } },
    { id: "h3", date: "2027-03-01", change: "start", side_quest: "set-c", habit: "habit-a" },
  ]);
  eq(micro(work("2027-03-05", plan)), [["Exercise B", "Set A", "3 reps, 20 mm edge, 10 kg per hand"]], "start");
  eq(micro(work("2027-03-12", plan)), [["Exercise B", "Set A", "4 reps, 12 kg per hand"]], "dose change");
  eq(micro(work("2027-03-19", plan)), [], "stop date");
  eq(habits(work("2027-03-07", plan)), [ONE, ["Exercise H", "1 × 30 s"]], "habit before the change");
  eq(habits(work("2027-03-08", plan)), [ONE, ["Exercise H", "2 × 45 s"]], "habit from the change");
});
test("T7", "a habit and a micro exercise without a dose show no dose", () => {
  eq(work("2026-12-20").habits[0].dose, null, "habit");
  eq(work("2027-01-13").micro.find((m) => m.title === "Exercise J").dose, null, "micro");
});

// T8: before a start, and the rhythm.
test("T8", "a date before the start of an item has no row; the date of the start has the row", () => {
  eq(habits(work("2026-12-14")), [], "no habit before 2026-12-15");
  eq(habits(work("2026-12-15")).map((h) => h[0]), ["Exercise G", "Exercise H"], "start date");
  eq(habits(work("2026-12-21")).map((h) => h[0]), ["Exercise G", "Exercise H"], "before Exercise I");
  eq(habits(work("2026-12-22")).map((h) => h[0]).includes("Exercise I"), true, "Exercise I start date");
});
test("T8", "a date before the from date of the rhythm shows the activity without a focus", () => {
  eq(act(work("2026-12-13")), ["Fitness", null], "Sunday 13 Dec");
  eq(act(work("2026-12-15")), ["Climbing", "Endurance"], "Tuesday 15 Dec, the from date, ISO week 51 is week A");
});
test("T8", "a rhythm with only week A gives its focus on odd and on even weeks", () => {
  eq(act(work("2026-12-27")), ["Fitness", "Focus B"], "even week");
  eq(act(work("2026-12-20")), ["Fitness", "Focus B"], "odd week");
});
test("T8", "two active micro exercises of one side quest are two rows with the name of the side quest", () => {
  const w = work("2027-01-06");
  eq(w.micro.filter((m) => m.sideQuest === "Set C").length, 2, "rows");
});

// T14 and T15
test("T14", "the model holds no rope, additions, intensity or Recovery day", () => {
  for (const d of ["2026-12-20", "2026-12-22", "2026-12-25", "2027-01-06", "2027-01-29"]) {
    const s = JSON.stringify(work(d));
    for (const w of ["rope", "addition", "intensity", "Recovery day", "pick"]) if (s.toLowerCase().includes(w.toLowerCase())) throw new Error(`${d} holds "${w}"`);
  }
});
test("T15", "the fixture has the test dates 2026-12-14 and 2027-01-29, and one skip on 2027-01-01", () => {
  const e = real.planning.entries;
  eq(e.filter((x) => x.kind === "test").map((x) => x.from), ["2026-12-14", "2027-01-29"], "tests");
  eq(e.filter((x) => x.kind === "skip").map((x) => x.from), ["2027-01-01"], "skips");
});
test("T15", "every test date shows Test and has no replaced exercise, the baseline included", () => {
  eq(act(work("2026-12-14")), ["Test", null], "baseline");
  eq(act(work("2027-01-29")), ["Test", null], "test");
});
test("T15", "a live plan without test entries still works: the 2027-01-29 date shows No activity and the Exercise B row", () => {
  const plan = fresh();
  plan.planning.entries = plan.planning.entries.filter((e) => e.kind !== "test");
  const w = work("2027-01-29", plan);
  eq(act(w), ["No activity", null], "activity");
  eq(micro(w).map((m) => m[0]).includes("Exercise B"), true, "Exercise B row");
  eq(act(work("2026-12-20", plan)), ["Fitness", "Focus B"], "other dates");
});
test("T15", "a skip date is no test day: Friday 2027-01-01 shows No activity", () => {
  eq(act(work("2027-01-01")), ["No activity", null], "activity");
});
test("T15", "a test entry on a date that is not the cycle weekday still makes a test date", () => {
  const plan = fresh();
  plan.planning.entries.push({ id: "2027-02-03-test", kind: "test", from: "2027-02-03" });
  eq(act(work("2027-02-03", plan)), ["Test", null], "Wednesday");
});

test("T2", "the real plan gives the three parts for each date (no literal expectation: the real data passes the structure only)", () => {
  const catalog = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));
  for (const d of ["2026-12-14", "2026-12-20", "2026-12-25", "2027-01-06", "2027-01-29", "2027-06-01"]) {
    const w = T.plannedWork(realPlan, catalog, d);
    if (typeof w.activity?.label !== "string" || !Array.isArray(w.habits) || !Array.isArray(w.micro)) throw new Error(`${d}: ${JSON.stringify(w)}`);
    for (const x of [...w.habits, ...w.micro]) if (!x.title || x.title === "undefined") throw new Error(`${d}: a row without a title`);
  }
});

// T11: an item that the Catalog lacks shows its id, and a console error says so.
test("T11", "an exercise that the Catalog lacks shows its id, writes a console error and does not break", () => {
  const c = structuredClone(cat);
  c.exercises = c.exercises.filter((e) => e.id !== "exercise-a");
  const errors = [];
  const old = console.error;
  console.error = (...a) => errors.push(a.join(" "));
  let w;
  try { w = work("2026-12-20", real, c); } finally { console.error = old; }
  eq(micro(w), [["exercise-a", "Set B", "3 reps"]], "micro");
  eq(act(w), ["Fitness", "Focus B"], "activity");
  if (!errors.some((e) => e.includes("exercise-a"))) throw new Error(`no console error: ${JSON.stringify(errors)}`);
});

// T50 (P1): the Today specs and scenarios name no item of the real plan or of the catalogs that it uses. The names are read from the data.
test("T50", "the Today specs and scenarios name no rule, focus, plan item, exercise, side quest set, skill or drill of the data", () => {
  const hits = findHits(SPEC_FILES.today, planNames());
  if (hits.length) throw new Error(`${hits.length} hits: ${hits.join("; ")}`);
});

test("T11", "todayGate shows nothing while the plan loads or after a failed read, the line for a record that lacks a part, and Today otherwise", () => {
  eq(T.todayGate(undefined), { show: "nothing" }, "loading");
  eq(T.todayGate("failed"), { show: "nothing" }, "failed read");
  eq(T.todayGate(null), { show: "no-data" }, "no record");
  for (const part of ["program", "schedule", "planning"]) {
    const plan = fresh();
    delete plan[part];
    eq(T.todayGate(plan), { show: "no-data" }, `no ${part}`);
  }
  const g = T.todayGate(real);
  eq(g.show, "view", "a full record");
  eq(g.plan === real, true, "the record itself");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
