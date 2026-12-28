// Drives T38, T39, T39a and T44 (scenarios/track/today.md): the choices of the add buttons and the merge of added items
// into the day, as pure functions, without a browser. The modules src/today.ts and src/today-log.ts are bundled with vite.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
import { fixtureCatalog, fixturePlan } from "./lib/plan-fixture.mjs";

// P1 (architecture.md): the checks run on the plan fixture, with generic items (fixtures/plan/), not on the content data.
const real = fixturePlan();
const cat = fixtureCatalog();

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "today-added-data-"));
const load = async (entry, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, formats: ["es"], fileName: file } } });
  return import(pathToFileURL(join(out, file, `${file}.js`)).href);
};
const T = await load("today.ts", "t");
const L = await load("today-log.ts", "l");

const choices = (date) => T.addChoices(real, cat, T.plannedWork(real, cat, date));
const day = (items) => ({ date: "2026-12-22", items });

test("T37", "Add activity offers the types that the date does not plan", () => {
  eq(choices("2026-12-22").activity.map((c) => c.key), ["added:activity:fitness"], "Tuesday plans climbing");
  eq(choices("2026-12-20").activity.map((c) => c.key), ["added:activity:climbing"], "Sunday plans fitness");
  eq(choices("2026-12-21").activity.map((c) => [c.key, c.title]), [["added:activity:climbing", "Climbing"], ["added:activity:fitness", "Fitness"]], "Monday plans none");
  eq(choices("2027-01-29").activity.map((c) => c.key), ["added:activity:climbing", "added:activity:fitness"], "a test date plans neither type");
});
test("T38", "Add habit lists each habit of Program by exercise title, in Program order, on any date", () => {
  const want = [["added:habit:habit-a", "Exercise G", "exercise-g"], ["added:habit:habit-b", "Exercise H", "exercise-h"], ["added:habit:habit-c", "Exercise I", "exercise-i"]];
  eq(choices("2026-12-14").habits.map((c) => [c.key, c.title, c.exercise]), want, "Monday before any start");
  eq(choices("2026-12-22").habits.map((c) => [c.key, c.title, c.exercise]), want, "a date that plans them");
});
test("T39", "Add micro exercise lists each step of each side quest with a set, grouped, in Program and set order", () => {
  const m = choices("2026-12-21").micro;
  eq(m.map((g) => g.name), ["Set C", "Set D", "Set B", "Set A"], "groups");
  eq(m[0].items.map((c) => c.key), ["exercise-e", "exercise-f"].map((e) => `added:exercise:set-c:${e}`), "Set C steps in set order");
  eq(m[3].items.map((c) => [c.key, c.title, c.exercise]), [["added:exercise:set-a:exercise-c", "Exercise C", "exercise-c"], ["added:exercise:set-a:exercise-b", "Exercise B", "exercise-b"]], "Set A");
  eq(choices("2026-12-20").micro.map((g) => g.name), ["Set C", "Set D", "Set B", "Set A"], "the weekday and the activation do not limit the list");
});
test("T39a", "a habit on the set of its side quest stands in Add habit while it is active on the date, and in the group of its side quest while it is not; a habit off the set always stands in Add habit", () => {
  // habit-a of "Set C" (active from 15 Dec) names a step of the ladder; "Set C" has the steps exercise-e and exercise-f.
  const plan = (mut) => { const p = fixturePlan(); const q = p.program.side_quests.find((x) => x.side_quest === "set-c"); mut(p, q); return p; };
  const on = (p, date) => { const c = T.addChoices(p, cat, T.plannedWork(p, cat, date)); return [c.habits.map((h) => h.exercise), c.micro[0].items.map((i) => i.exercise)]; };
  const toF = (p, q) => { q.habits[0].exercise = "exercise-f"; };
  eq(on(plan(toF), "2026-12-21"), [["exercise-f", "exercise-h", "exercise-i"], ["exercise-e"]], "an active habit: Add habit only");
  const swap = plan((p, q) => {
    toF(p, q);
    q.habits.push({ id: "habit-n", exercise: "exercise-e" });
    p.planning.activations.push({ id: "stop-a", date: "2026-12-28", change: "stop", side_quest: "set-c", habit: "habit-a" }, { id: "start-n", date: "2026-12-28", change: "start", side_quest: "set-c", habit: "habit-n" });
  });
  eq(on(swap, "2026-12-21"), [["exercise-f", "exercise-h", "exercise-i"], ["exercise-e"]], "before the swap: exercise-f is the habit, exercise-e is a micro exercise");
  eq(on(swap, "2026-12-30"), [["exercise-e", "exercise-h", "exercise-i"], ["exercise-f"]], "after the swap: they change places");
  eq(on(plan((p, q) => { toF(p, q); p.planning.activations.find((a) => a.id === "start-b").date = "2027-01-01"; }), "2026-12-21"), [["exercise-h", "exercise-i"], ["exercise-e", "exercise-f"]], "a habit that is not started yet: the group only");
  eq(on(fixturePlan(), "2026-12-21"), [["exercise-g", "exercise-h", "exercise-i"], ["exercise-e", "exercise-f"]], "a habit that names another exercise: Add habit, and the group is whole");
  eq(on(plan((p, q) => { toF(p, q); q.habits.push({ id: "habit-z", exercise: "exercise-f" }); }), "2026-12-21")[1], ["exercise-e"], "two habits, one active: the exercise stays out of the group");
});
test("T39", "the model holds the dose of the date for each active item, for an added row", () => {
  const w = T.plannedWork(real, cat, "2026-12-20");
  eq(w.doses["exercise:set-b:exercise-a"].dose, "3 reps", "exercise-a");
  eq(w.doses["habit:habit-b"].dose, "1 × 30 s", "exercise-h");
  eq(w.doses["exercise:set-c:exercise-e"], undefined, "an item that is not active has no dose");
});

