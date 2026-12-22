// Drives T2 to T8, T14 and T15 (scenarios/track/): the planned work of a date, from the plan data and the Catalog,
// without a browser. The pure function `plannedWork` of src/today.ts is bundled with vite. Every date is fixed: no
// check reads the real clock.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const cat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));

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
const ONE = ["One leg while brushing teeth", null], PLANK = ["Plank", "1 × 30 s"], SQUAT = ["Deep squat", "1 × 60 s"];
const fresh = () => structuredClone(real);

test("T2", "Sunday 2026-12-20 (week A): Fitness, Spinning; two habits; Dead hang in Pull-up", () => {
  const w = work("2026-12-20");
  eq(act(w), ["Fitness", "Spinning"], "activity");
  eq(habits(w), [ONE, PLANK], "habits");
  eq(micro(w), [["Dead hang", "Pull-up", "3 reps"]], "micro");
});
test("T3", "Tuesday 2026-12-22 (week B): Climbing, Technique; three habits; no micro exercise", () => {
  const w = work("2026-12-22");
  eq(act(w), ["Climbing", "Technique"], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [], "micro");
});
test("T4", "Friday 2026-12-25: No activity (the routine holds test); three habits; Weighted fingerboard in Grip strength", () => {
  const w = work("2026-12-25");
  eq(act(w), ["No activity", null], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [["Weighted fingerboard", "Grip strength", "3 reps"]], "micro");
});
test("T5", "Wednesday 2027-01-06 (week A): Fitness, PT program; two rows in Balance, in set order; Dead hang", () => {
  const w = work("2027-01-06");
  eq(act(w), ["Fitness", "PT program"], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [["Balance board squat", "Balance", null], ["Slackline — standing", "Balance", null], ["Dead hang", "Pull-up", "3 reps"]], "micro");
});
test("T6", "re-test date Friday 2027-01-29: Re-test; no weighted fingerboard; Knee push-ups", () => {
  const w = work("2027-01-29");
  eq(act(w), ["Re-test", null], "activity");
  eq(habits(w), [ONE, PLANK, SQUAT], "habits");
  eq(micro(w), [["Balance board squat", "Balance", null], ["Slackline — standing", "Balance", null], ["Knee push-ups", "Push-up", null]], "micro");
});
test("T6", "the replaced exercise has a row on the Friday before the re-test", () => {
  eq(micro(work("2027-01-22")).map((m) => m[0]).includes("Weighted fingerboard"), true, "row");
});
test("T6", "a plain Monday shows No activity", () => {
  eq(act(work("2026-12-21")), ["No activity", null], "Monday");
});

// T7: doses. A made-up Planning on the real Program and Schedule.
const withPlanning = (acts, entries = []) => ({ ...real, planning: { activations: acts, entries } });
test("T7", "a fingerboard dose shows edge and weight; a dose change gives the new dose from its date; a stop removes the row", () => {
  const plan = withPlanning([
    { id: "a1", date: "2027-03-05", change: "start", side_quest: "grip-strength", exercise: "fingerboard", dose: { reps: 3, edge_mm: 20, kg: 10 } },
    { id: "a2", date: "2027-03-12", change: "dose", side_quest: "grip-strength", exercise: "fingerboard", dose: { reps: 4, kg: 12 } },
    { id: "a3", date: "2027-03-19", change: "stop", side_quest: "grip-strength", exercise: "fingerboard" },
    { id: "h1", date: "2027-03-01", change: "start", side_quest: "core", habit: "core-plank", dose: { reps: 1, target: 30 } },
    { id: "h2", date: "2027-03-08", change: "dose", side_quest: "core", habit: "core-plank", dose: { reps: 2, target: 45 } },
    { id: "h3", date: "2027-03-01", change: "start", side_quest: "balance", habit: "balance-one-leg-while-brushing-teeth" },
  ]);
  eq(micro(work("2027-03-05", plan)), [["Weighted fingerboard", "Grip strength", "3 reps, 20 mm edge, 10 kg per hand"]], "start");
  eq(micro(work("2027-03-12", plan)), [["Weighted fingerboard", "Grip strength", "4 reps, 12 kg per hand"]], "dose change");
  eq(micro(work("2027-03-19", plan)), [], "stop date");
  eq(habits(work("2027-03-07", plan)), [ONE, ["Plank", "1 × 30 s"]], "habit before the change");
  eq(habits(work("2027-03-08", plan)), [ONE, ["Plank", "2 × 45 s"]], "habit from the change");
});
test("T7", "a habit and a micro exercise without a dose show no dose", () => {
  eq(work("2026-12-20").habits[0].dose, null, "habit");
  eq(work("2027-01-13").micro.find((m) => m.title === "Knee push-ups").dose, null, "micro");
});

