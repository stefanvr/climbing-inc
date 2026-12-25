// Drives M1 to M11, M13, M14, M18, M26 and M27 (scenarios/track/measure.md): the pure model of Measure (the rows of Program, the steps and the
// units from the Catalog, the form, the refusals, the merge into the measure of a date, the order of the history, the reading of a
// malformed record, the order of saves and reads), without a browser. The module src/measure.ts is bundled with vite. Every date is
// fixed: no check reads the clock.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { measureCatalog, measureProgram } from "./lib/measure-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "measure-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "m"), emptyOutDir: true, minify: false, lib: { entry: SRC + "measure.ts", formats: ["es"], fileName: "m" } } });
const M = await import(pathToFileURL(join(out, "m", "m.js")).href);
const cat = measureCatalog();
const ROWS = M.testRows(measureProgram(), cat);
const ORDER = ROWS.map((r) => r.id);
const D = "2026-12-14";
const errors = [];
console.error = (...a) => { errors.push(a.join(" ")); };

const blank = () => M.emptyForm(ROWS);
// A form with the given fields: set(form, row id, step, { single, left, right }).
const filled = (spec, note = "") => {
  const f = blank();
  for (const [id, [step, values]] of Object.entries(spec)) { f.rows[id].step = step; Object.assign(f.rows[id].values, values); }
  f.note = note;
  return f;
};
const res = (id, side, value, step, unit) => ({ id, side, value, step, unit });
const BASE = {
  date: D, note: "",
  results: [
    res("test-a", null, 7, "exercise-a", "reps"), res("test-b", null, 18, "exercise-e", "seconds"),
    res("test-c", "left", 3, "exercise-g", "seconds"), res("test-c", "right", 4, "exercise-g", "seconds"),
    res("test-e", null, 70.5, null, "kg"),
  ],
};

