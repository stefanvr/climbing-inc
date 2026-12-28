// Drives P58 to P63 (scenarios/plan.md): the pure model of Plan › Progress (src/progression.ts): the Fitness cards, the stage of each skill and
// the Climbing stages. No browser, no Firebase. The module is bundled with vite. The plan and the catalogs are the generic fixture of
// tests/fixtures/plan/ (P1); today is fixed.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fixtureCatalog as catalog, fixturePlan as plan, fixtureTraining } from "./lib/plan-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "progression-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "p"), emptyOutDir: true, minify: false, lib: { entry: SRC + "progression.ts", formats: ["es"], fileName: "p" } } });
const P = await import(pathToFileURL(join(out, "p", "p.js")).href);

const NOW = "2026-12-28";
// The fixture training catalog has the skills TEST-001 (feet) and TEST-002 (body); a third and a fourth skill give the order and the types.
const training = () => {
  const t = fixtureTraining();
  t.skills.push({ ...t.skills[0], id: "TEST-003", title: "Skill C", type: "move" }, { ...t.skills[0], id: "TEST-004", title: "Skill D", type: "tactics" });
  return t;
};
const ev = (id, date, skill, stage, reason) => ({ id, date, skill, stage, ...(reason ? { reason } : {}) });
const withEvals = (list) => { const p = plan(); p.progression = { evaluations: list }; return p; };
const stages = (p, now = NOW) => P.climbingStages(p, training(), now);
const brief = (st) => st.map((s) => [s.label, s.skills.map((k) => k.id)]);
const cards = (p = plan(), now = NOW) => P.fitnessCards(p, catalog(), now);
const byQuest = (cs, q) => cs.find((c) => c.quest === q);

await test("P60", "the stage of a skill is its latest evaluation on or before today; the older ones count for nothing, and the data keeps them", () => {
  const p = plan();
  eq(brief(stages(p)), [["Refining", ["TEST-001"]], ["Familiar", ["TEST-002"]]], "fixture: the learning of 1 Dec is older than the refining of 13 Dec");
  eq(p.progression.evaluations.length, 3, "the older evaluation stays in the data");
  eq(brief(stages(p, "2026-12-05")), [["Learning", ["TEST-001"]]], "on 5 Dec the refining has not happened yet");
  eq(brief(stages(p, "2026-11-30")), [], "before the first evaluation");
});
await test("P60", "on one date the later evaluation in data order wins", () => {
  const a = withEvals([ev("a", "2026-12-20", "TEST-001", "learning"), ev("b", "2026-12-20", "TEST-001", "validating")]);
  eq(brief(stages(a)), [["Validating", ["TEST-001"]]], "later in data order");
  const b = withEvals([ev("b", "2026-12-20", "TEST-001", "validating"), ev("a", "2026-12-20", "TEST-001", "learning")]);
  eq(brief(stages(b)), [["Learning", ["TEST-001"]]], "swapped");
  const c = withEvals([ev("b", "2026-12-21", "TEST-001", "validating"), ev("a", "2026-12-20", "TEST-001", "learning")]);
  eq(brief(stages(c)), [["Validating", ["TEST-001"]]], "the newer date wins over the later position");
});
await test("P62", "the stages stand in the order Learning, Refining, Validating, Familiar, Not a current priority; a stage without a skill does not show; the skills follow the Training catalog", () => {
  const p = withEvals([
    ev("1", "2026-12-01", "TEST-004", "not-a-priority"), ev("2", "2026-12-02", "TEST-002", "learning"), ev("3", "2026-12-03", "TEST-003", "learning"),
    ev("4", "2026-12-04", "TEST-001", "familiar"),
  ]);
  const st = stages(p);
  eq(brief(st), [["Learning", ["TEST-002", "TEST-003"]], ["Familiar", ["TEST-001"]], ["Not a current priority", ["TEST-004"]]], "order and skills");
  eq(st.map((s) => s.meaning), ["Not yet familiar, I am learning it.", "I know it and have used it.", "I leave it for later."], "meanings");
  eq(P.STAGES.map((s) => [s.label, s.meaning]), [
    ["Learning", "Not yet familiar, I am learning it."], ["Refining", "I can use it, I improve timing and consistency."], ["Validating", "I check how well and how naturally I use it."],
    ["Familiar", "I know it and have used it."], ["Not a current priority", "I leave it for later."],
  ], "all five");
});
await test("P62", "a skill shows its title, its type and the date of its stage; the year follows when it is not the current year; the reason follows when there is one", () => {
  const p = withEvals([ev("1", "2025-12-30", "TEST-001", "refining"), ev("2", "2026-12-20", "TEST-002", "refining", "In my words.")]);
  const k = stages(p)[0].skills;
  eq(k.map((s) => [s.title, s.type, P.shortDate(s.date, NOW), s.reason]), [["Skill A", "Feet", "30 Dec 2025", null], ["Skill B", "Body", "20 Dec", "In my words."]], "lines");
});
await test("P63", "a skill without an evaluation does not show; no evaluation at all gives no stage; a record without progression does not fail", () => {
  eq(brief(stages(withEvals([ev("1", "2026-12-01", "TEST-003", "familiar")]))), [["Familiar", ["TEST-003"]]], "only the evaluated skill");
  eq(stages(withEvals([])), [], "empty list");
  const p = plan(); delete p.progression;
  eq(stages(p), [], "no progression");
  eq(P.progressModel(p, catalog(), training(), NOW).stages, [], "model");
});
await test("P63", "a skill id that the Catalog lacks shows its raw id with the mark, no type, and comes last", () => {
  const p = withEvals([ev("1", "2026-12-01", "TEST-999", "refining"), ev("2", "2026-12-02", "TEST-002", "refining")]);
  const k = stages(p)[0].skills;
  eq(k.map((s) => [s.title, s.type, s.missing]), [["Skill B", "Body", false], ["TEST-999 (not in Catalog)", null, true]], "missing last");
});
await test("P63", "a record with no plan or with no Program has no model", () => {
  eq(P.progressModel(null, catalog(), training(), NOW), null, "no record");
  eq(P.progressModel(undefined, catalog(), training(), NOW), null, "not loaded");
  const p = plan(); delete p.program;
  eq(P.progressModel(p, catalog(), training(), NOW), null, "no program");
  eq([P.NO_PROGRESS, P.NO_EVALUATION, P.NO_START], ["No Progress data yet.", "No evaluation yet.", "No start planned."], "lines");
});