// T8: before a start, and the rhythm.
test("T8", "a date before the start of an item has no row; the date of the start has the row", () => {
  eq(habits(work("2026-12-14")), [], "no habit before 2026-12-15");
  eq(habits(work("2026-12-15")).map((h) => h[0]), ["One leg while brushing teeth", "Plank"], "start date");
  eq(habits(work("2026-12-21")).map((h) => h[0]), ["One leg while brushing teeth", "Plank"], "before the deep squat");
  eq(habits(work("2026-12-22")).map((h) => h[0]).includes("Deep squat"), true, "deep squat start date");
});
test("T8", "a date before the from date of the rhythm shows the activity without a focus", () => {
  eq(act(work("2026-12-13")), ["Fitness", null], "Sunday 13 Dec");
  eq(act(work("2026-12-15")), ["Climbing", "Endurance"], "Tuesday 15 Dec, the from date, ISO week 51 is week A");
});
test("T8", "a rhythm with only week A gives its focus on odd and on even weeks", () => {
  eq(act(work("2026-12-27")), ["Fitness", "Spinning"], "even week");
  eq(act(work("2026-12-20")), ["Fitness", "Spinning"], "odd week");
});
test("T8", "two active micro exercises of one side quest are two rows with the name of the side quest", () => {
  const w = work("2027-01-06");
  eq(w.micro.filter((m) => m.sideQuest === "Balance").length, 2, "rows");
});

// T14 and T15
test("T14", "the model holds no rope, additions, intensity or Recovery day", () => {
  for (const d of ["2026-12-20", "2026-12-22", "2026-12-25", "2027-01-06", "2027-01-29"]) {
    const s = JSON.stringify(work(d));
    for (const w of ["rope", "addition", "intensity", "Recovery day", "pick"]) if (s.toLowerCase().includes(w.toLowerCase())) throw new Error(`${d} holds "${w}"`);
  }
});
test("T15", "the real data has the test dates 2026-12-14 and 2027-01-29, and one skip on 2027-01-01", () => {
  const e = real.planning.entries;
  eq(e.filter((x) => x.kind === "test").map((x) => x.from), ["2026-12-14", "2027-01-29"], "tests");
  eq(e.filter((x) => x.kind === "skip").map((x) => x.from), ["2027-01-01"], "skips");
  eq(e.some((x) => x.retest !== undefined), false, "marker");
});
test("T15", "every test date is a re-test date, the baseline included: Re-test, and no replaced exercise", () => {
  eq(act(work("2026-12-14")), ["Re-test", null], "baseline");
  eq(act(work("2027-01-29")), ["Re-test", null], "re-test");
});
test("T15", "a live plan without test entries still works: the 2027-01-29 date shows No activity and the fingerboard row", () => {
  const plan = fresh();
  plan.planning.entries = plan.planning.entries.filter((e) => e.kind !== "test");
  const w = work("2027-01-29", plan);
  eq(act(w), ["No activity", null], "activity");
  eq(micro(w).map((m) => m[0]).includes("Weighted fingerboard"), true, "fingerboard row");
  eq(act(work("2026-12-20", plan)), ["Fitness", "Spinning"], "other dates");
});
test("T15", "a skip date is no test day: Friday 2027-01-01 shows No activity", () => {
  eq(act(work("2027-01-01")), ["No activity", null], "activity");
});
test("T15", "a test on a date that is not the cycle weekday is a re-test date", () => {
  const plan = fresh();
  plan.planning.entries.push({ id: "2027-02-03-test", kind: "test", from: "2027-02-03" });
  eq(act(work("2027-02-03", plan)), ["Re-test", null], "Wednesday");
});

// T11: an item that the Catalog lacks shows its id, and a console error says so.
test("T11", "an exercise that the Catalog lacks shows its id, writes a console error and does not break", () => {
  const c = structuredClone(cat);
  c.exercises = c.exercises.filter((e) => e.id !== "dead-hang");
  const errors = [];
  const old = console.error;
  console.error = (...a) => errors.push(a.join(" "));
  let w;
  try { w = work("2026-12-20", real, c); } finally { console.error = old; }
  eq(micro(w), [["dead-hang", "Pull-up", "3 reps"]], "micro");
  eq(act(w), ["Fitness", "Spinning"], "activity");
  if (!errors.some((e) => e.includes("dead-hang"))) throw new Error(`no console error: ${JSON.stringify(errors)}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