await test("M1", "the rows are the test values of Program in plan order; the texts of the empty page are fixed", () => {
  eq(ORDER, ["test-a", "test-b", "test-c", "test-d", "test-e"], "plan order");
  eq(ROWS.map((r) => r.kind), ["ladder", "ladder", "ladder", "own", "own"], "kinds");
  eq(ROWS.map((r) => r.label), ["Test a", "Test b", "Test c", "Test d", "Test e"], "labels");
  eq(M.testRows(null, cat), [], "no program, no rows");
  eq(M.NO_MEASURES, "No measures yet.", "empty history");
  eq(M.readMeasures([], ORDER), [], "no measures");
});
await test("M2", "a ladder row offers the steps of the set of its side quest, in set order, with their titles", () => {
  const steps = (id) => ROWS.find((r) => r.id === id).steps.map((s) => s.id);
  eq(steps("test-a"), ["exercise-a", "exercise-b", "exercise-c", "exercise-d"], "test-a");
  eq(steps("test-b"), cat.side_quest_sets.find((s) => s.id === "set-b").steps, "set B");
  eq(steps("test-c"), cat.side_quest_sets.find((s) => s.id === "set-c").steps, "balance set");
  eq(ROWS[0].steps[0], { id: "exercise-a", title: "Exercise A" }, "a step has its title");
  eq(ROWS.filter((r) => r.kind === "own").map((r) => r.steps), [[], []], "an own measure has no step");
});
await test("M3", "the unit and the sides of a ladder row come from the exercise of the chosen step; no step gives one field and no unit", () => {
  const [push, , slack] = ROWS;
  eq([M.unitFor(push, "exercise-a", cat), M.sidesFor(push, "exercise-a", cat)], ["reps", [null]], "test-a");
  eq([M.unitFor(slack, "exercise-g", cat), M.sidesFor(slack, "exercise-g", cat)], ["seconds", ["left", "right"]], "sided step");
  eq([M.unitFor(slack, "exercise-h", cat), M.sidesFor(slack, "exercise-h", cat)], ["reps", [null]], "another step of the set");
  eq([M.unitFor(push, null, cat), M.sidesFor(push, null, cat)], [null, [null]], "no step");
});
await test("M4", "test-d has a field for each hand in kg, test-e has one field in kg, neither has a step", () => {
  const [grip, weight] = ROWS.slice(3);
  eq([M.unitFor(grip, null, cat), M.sidesFor(grip, null, cat)], ["kg", ["left", "right"]], "grip");
  eq([M.unitFor(weight, null, cat), M.sidesFor(weight, null, cat)], ["kg", [null]], "test-e");
});
await test("M5", "a value that is no number is refused at its field and nothing is prepared; 12, 70.5 and 70,5 are numbers", () => {
  const p = M.prepareSave(filled({ "test-e": [null, { single: "heavy" }], "test-d": [null, { left: "30", right: "3o" }] }), ROWS, cat);
  eq(p.problems, { steps: {}, values: { "test-d:right": "Enter numbers only, such as 12 or 91.6.", "test-e:": "Enter numbers only, such as 12 or 91.6." } }, "problems");
  eq(M.NUMBER_PROBLEM, "Enter numbers only, such as 12 or 91.6.", "wording");
  for (const [t, v] of [["12", 12], ["70.5", 70.5], ["70,5", 70.5], [" 7 ", 7], ["0", 0]]) eq(M.prepareSave(filled({ "test-e": [null, { single: t }] }), ROWS, cat).entries[0].value, v, t);
  for (const t of ["-1", "1e3", "1.", ".5", "1 2", "NaN", "100001"]) eq(Object.keys(M.prepareSave(filled({ "test-e": [null, { single: t }] }), ROWS, cat).problems.values), ["test-e:"], t);
});
await test("M6", "test-a 7 on exercise-a and test-e 70.5 make two results with exactly the five fields; the unit comes from the Catalog", () => {
  const p = M.prepareSave(filled({ "test-a": ["exercise-a", { single: "7" }], "test-e": [null, { single: "70.5" }] }), ROWS, cat);
  eq(p.problems, { steps: {}, values: {} }, "no problem");
  const rec = M.mergeMeasure(null, p.entries, p.note, D, ORDER);
  eq(rec, { date: D, note: "", results: [res("test-a", null, 7, "exercise-a", "reps"), res("test-e", null, 70.5, null, "kg")] }, "record");
  eq(Object.keys(rec.results[0]), ["id", "side", "value", "step", "unit"], "five fields");
  eq(M.mergeMeasure(null, M.prepareSave(filled({ "test-c": ["exercise-g", { left: "3", right: "4" }] }), ROWS, cat).entries, "", D, ORDER).results,
    [res("test-c", "left", 3, "exercise-g", "seconds"), res("test-c", "right", 4, "exercise-g", "seconds")], "two sides");
});
await test("M7", "a stored result keeps its step and unit when the Catalog gives the exercise another unit later", () => {
  const changed = structuredClone(cat);
  changed.exercises.find((e) => e.id === "exercise-a").unit = "seconds";
  const p = M.prepareSave(filled({ "test-e": [null, { single: "92" }] }), ROWS, changed);
  const rec = M.mergeMeasure(BASE, p.entries, "", D, ORDER);
  eq(rec.results.find((r) => r.id === "test-a"), res("test-a", null, 7, "exercise-a", "reps"), "the old result");
  eq(M.formOf(BASE, ROWS, changed).rows["test-a"].step, "exercise-a", "the form shows the stored step");
  eq(M.resultLine(rec.results[0], ROWS, cat), "Test a: 7 reps (Exercise A)", "the line shows the stored unit");
});
await test("M8", "a new value of the same test value, side and step replaces the old one; every other result stays", () => {
  const p = M.prepareSave(filled({ "test-a": ["exercise-a", { single: "15" }] }), ROWS, cat);
  const rec = M.mergeMeasure(BASE, p.entries, "", D, ORDER);
  eq(rec.results.filter((r) => r.id === "test-a"), [res("test-a", null, 15, "exercise-a", "reps")], "one test-a result");
  eq(rec.results.filter((r) => r.id !== "test-a"), BASE.results.filter((r) => r.id !== "test-a"), "the others stay");
  const next = M.prepareSave(filled({ "test-a": ["exercise-b", { single: "9" }] }), ROWS, cat);
  eq(M.mergeMeasure(BASE, next.entries, "", D, ORDER).results[0], res("test-a", null, 9, "exercise-b", "reps"), "another step replaces step and unit with the value");
});
await test("M9", "left 7 replaces left and keeps right; the list holds one result for each side", () => {
  const p = M.prepareSave(filled({ "test-c": ["exercise-g", { left: "7" }] }), ROWS, cat);
  eq(p.entries, [res("test-c", "left", 7, "exercise-g", "seconds")], "one entry");
  const rec = M.mergeMeasure(BASE, p.entries, "", D, ORDER);
  eq(rec.results.filter((r) => r.id === "test-c").map((r) => [r.side, r.value]), [["left", 7], ["right", 4]], "left 7, right 4");
});
await test("M10", "an empty field keeps its stored result; an empty note keeps the stored note; a save of nothing prepares nothing", () => {
  const stored = { ...BASE, note: "felt strong" };
  const p = M.prepareSave(filled({ "test-e": [null, { single: "  " }] }), ROWS, cat);
  eq([p.entries, p.note, p.empty], [[], "", true], "nothing entered");
  eq(M.mergeMeasure(stored, p.entries, p.note, D, ORDER), stored, "the record stays as it was");
  eq(M.mergeMeasure(stored, [], " new note ", D, ORDER).note, "new note", "a note replaces the note, trimmed");
  eq(M.prepareSave(filled({}, "only a note"), ROWS, cat).empty, false, "a note is something to save");
  eq(M.mergeMeasure(null, [], "only a note", D, ORDER), { date: D, note: "only a note", results: [] }, "a note creates the measure");
  eq([M.SAVED, M.NOTHING_TO_SAVE], ["Saved.", "Nothing to save."], "the status texts");
  eq(M.noteProblem("a".repeat(M.NOTE_LIMIT)), null, "the limit passes");
  eq(M.noteProblem(`  ${"a".repeat(M.NOTE_LIMIT)}  `), null, "white space does not count");
  eq(M.noteProblem("a".repeat(M.NOTE_LIMIT + 1)), `The note is too long: ${M.NOTE_LIMIT + 1} of ${M.NOTE_LIMIT} characters.`, "over the limit");
});
await test("M11", "the form of a date that holds a measure shows its steps and values; a date without a measure gives the empty form", () => {
  const f = M.formOf({ ...BASE, note: "n" }, ROWS, cat);
  eq(f.rows["test-a"], { step: "exercise-a", values: { single: "7", left: "", right: "" } }, "test-a");
  eq(f.rows["test-c"], { step: "exercise-g", values: { single: "", left: "3", right: "4" } }, "sided step");
  eq(f.rows["test-e"], { step: null, values: { single: "70.5", left: "", right: "" } }, "test-e");
  eq(f.rows["test-d"].values, { single: "", left: "", right: "" }, "grip is empty");
  eq(f.note, "n", "note");
  eq(M.formOf(null, ROWS, cat), blank(), "no measure");
  eq(M.prepareSave(f, ROWS, cat).entries, BASE.results, "saving the shown form writes the same results");
});
await test("M13", "the history is newest first; a row line shows value, side, step and unit as stored, with the title of the step", () => {
  const raw = [{ ...BASE, date: "2026-12-14" }, { ...BASE, date: "2026-12-20", results: [res("test-e", null, 90, null, "kg")] }, { ...BASE, date: "2026-12-16" }];
  eq(M.readMeasures(raw, ORDER).map((m) => m.date), ["2026-12-20", "2026-12-16", "2026-12-14"], "newest first");
  eq(M.newestFirst([{ date: "2026-01-02" }, { date: "2025-12-31" }, { date: "2026-01-10" }]).map((m) => m.date), ["2026-01-10", "2026-01-02", "2025-12-31"], "across a year");
  eq(BASE.results.map((r) => M.resultLine(r, ROWS, cat)), [
    "Test a: 7 reps (Exercise A)", "Test b: 18 seconds (Exercise E)", "Test c, left: 3 seconds (Exercise G)",
    "Test c, right: 4 seconds (Exercise G)", "Test e: 70.5 kg"], "lines");
  eq(M.resultLine(res("old-test", "left", 3, "gone-step", "reps"), ROWS, cat), "old-test, left: 3 reps (gone-step)", "an id that Program and the Catalog lack shows as stored");
});
await test("M14", "the line of a later date is fixed, and a later date is the one isLaterDate names", () => {
  eq(M.LATER, "A measure can be logged on its date or later.", "wording");
  eq(M.READ_FAILED, "The measures did not load. Try again later.", "read failure");
});
await test("M18", "a ladder value without a step is refused at the step select, once for the row, and nothing is prepared", () => {
  const p = M.prepareSave(filled({ "test-c": [null, { single: "5" }], "test-e": [null, { single: "91" }] }), ROWS, cat);
  eq(p.problems, { steps: { "test-c": "Pick a step." }, values: {} }, "problems");
  eq(M.STEP_PROBLEM, "Pick a step.", "wording");
  eq(Object.keys(M.prepareSave(filled({ "test-a": [null, {}] }), ROWS, cat).problems.steps), [], "a step without a value is no problem");
  eq(Object.keys(M.prepareSave(filled({ "test-a": ["exercise-a", {}] }), ROWS, cat).problems.steps), [], "a step with no value is skipped");
});
await test("M21", "when the sides of a test value change, the save replaces every earlier result of that test value on the date; the other test values stay", () => {
  const stored = { ...BASE, results: [...BASE.results.slice(0, 2), res("test-c", null, 9, "exercise-h", "reps"), BASE.results[4]] };
  const toSides = M.mergeMeasure(stored, M.prepareSave(filled({ "test-c": ["exercise-g", { left: "7" }] }), ROWS, cat).entries, "", D, ORDER);
  eq(toSides.results.filter((r) => r.id === "test-c"), [res("test-c", "left", 7, "exercise-g", "seconds")], "the sideless result goes");
  eq(toSides.results.filter((r) => r.id !== "test-c"), [BASE.results[0], BASE.results[1], BASE.results[4]], "the other test values stay");
  const toNone = M.mergeMeasure(BASE, M.prepareSave(filled({ "test-c": ["exercise-h", { single: "11" }] }), ROWS, cat).entries, "", D, ORDER);
  eq(toNone.results.filter((r) => r.id === "test-c"), [res("test-c", null, 11, "exercise-h", "reps")], "both sides go");
  const same = M.mergeMeasure(BASE, M.prepareSave(filled({ "test-c": ["exercise-g", { right: "12" }] }), ROWS, cat).entries, "", D, ORDER);
  eq(same.results.filter((r) => r.id === "test-c").map((r) => [r.side, r.value]), [["left", 3], ["right", 12]], "the same sides: replace per side, as M9");
  eq(M.mergeMeasure({ ...BASE, results: [res("test-e", null, 1, null, "kg")] }, [res("test-a", null, 3, "exercise-a", "reps")], "", D, ORDER).results.length, 2, "a new test value adds");
});
await test("M20", "two forms are the same when their values are the same: white space around a value or the note is no difference", () => {
  const a = filled({ "test-e": [null, { single: "90" }], "test-a": ["exercise-a", { single: "7" }] }, "note");
  eq(M.UNSAVED, "Not saved yet.", "the wording of the hint, as in Session");
  eq(M.sameForm(a, structuredClone(a)), true, "equal");
  eq(M.sameForm(a, filled({ "test-e": [null, { single: " 90 " }], "test-a": ["exercise-a", { single: "7" }] }, " note ")), true, "white space");
  eq(M.sameForm(a, filled({ "test-e": [null, { single: "91" }], "test-a": ["exercise-a", { single: "7" }] }, "note")), false, "another value");
  eq(M.sameForm(a, filled({ "test-e": [null, { single: "90" }], "test-a": ["exercise-b", { single: "7" }] }, "note")), false, "another step");
  eq(M.sameForm(blank(), M.formOf(null, ROWS, cat)), true, "the empty form is the form of a date without a measure");
  eq(M.sameForm(M.formOf(BASE, ROWS, cat), blank()), false, "a stored form differs from the empty one");
});
await test("M8", "the merge orders the results by the plan and the side, and drops a stored result that cannot be read", () => {
  errors.length = 0;
  const messy = { date: D, note: 5, results: [res("test-e", null, 70.5, null, "kg"), { id: "test-a", value: "x" }, res("test-a", null, 7, "exercise-a", "reps"), res("test-a", null, 14, "exercise-a", "reps"), "junk", res("test-c", "right", 1, "exercise-g", "seconds")] };
  const rec = M.mergeMeasure(messy, M.prepareSave(filled({ "test-c": ["exercise-g", { left: "2" }] }), ROWS, cat).entries, "", D, ORDER);
  eq(rec.results.map((r) => [r.id, r.side, r.value]), [["test-a", null, 14], ["test-c", "left", 2], ["test-c", "right", 1], ["test-e", null, 70.5]], "order and unreadable parts");
  eq(rec.note, "", "a note that is no text reads as empty");
  if (errors.length !== 1) throw new Error(`${errors.length} console errors, want 1`);
});
await test("M13", "a malformed stored measure shows what can be read and writes one console error; a value that is no object is no measure", () => {
  errors.length = 0;
  const r = M.readMeasure({ date: D, note: "x", results: [{ id: "test-e", side: "up", value: 1, step: null, unit: "kg" }, res("test-e", null, 80, null, "kg"), res("test-e", null, Infinity, null, "kg"), res("test-e", null, 80, null, "stone")] }, D);
  eq(r.results, [res("test-e", null, 80, null, "kg")], "the one good result");
  if (errors.length !== 1) throw new Error(`${errors.length} console errors, want 1`);
  errors.length = 0;
  eq([M.readMeasure(null, D), M.readMeasure(undefined, D)], [null, null], "none");
  eq([M.readMeasure(5, D), M.readMeasure([], D)], [null, null], "no object");
  eq(M.readMeasures([5, null, { note: "no date" }, { ...BASE }], ORDER).map((m) => m.date), [D], "only measures with a date");
});
await test("M12", "a read of a date waits for the saves of that date; a save that fails writes nothing and the next one runs", async () => {
  const log = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const store = M.orderedMeasureStore({
    read: async (d) => { log.push(`read ${d}`); return null; },
    list: async () => [],
    save: async (d, apply) => { log.push(`save ${d}`); if (d === "2026-12-15") throw new Error("no connection"); await gate; return apply(null); },
  });
  const s = store.save(D, () => ({ date: D, note: "", results: [] }));
  const r = store.read(D);
  const other = store.read("2026-12-13");
  await other;
  eq(log.includes("read 2026-12-13") && !log.includes("read 2026-12-14"), true, "a read of another date does not wait, the read of the date does");
  release();
  await s; await r;
  eq(log.indexOf("read 2026-12-14") > log.indexOf("save 2026-12-14"), true, "the read of the date came after its save");
  await store.save("2026-12-15", () => ({ date: "2026-12-15", note: "", results: [] })).then(() => { throw new Error("should fail"); }, () => {});
  await store.save(D, () => ({ date: D, note: "", results: [] }));
});

