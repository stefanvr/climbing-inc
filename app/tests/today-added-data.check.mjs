// Drives T38, T39 and T44 (scenarios/track/today.md): the choices of the add buttons and the merge of added items
// into the day, as pure functions, without a browser. The modules src/today.ts and src/today-log.ts are bundled with vite.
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
  eq(choices("2027-01-29").activity.map((c) => c.key), ["added:activity:climbing", "added:activity:fitness"], "a re-test date plans neither type");
});
test("T38", "Add habit lists each habit of Program by exercise title, in Program order, on any date", () => {
  const want = [["added:habit:balance-one-leg-while-brushing-teeth", "One leg while brushing teeth", "one-leg-while-brushing-teeth"], ["added:habit:core-plank", "Plank", "plank"], ["added:habit:mobility-deep-squat", "Deep squat", "deep-squat"]];
  eq(choices("2026-12-14").habits.map((c) => [c.key, c.title, c.exercise]), want, "Monday before any start");
  eq(choices("2026-12-22").habits.map((c) => [c.key, c.title, c.exercise]), want, "a date that plans them");
});
test("T39", "Add micro exercise lists each step of each side quest with a set, grouped, in Program and set order", () => {
  const m = choices("2026-12-21").micro;
  eq(m.map((g) => g.name), ["Balance", "Push-up", "Pull-up", "Grip strength"], "groups");
  eq(m[0].items.map((c) => c.key), ["balance-board", "balance-board-squat", "slackline-board-standing", "slackline-board-weight-transfer", "slackline-board-stepping"].map((e) => `added:exercise:balance:${e}`), "Balance steps in set order");
  eq(m[3].items.map((c) => [c.key, c.title, c.exercise]), [["added:exercise:grip-strength:fingerboard", "Weighted fingerboard", "fingerboard"]], "Grip strength");
  eq(choices("2026-12-20").micro.map((g) => g.name), ["Balance", "Push-up", "Pull-up", "Grip strength"], "the weekday and the activation do not limit the list");
});
test("T39", "the model holds the dose of the date for each active item, for an added row", () => {
  const w = T.plannedWork(real, cat, "2026-12-20");
  eq(w.doses["exercise:pull-up:dead-hang"].dose, "3 reps", "dead hang");
  eq(w.doses["habit:core-plank"].dose, "1 × 30 s", "plank");
  eq(w.doses["exercise:balance:balance-board-squat"], undefined, "an item that is not active has no dose");
});

test("T44", "the key of an added item is the planned key with the prefix added:", () => {
  eq(L.addedKey("habit:core-plank"), "added:habit:core-plank", "habit");
  eq(L.addedKey(L.activityKey("climbing")), "added:activity:climbing", "activity");
  eq(L.addedKey("exercise:balance:balance-board-squat"), "added:exercise:balance:balance-board-squat", "exercise");
});
test("T41", "a new added item: an activity starts ticked, a habit and a micro exercise start unticked; each holds its time", () => {
  eq(L.newAddedItem("activity", null, 5), { done: true, exercise: null, values: [], added: 5 }, "activity");
  eq(L.newAddedItem("habit", "plank", 6), { done: false, exercise: "plank", values: [], added: 6 }, "habit");
  eq(L.newAddedItem("exercise", "dead-hang", 7), { done: false, exercise: "dead-hang", values: [], added: 7 }, "micro");
});
test("T41", "ticks and values keep the time of adding", () => {
  const it = L.newAddedItem("habit", "plank", 6);
  eq(L.setTick(it, true).added, 6, "tick");
  eq(L.setValue(it, { unit: "seconds", rep: 1, side: null }, 3).added, 6, "value");
});
test("T44", "the merge shows added items after the planned rows of their part, in the order of adding, with the dose of the date", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({
    "added:habit:core-plank": { done: false, exercise: "plank", values: [], added: 20 },
    "added:habit:balance-one-leg-while-brushing-teeth": { done: true, exercise: "one-leg-while-brushing-teeth", values: [], added: 10 },
    "added:activity:fitness": { done: true, exercise: null, values: [], added: 5 },
    "added:exercise:balance:balance-board-squat": { done: false, exercise: "balance-board-squat", values: [], added: 7 },
    "habit:core-plank": { done: true, exercise: "plank", values: [] },
  }), cat);
  eq(m.activity.map((r) => [r.key, r.added, r.title, r.item?.done]), [["activity:climbing", false, "Climbing", undefined], ["added:activity:fitness", true, "Fitness", true]], "activity");
  eq(m.habits.map((r) => [r.key, r.added, r.planned]), [["habit:balance-one-leg-while-brushing-teeth", false, true], ["habit:core-plank", false, true], ["habit:mobility-deep-squat", false, true], ["added:habit:balance-one-leg-while-brushing-teeth", true, false], ["added:habit:core-plank", true, false]], "habits");
  eq(m.habits[4].dose, "1 × 30 s", "the added Plank shows the dose that the plan gives");
  eq(m.habits[3].dose, null, "no dose");
  eq(m.micro.map((r) => [r.key, r.title, r.note, r.added, r.dose]), [["added:exercise:balance:balance-board-squat", "Balance board squat", "Balance", true, null]], "micro");
  eq(m.habits[4].item.done, false, "an added item without a tick still shows");
});
test("T44", "an added item shows when it has no tick and no value; a stored item of an unknown added kind is not shown", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({ "added:thing:x": { done: true, exercise: null, values: [] }, "added:habit:core-plank": { done: false, exercise: "plank", values: [] } }), cat);
  eq(m.habits.map((r) => r.key).slice(-1), ["added:habit:core-plank"], "habit");
  eq([m.activity.length, m.micro.length], [1, 0], "nothing else");
});
test("T44", "a day without added items merges as before", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({ "habit:core-plank": { done: true, exercise: "plank", values: [] } }), cat);
  eq(m.habits.every((r) => r.added === false), true, "no added row");
  eq(m.habits.length, 3, "planned rows");
});
test("T44", "an added item that stores no time sorts before one with a time", () => {
  const w = T.plannedWork(real, cat, "2026-12-22");
  const m = L.mergeLog(w, day({ "added:habit:core-plank": { done: false, exercise: "plank", values: [], added: 3 }, "added:habit:mobility-deep-squat": { done: false, exercise: "deep-squat", values: [] } }), cat);
  eq(m.habits.slice(3).map((r) => r.key), ["added:habit:mobility-deep-squat", "added:habit:core-plank"], "order");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
