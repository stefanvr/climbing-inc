// C11 and C22 (scenarios/catalog.md): the data rules. Each rule fails on its fixture; the real data passes.
// The build step is scripts/check-catalog.mjs; it stops the build with exit code 1.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateCatalog, validateGyms } from "../scripts/catalog-rules.mjs";

const DIR = new URL("../../data/catalog/", import.meta.url).pathname;
const pictureFiles = () => readdirSync(DIR + "pictures");
const real = () => ({
  training: JSON.parse(readFileSync(DIR + "training-catalog.json", "utf8")),
  fitness: JSON.parse(readFileSync(DIR + "fitness-catalog.json", "utf8")),
  gyms: JSON.parse(readFileSync(DIR + "gyms.json", "utf8")),
  files: pictureFiles(),
});

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = real();
  mutate(d);
  const problems = validateCatalog(d.training, d.fitness, d.files);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});

test("C11", "the real data passes", () => {
  const d = real();
  const problems = validateCatalog(d.training, d.fitness, d.files);
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// The Fitness catalog (C11, C24, C27, C29, C31, C32, C33): what the real data holds.
const DRAFTS = ["balance-board", "dead-bug", "hollow-hold", "incline-push-ups", "lower-incline-push-ups", "floor-push-ups"];
test("C24", "exactly the six exercises of the Draft rule carry the property draft, and the data has no draft_fields", () => {
  const { fitness } = real();
  const flagged = fitness.exercises.filter((e) => e.draft === true).map((e) => e.id).sort();
  const want = [...DRAFTS, "slackline-board-standing", "slackline-board-weight-transfer", "slackline-board-stepping"].sort();
  if (JSON.stringify(flagged) !== JSON.stringify(want)) throw new Error(`draft: ${flagged}`);
  if (fitness.exercises.some((e) => "draft_fields" in e)) throw new Error("draft_fields is kept");
});
test("C27", "the data holds the hero (title, tagline) without an eyebrow, the how-to-use list and the footer", () => {
  const { fitness } = real();
  const h = fitness.hero ?? {};
  if ("eyebrow" in h) throw new Error("the hero has an eyebrow");
  if (h.title !== "Climbing fitness catalogue" || !h.tagline) throw new Error(JSON.stringify(h));
  if (!Array.isArray(fitness.how_to_use) || fitness.how_to_use.length !== 5) throw new Error("how_to_use");
  if (typeof fitness.footer !== "string" || !fitness.footer) throw new Error("footer");
});
test("C33", "the data holds no tracking notes and no items to resolve", () => {
  const { fitness } = real();
  for (const k of ["tracking_notes", "editorial_items"]) if (k in fitness) throw new Error(k);
});
test("C33", "a Draft exercise may hold work notes; no other exercise does", () => {
  const { fitness } = real();
  const withNotes = fitness.exercises.filter((e) => e.draft === true && /draft|missing source/i.test(`${e.coaching_note} ${e.safety_note}`));
  if (!withNotes.length) throw new Error("the data holds no Draft work note, so the rule is not proved on real data");
  const d = real();
  d.fitness.exercises.find((e) => e.id === withNotes[0].id).draft = false;
  if (!validateCatalog(d.training, d.fitness, d.files).some((p) => p.includes("work note"))) throw new Error("work note without Draft passes");
});
test("C31", "every exercise has a coaching note and a safety note", () => {
  const { fitness } = real();
  for (const e of fitness.exercises) if (!e.coaching_note || !e.safety_note) throw new Error(`${e.id}: notes`);
});
test("C29", "the thirteen warm-up exercises hold content gaps; no other exercise does", () => {
  const { fitness } = real();
  const w = fitness.exercises.filter((e) => e.type === "warmup");
  if (w.length !== 13 || !w.every((e) => Array.isArray(e.content_gaps) && e.content_gaps.length)) throw new Error("warm-up gaps");
  if (fitness.exercises.some((e) => e.type !== "warmup" && "content_gaps" in e)) throw new Error("gaps on another exercise");
});
test("C32", "thirteen exercises have a picture with alt text; the files are data/catalog/pictures/<id>.webp and nothing else", () => {
  const { fitness, files } = real();
  const withPic = fitness.exercises.filter((e) => e.picture).map((e) => e.id);
  if (withPic.length !== 13) throw new Error(`pictures: ${withPic.length}`);
  if (JSON.stringify(files.sort()) !== JSON.stringify(withPic.map((id) => id + ".webp").sort())) throw new Error(`files: ${files}`);
  for (const e of fitness.exercises) if (e.picture) {
    if (!e.picture.alt) throw new Error(`${e.id}: alt`);
    if (!existsSync(DIR + `pictures/${e.id}.webp`)) throw new Error(`${e.id}: file`);
  }
  const hh = fitness.exercises.find((e) => e.id === "hollow-hold").picture;
  if (hh.caption !== "Shows the full version; start tucked, as the text says.") throw new Error(`caption: ${hh.caption}`);
});
test("C7", "an exercise without Look at, Common errors and Stop is valid (fixture)", () => {
  const d = real();
  d.fitness.exercises = [{ id: "fx", title: "Fixture", type: "core", how: "Do it.", coaching_note: "c", safety_note: "s" }];
  d.fitness.side_quest_sets = [];
  const problems = validateCatalog(d.training, d.fitness, d.files);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("C35", "the Fitness catalog text holds no coach, PT or physio word; the field name coaching_note is not text", () => {
  const d = real();
  const problems = validateCatalog(d.training, d.fitness, d.files);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("C7", "only the warm-up exercises hold a suggested dose", () => {
  const { fitness } = real();
  for (const e of fitness.exercises) if ((e.type === "warmup") !== Boolean(e.suggested_dose)) throw new Error(`${e.id}: dose`);
});

const expectGymProblem = (mutate, word) => test("C22", `gyms fail on: ${word}`, () => {
  const d = real();
  mutate(d.gyms);
  const problems = validateGyms(d.gyms);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});

test("C22", "the real gym list passes and holds 157 gyms", () => {
  const { gyms } = real();
  const problems = validateGyms(gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
  if (gyms.length !== 157) throw new Error(`${gyms.length} gyms`);
});
test("C22", "a gym with a city and extra slug part, and a gym without a city, pass", () => {
  const ok = [
    { slug: "nl-neoliet-eindhoven-noord", name: "N", city: "Eindhoven", country: "NL" },
    { slug: "de-kletterhalle", name: "K", country: "DE" },
  ];
  const problems = validateGyms(ok);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
expectGymProblem((g) => { delete g[0].slug; }, "slug");
expectGymProblem((g) => { delete g[0].name; }, "name");
expectGymProblem((g) => { delete g[0].country; }, "country");
expectGymProblem((g) => { g[1].slug = g[0].slug; }, "repeated slug");
expectGymProblem((g) => { g[0].slug = g[0].slug.replace("be-", "be-X"); }, "lower case");
expectGymProblem((g) => { g[0].slug = "nl-alpamayo-beringen"; }, "start with");
expectGymProblem((g) => { g[0].slug += "-"; }, "hyphen");
expectGymProblem((g) => { g[0].country = "be"; }, "country");
expectGymProblem((g) => { g[0].country = "BEL"; }, "country");
expectGymProblem((g) => { g[0].name = ""; }, "name");
expectGymProblem((g) => { g[0].city = ""; }, "city");
expectGymProblem((g) => { g[0].lat = "51"; }, "lat");
expectGymProblem((g) => { g[0].lon = null; }, "lon");
expectGymProblem((g) => { g[0].discipline = "boulder"; }, "discipline");
expectGymProblem((g) => { g[0].discipline = ["boulder", ""]; }, "discipline");
expectGymProblem((g) => { g[0].hasOutdoorWall = "no"; }, "hasOutdoorWall");
expectGymProblem((g) => { g[0].website = "http://www.alpamayo.be/"; }, "website");
expectGymProblem((g) => { g[0].slug8a = ""; }, "slug8a must");
expectGymProblem((g) => { g[0].slug8a = "Ivy NL"; }, "slug8a must");
expectGymProblem((g) => { g[0].slug8a = 5; }, "slug8a must");
expectGymProblem((g) => { g[0].slug8a = "ivy-nl"; g[1].slug8a = "ivy-nl"; }, "slug8a must");
test("G25", "the IVY gym is linked to its 8a.nu gym `ivy-nl`; a valid slug8a passes", () => {
  const { gyms } = real();
  const ivy = gyms.find((g) => g.slug === "nl-ivy-climbing-sittard");
  if (ivy?.slug8a !== "ivy-nl") throw new Error(`slug8a: ${ivy?.slug8a}`);
  if (gyms.filter((g) => g.slug8a !== undefined).length !== 1) throw new Error("only IVY is linked so far");
  const problems = validateGyms(gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
for (const f of ["visited", "bucketList", "rating", "lastVisit", "notes"]) expectGymProblem((g) => { g[0][f] = 1; }, `field "${f}"`);

expectProblem("C35", (d) => { d.fitness.exercises[0].how = "Ask the PT first."; }, "PT");
expectProblem("C35", (d) => { d.fitness.exercises[0].stop = "Pain: see a physio."; }, "physio");
expectProblem("C35", (d) => { d.fitness.exercises[0].picture = { alt: "The coach shows it." }; }, "coach");
expectProblem("C35", (d) => { d.fitness.how_to_use.push("Your coach decides."); }, "coach");
expectProblem("C27", (d) => { d.fitness.hero.eyebrow = "Reference"; }, "eyebrow");
expectProblem("C33", (d) => { d.fitness.exercises.find((e) => e.draft === true).draft = false; }, "work note");
const firstOf = (list, pred) => list.find(pred);
expectProblem("C11", (d) => { d.training.skills[1].id = d.training.skills[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.training.drills[1].id = d.training.drills[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.fitness.exercises[1].id = d.fitness.exercises[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.fitness.side_quest_sets[1].id = d.fitness.side_quest_sets[0].id; }, "repeated id");
expectProblem("C11", (d) => { d.training.skills[0].drills.push("DRILL-NOPE"); }, "unknown drill");
expectProblem("C11", (d) => { d.fitness.side_quest_sets[0].steps.push("no-such-exercise"); }, "unknown exercise");
expectProblem("C11", (d) => { delete firstOf(d.fitness.exercises, (e) => e.type === "warmup").suggested_dose; }, "suggested dose");
expectProblem("C11", (d) => { firstOf(d.fitness.exercises, (e) => e.type !== "warmup").suggested_dose = "2 min"; }, "suggested dose");
expectProblem("C11", (d) => { firstOf(d.fitness.exercises, (e) => e.type !== "warmup").content_gaps = ["x."]; }, "content gaps");
expectProblem("C11", (d) => { firstOf(d.fitness.exercises, (e) => e.picture).picture.alt = ""; }, "alt text");
expectProblem("C11", (d) => { delete firstOf(d.fitness.exercises, (e) => e.picture).picture.alt; }, "alt text");
expectProblem("C11", (d) => { firstOf(d.fitness.exercises, (e) => !e.picture).picture = { alt: "x" }; }, "WebP file");
expectProblem("C11", (d) => { d.fitness.tracking_notes = ["x"]; }, "tracking notes");
expectProblem("C11", (d) => { d.fitness.editorial_items = ["x"]; }, "items to resolve");
expectProblem("C11", (d) => { d.training.skills[0].type = "head"; }, "skill type");
expectProblem("C11", (d) => { d.training.skills[0].level = "expert"; }, "skill level");
expectProblem("C11", (d) => { d.fitness.exercises[0].type = "cardio"; }, "exercise type");

test("C11", "the build step exits 1 with a message on a bad data folder, 0 on the real folder", () => {
  const run = (dir) => spawnSync("node", ["scripts/check-catalog.mjs", ...(dir ? [dir] : [])], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  const ok = run();
  if (ok.status !== 0) throw new Error(`real data: exit ${ok.status}: ${ok.stderr}`);
  const dir = mkdtempSync(join(tmpdir(), "catalog-bad-"));
  const d = real();
  d.training.skills[0].drills.push("DRILL-NOPE");
  writeFileSync(join(dir, "training-catalog.json"), JSON.stringify(d.training));
  writeFileSync(join(dir, "fitness-catalog.json"), JSON.stringify(d.fitness));
  writeFileSync(join(dir, "gyms.json"), JSON.stringify(d.gyms));
  mkdirSync(join(dir, "pictures"));
  const bad = run(dir);
  if (bad.status !== 1) throw new Error(`bad data: exit ${bad.status}`);
  if (!/unknown drill/.test(bad.stderr)) throw new Error(`no message: ${bad.stderr}`);
});

test("C22", "the build step exits 1 with a message on a gym with a personal field", () => {
  const dir = mkdtempSync(join(tmpdir(), "catalog-badgym-"));
  const d = real();
  d.gyms[0].visited = true;
  writeFileSync(join(dir, "training-catalog.json"), JSON.stringify(d.training));
  writeFileSync(join(dir, "fitness-catalog.json"), JSON.stringify(d.fitness));
  writeFileSync(join(dir, "gyms.json"), JSON.stringify(d.gyms));
  const bad = spawnSync("node", ["scripts/check-catalog.mjs", dir], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  if (bad.status !== 1) throw new Error(`exit ${bad.status}`);
  if (!/visited/.test(bad.stderr)) throw new Error(`no message: ${bad.stderr}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