test("T44", "the key of an added item is the planned key with the prefix added:", () => {
  eq(L.addedKey("habit:habit-b"), "added:habit:habit-b", "habit");
  eq(L.addedKey(L.activityKey("climbing")), "added:activity:climbing", "activity");
  eq(L.addedKey("exercise:set-c:exercise-e"), "added:exercise:set-c:exercise-e", "exercise");
});
test("T41", "a new added item: an activity starts ticked, a habit and a micro exercise start unticked; each holds its time", () => {
  eq(L.newAddedItem("activity", null, 5), { done: true, exercise: null, values: [], added: 5 }, "activity");
  eq(L.newAddedItem("habit", "exercise-h", 6), { done: false, exercise: "exercise-h", values: [], added: 6 }, "habit");
  eq(L.newAddedItem("exercise", "exercise-a", 7), { done: false, exercise: "exercise-a", values: [], added: 7 }, "micro");
});
test("T41", "ticks and values keep the time of adding", () => {
  const it = L.newAddedItem("habit", "exercise-h", 6);
  eq(L.setTick(it, true).added, 6, "tick");
  eq(L.setValue(it, { unit: "seconds", rep: 1, side: null }, 3).added, 6, "value");
});
test("T44", "the merge shows added items after the planned rows of their part, in the order of adding, with the dose of the date", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({
    "added:habit:habit-b": { done: false, exercise: "exercise-h", values: [], added: 20 },
    "added:habit:habit-a": { done: true, exercise: "exercise-g", values: [], added: 10 },
    "added:activity:fitness": { done: true, exercise: null, values: [], added: 5 },
    "added:exercise:set-c:exercise-e": { done: false, exercise: "exercise-e", values: [], added: 7 },
    "habit:habit-b": { done: true, exercise: "exercise-h", values: [] },
  }), cat);
  eq(m.activity.map((r) => [r.key, r.added, r.title, r.item?.done]), [["activity:climbing", false, "Climbing", undefined], ["added:activity:fitness", true, "Fitness", true]], "activity");
  eq(m.habits.map((r) => [r.key, r.added, r.planned]), [["habit:habit-a", false, true], ["habit:habit-b", false, true], ["habit:habit-c", false, true], ["added:habit:habit-a", true, false], ["added:habit:habit-b", true, false]], "habits");
  eq(m.habits[4].dose, "1 × 30 s", "the added Exercise H shows the dose that the plan gives");
  eq(m.habits[3].dose, null, "no dose");
  eq(m.micro.map((r) => [r.key, r.title, r.note, r.added, r.dose]), [["added:exercise:set-c:exercise-e", "Exercise E", "Set C", true, null]], "micro");
  eq(m.habits[4].item.done, false, "an added item without a tick still shows");
});
test("T44", "an added item shows when it has no tick and no value; a stored item of an unknown added kind is not shown", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({ "added:thing:x": { done: true, exercise: null, values: [] }, "added:habit:habit-b": { done: false, exercise: "exercise-h", values: [] } }), cat);
  eq(m.habits.map((r) => r.key).slice(-1), ["added:habit:habit-b"], "habit");
  eq([m.activity.length, m.micro.length], [1, 0], "nothing else");
});
test("T44", "a day without added items merges as before", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({ "habit:habit-b": { done: true, exercise: "exercise-h", values: [] } }), cat);
  eq(m.habits.every((r) => r.added === false), true, "no added row");
  eq(m.habits.length, 3, "planned rows");
});
test("T44", "an added item that stores no time sorts before one with a time", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({ "added:habit:habit-b": { done: false, exercise: "exercise-h", values: [], added: 3 }, "added:habit:habit-c": { done: false, exercise: "exercise-i", values: [] } }), cat);
  eq(m.habits.slice(3).map((r) => r.key), ["added:habit:habit-c", "added:habit:habit-b"], "order");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