await test("P61", "one card for each side quest of Program with a ladder, in the order of Program: a side quest with a habit and no set, and one with a set of the form set, have none", () => {
  eq(cards().map((c) => c.quest), ["Set C", "Set D", "Set B", "Set A"], "order");
  const p = plan();
  p.program.side_quests[2].set = undefined; // set-d loses its set
  eq(cards(p).map((c) => c.quest), ["Set C", "Set B", "Set A"], "no set");
  const cat = catalog(); cat.side_quest_sets.find((s) => s.id === "set-b").form = "set"; cat.side_quest_sets.find((s) => s.id === "set-b").exercises = cat.side_quest_sets.find((s) => s.id === "set-b").steps;
  eq(P.fitnessCards(plan(), cat, NOW).map((c) => c.quest), ["Set C", "Set D", "Set A"], "a set (form set)");
});
await test("P61", "the step name, the filled segments and the line under the bar follow the active steps of today", () => {
  const b = byQuest(cards(), "Set B");
  eq([b.step, b.steps, b.filled, b.line], ["Exercise A", 2, 1, "Next: Exercise D"], "step 1 of 2: next is the step after the last active one");
  const a = byQuest(cards(), "Set A");
  eq([a.step, a.steps, a.filled, a.line], ["Exercise B", 2, 2, null], "the last step: no line");
});
await test("P61", "a habit on the ladder counts as the step, as on Effort; a habit off the ladder counts for nothing", () => {
  const p = plan();
  p.program.side_quests[0].habits = [{ id: "habit-a", exercise: "exercise-f" }]; // set-c: habit-a is active from 15 Dec; exercise-f is step 2 of 2
  const c = byQuest(cards(p), "Set C");
  eq([c.step, c.filled, c.line], ["Exercise F", 2, null], "habit on the ladder");
  eq(byQuest(cards(), "Set C").filled, 0, "habit-a of the fixture is off the ladder");
});
await test("P61", "with no active step the header says not started, no segment is filled, and the line names the next start in Planning or says that none is planned", () => {
  const c = byQuest(cards(), "Set C");
  eq([c.step, c.filled, c.steps, c.line], ["not started", 0, 2, "Starts 29 Dec: Exercise F"], "set-c starts tomorrow, the earliest start after today");
  eq(byQuest(cards(), "Set D").line, "Starts 13 Jan: Exercise J", "no year in the line");
  const p = plan(); p.planning.activations = p.planning.activations.filter((a) => a.side_quest !== "set-d");
  eq(byQuest(cards(p), "Set D").line, "No start planned.", "no start");
  eq(byQuest(cards(plan(), "2027-01-20"), "Set D").line, null, "set-d is on its only step on 20 Jan");
  eq(byQuest(cards(plan(), "2026-12-14"), "Set C").line, "Starts 29 Dec: Exercise F", "the earliest of two later starts");
});

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