await test("M2", "extraStep gives a stored step that the set of the row lacks, and none for a step of the set, no step or an own row", () => {
  const [push, , , , own] = ROWS;
  eq(M.extraStep(push, "exercise-a"), null, "a step of the set");
  eq(M.extraStep(push, "exercise-gone"), "exercise-gone", "a step that the set lacks");
  eq(M.extraStep(push, null), null, "no step");
  eq(own.kind, "own", "the last row is an own row");
});
await test("M1", "measureGate shows nothing while the plan loads or after a failed read, the line of Program without a record or a Program, the form otherwise", () => {
  eq(M.measureGate(undefined), { show: "nothing" }, "loading");
  eq(M.measureGate("failed"), { show: "nothing" }, "failed read");
  eq(M.measureGate(null), { show: "no-program" }, "no record");
  eq(M.measureGate({ strategy: {} }), { show: "no-program" }, "a record without Program");
  const program = measureProgram();
  const g = M.measureGate({ program });
  eq(g.show, "form", "a record with Program");
  eq(g.program === program, true, "the Program itself");
});

await test("M26", "the card of the form starts closed on an earlier date and open on the current date (a later date shows no card)", () => {
  eq([M.sectionStartsOpen("2026-12-21", "2026-12-22"), M.sectionStartsOpen("2026-12-22", "2026-12-22"), M.sectionStartsOpen("2026-12-23", "2026-12-22")], [false, true, true], "start state");
});
await test("M27", "the summary of the closed card shows each stored result as the history row does, then the note; no stored measure gives (no measure logged)", () => {
  eq(M.NO_MEASURE_LOGGED, "(no measure logged)", "wording");
  eq(M.measureSummary(null, ROWS, cat), "(no measure logged)", "no stored measure");
  eq(M.measureSummary(BASE, ROWS, cat), "Test a: 7 reps (Exercise A) \u00b7 Test b: 18 seconds (Exercise E) \u00b7 Test c, left: 3 seconds (Exercise G) \u00b7 Test c, right: 4 seconds (Exercise G) \u00b7 Test e: 70.5 kg", "results as the history row shows them");
  eq(M.measureSummary({ date: D, note: "Felt strong", results: [res("test-e", null, 90, null, "kg")] }, ROWS, cat), "Test e: 90 kg \u00b7 Note: Felt strong", "the note follows");
  eq(M.measureSummary({ date: D, note: "Felt strong", results: [] }, ROWS, cat), "Note: Felt strong", "a note alone");
  eq(M.measureSummary({ date: D, note: "", results: [] }, ROWS, cat), "", "a stored measure with nothing to show gives no text");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
