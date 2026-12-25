// C11 and C22 (scenarios/catalog.md): the data rules. Each rule runs on the fixture of tests/fixtures/catalog/ (P1: the checks name no content item);
// the real data passes the structure rules.
// The build step is scripts/check-catalog.mjs; it stops the build with exit code 1.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validateCatalog, validateGyms } from "../scripts/catalog-rules.mjs";
import { MENU_FILE, SPEC_FILES, contentNames, findHits, onlyG25 } from "./lib/content-names.mjs";

const DIR = new URL("../../data/catalog/", import.meta.url).pathname;
const pictureFiles = () => readdirSync(DIR + "pictures");
const real = () => ({
  training: JSON.parse(readFileSync(DIR + "training-catalog.json", "utf8")),
  fitness: JSON.parse(readFileSync(DIR + "fitness-catalog.json", "utf8")),
  gyms: JSON.parse(readFileSync(DIR + "gyms.json", "utf8")),
  files: pictureFiles(),
});

const FIX = new URL("./fixtures/catalog/", import.meta.url).pathname;
// The fixture: a small catalog with generic names (tests/fixtures/catalog/). Each call returns a fresh copy to change.
const fx = () => ({
  training: JSON.parse(readFileSync(FIX + "training-catalog.json", "utf8")),
  fitness: JSON.parse(readFileSync(FIX + "fitness-catalog.json", "utf8")),
  gyms: JSON.parse(readFileSync(FIX + "gyms.json", "utf8")),
  files: readdirSync(FIX + "pictures"),
});
const writeData = (dir, d) => {
  writeFileSync(join(dir, "training-catalog.json"), JSON.stringify(d.training));
  writeFileSync(join(dir, "fitness-catalog.json"), JSON.stringify(d.fitness));
  writeFileSync(join(dir, "gyms.json"), JSON.stringify(d.gyms));
};

// The gym list rules (C16 to C20, C38) live in src/gym.ts: bundled with Vite and called here, without a browser.
const { build } = await import("vite");
const gymOut = mkdtempSync(join(tmpdir(), "gym-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: gymOut, emptyOutDir: true, minify: false, lib: { entry: new URL("../src/gym.ts", import.meta.url).pathname, formats: ["es"], fileName: "g" } } });
const G = await import(pathToFileURL(join(gymOut, "g.js")).href);

// The level sort of Training (C2) lives in src/catalog.ts: bundled with Vite and called here, without a browser.
const catOut = mkdtempSync(join(tmpdir(), "catalog-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: catOut, emptyOutDir: true, minify: false, lib: { entry: new URL("../src/catalog.ts", import.meta.url).pathname, formats: ["es"], fileName: "c" } } });
const C = await import(pathToFileURL(join(catOut, "c.js")).href);

let failed = 0;
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = fx();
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
test("C11", "the fixture passes", () => {
  const d = fx();
  const problems = [...validateCatalog(d.training, d.fitness, d.files), ...validateGyms(d.gyms)];
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// The Fitness catalog (C11, C24, C27, C29, C31, C32, C33): the structure rules, on the fixture and on the real data.
for (const [what, get] of [["fixture", fx], ["real data", real]]) {
  test("C24", `${what}: an exercise keeps no draft_fields; the property draft is true where it is set`, () => {
    const { fitness } = get();
    if (fitness.exercises.some((e) => "draft_fields" in e)) throw new Error("draft_fields is kept");
    if (fitness.exercises.some((e) => "draft" in e && e.draft !== true)) throw new Error("draft is not true");
  });
  test("C27", `${what}: the data holds the hero (title, tagline) without an eyebrow, the how-to-use list and the footer`, () => {
    const { fitness } = get();
    const h = fitness.hero ?? {};
    if ("eyebrow" in h) throw new Error("the hero has an eyebrow");
    if (!h.title || !h.tagline) throw new Error(JSON.stringify(h));
    if (!Array.isArray(fitness.how_to_use) || !fitness.how_to_use.length) throw new Error("how_to_use");
    if (typeof fitness.footer !== "string" || !fitness.footer) throw new Error("footer");
  });
  test("C33", `${what}: the data holds no tracking notes and no items to resolve`, () => {
    const { fitness } = get();
    for (const k of ["tracking_notes", "editorial_items"]) if (k in fitness) throw new Error(k);
  });
  test("C31", `${what}: every exercise has a coaching note and a safety note`, () => {
    const { fitness } = get();
    for (const e of fitness.exercises) if (!e.coaching_note || !e.safety_note) throw new Error(`${e.id}: notes`);
  });
  test("C29", `${what}: content gaps are a non-empty list on a warm-up exercise only`, () => {
    const { fitness } = get();
    for (const e of fitness.exercises) {
      if (!("content_gaps" in e)) continue;
      if (e.type !== "warmup" || !Array.isArray(e.content_gaps) || !e.content_gaps.length) throw new Error(`${e.id}: content gaps`);
    }
  });
  test("C32", `${what}: each exercise with a picture has alt text; the files are pictures/<id>.webp and nothing else`, () => {
    const { fitness, files } = get();
    const withPic = fitness.exercises.filter((e) => e.picture).map((e) => e.id);
    if (!withPic.length) throw new Error("no picture in the data");
    if (JSON.stringify([...files].sort()) !== JSON.stringify(withPic.map((id) => id + ".webp").sort())) throw new Error(`files: ${files}`);
    for (const e of fitness.exercises) if (e.picture && !e.picture.alt) throw new Error(`${e.id}: alt`);
  });
}
test("C29", "the real Fitness data holds no content gap now; the field stays supported", () => {
  if (real().fitness.exercises.some((e) => "content_gaps" in e)) throw new Error("content gaps in the data");
});
test("C33", "a Draft exercise may hold work notes; no other exercise does (fixture)", () => {
  const d = fx();
  const draft = d.fitness.exercises.filter((e) => e.draft === true && /draft|missing source/i.test(`${e.coaching_note} ${e.safety_note}`));
  if (!draft.length) throw new Error("the fixture holds no Draft work note");
  if (validateCatalog(d.training, d.fitness, d.files).length) throw new Error("a Draft work note fails");
  draft[0].draft = false;
  if (!validateCatalog(d.training, d.fitness, d.files).some((p) => p.includes("work note"))) throw new Error("work note without Draft passes");
});
test("C7", "an exercise without Look at, Common errors and Stop is valid (fixture)", () => {
  const d = fx();
  d.fitness.exercises = [{ id: "fx", title: "Fixture", type: "core", how: "Do it.", coaching_note: "c", safety_note: "s" }];
  d.fitness.side_quest_sets = [];
  const problems = validateCatalog(d.training, d.fitness, d.files);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("C35", "the Fitness catalog text holds no coach, PT or physio word; the field name coaching_note is not text", () => {
  for (const d of [real(), fx()]) {
    const problems = validateCatalog(d.training, d.fitness, d.files);
    if (problems.length) throw new Error(JSON.stringify(problems));
  }
});
test("C7", "only the warm-up exercises hold a suggested dose", () => {
  for (const { fitness } of [real(), fx()]) for (const e of fitness.exercises) if ((e.type === "warmup") !== Boolean(e.suggested_dose)) throw new Error(`${e.id}: dose`);
});

const expectGymProblem = (mutate, word) => test("C22", `gyms fail on: ${word}`, () => {
  const d = fx();
  mutate(d.gyms);
  const problems = validateGyms(d.gyms);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});

test("C22", "the real gym list passes", () => {
  const { gyms } = real();
  const problems = validateGyms(gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
  if (!gyms.length) throw new Error("no gym");
});
test("C22", "a gym with a city and extra slug part, and a gym without a city, pass", () => {
  const ok = [
    { slug: "nl-gym-b-city-b-district-b", name: "Gym B", city: "City B", country: "NL" },
    { slug: "de-gym-c", name: "Gym C", country: "DE" },
  ];
  const problems = validateGyms(ok);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
expectGymProblem((g) => { delete g[0].slug; }, "slug");
expectGymProblem((g) => { delete g[0].name; }, "name");
expectGymProblem((g) => { delete g[0].country; }, "country");
expectGymProblem((g) => { g[1].slug = g[0].slug; }, "repeated slug");
expectGymProblem((g) => { g[0].slug = g[0].slug.replace("gym-a", "Gym-A"); }, "lower case");
expectGymProblem((g) => { g[0].slug = "de-gym-a-city-a"; }, "start with");
expectGymProblem((g) => { g[0].slug += "-"; }, "hyphen");
expectGymProblem((g) => { g[0].country = "nl"; }, "country");
expectGymProblem((g) => { g[0].country = "NLD"; }, "country");
expectGymProblem((g) => { g[0].name = ""; }, "name");
expectGymProblem((g) => { g[0].city = ""; }, "city");
expectGymProblem((g) => { g[0].lat = "51"; }, "lat");
expectGymProblem((g) => { g[0].lon = null; }, "lon");
expectGymProblem((g) => { g[0].discipline = "boulder"; }, "discipline");
expectGymProblem((g) => { g[0].discipline = ["boulder", ""]; }, "discipline");
expectGymProblem((g) => { g[0].hasOutdoorWall = "no"; }, "hasOutdoorWall");
expectGymProblem((g) => { g[0].website = "http://example.com/gym-a"; }, "website");
expectGymProblem((g) => { g[0].slug8a = ""; }, "slug8a must");
expectGymProblem((g) => { g[0].slug8a = "Gym A 8a"; }, "slug8a must");
expectGymProblem((g) => { g[0].slug8a = 5; }, "slug8a must");
expectGymProblem((g) => { g[0].slug8a = "gym-a-8a"; g[1].slug8a = "gym-a-8a"; }, "slug8a must");
test("G25", "a gym with a valid slug8a passes; the fixture links one gym to 8a.nu", () => {
  const d = fx();
  if (d.gyms.filter((g) => g.slug8a !== undefined).length !== 1) throw new Error("the fixture links one gym");
  const problems = validateGyms(d.gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("G25", "the real gym list: each slug8a is a text of lower-case letters, digits and hyphens that no other gym uses", () => {
  const { gyms } = real();
  const linked = gyms.filter((g) => g.slug8a !== undefined);
  if (!linked.length) throw new Error("no gym is linked");
  if (new Set(linked.map((g) => g.slug8a)).size !== linked.length) throw new Error("a slug8a repeats");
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
expectProblem("C39", (d) => { d.fitness.side_quest_sets[0].form = "levels"; }, "form \"levels\"");
expectProblem("C39", (d) => { const q = d.fitness.side_quest_sets[0]; q.form = "set"; q.exercises = q.steps; delete q.steps; q.exercises.push("no-such-exercise"); }, "unknown exercise");
expectProblem("C39", (d) => { d.fitness.side_quest_sets[0].exercises = ["no-such-exercise"]; }, "ladder lists steps only");
expectProblem("C39", (d) => { const q = d.fitness.side_quest_sets[0]; q.form = "set"; }, "set lists exercises only");
test("C39", "a set of the fixture with exercises passes", () => {
  const d = fx(); const q = d.fitness.side_quest_sets[0];
  q.form = "set"; q.exercises = q.steps; delete q.steps;
  const problems = validateCatalog(d.training, d.fitness, d.files);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("C39", "the real data holds a set whose exercise no Planning activation starts", () => {
  const { fitness } = real();
  const plan = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
  const started = new Set(plan.planning.activations.map((a) => `${a.side_quest}:${a.exercise}`));
  const sets = fitness.side_quest_sets.filter((s) => s.form === "set");
  if (!sets.length) throw new Error("no set in the data");
  if (!sets.some((s) => s.exercises.some((id) => !started.has(`${s.id}:${id}`)))) throw new Error("every exercise of every set is started");
  if (sets.some((s) => s.exercises.length < 1)) throw new Error("a set holds no exercise");
});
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

const run = (dir) => spawnSync("node", ["scripts/check-catalog.mjs", ...(dir ? [dir] : [])], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
test("C11", "the build step exits 0 on the real folder and on the fixture folder", () => {
  const ok = run();
  if (ok.status !== 0) throw new Error(`real data: exit ${ok.status}: ${ok.stderr}`);
  const f = run(FIX);
  if (f.status !== 0) throw new Error(`fixture: exit ${f.status}: ${f.stderr}`);
});
test("C11", "the build step exits 1 with a message on a bad data folder", () => {
  const dir = mkdtempSync(join(tmpdir(), "catalog-bad-"));
  const d = fx();
  d.training.skills[0].drills.push("DRILL-NOPE");
  writeData(dir, d);
  mkdirSync(join(dir, "pictures"));
  const bad = run(dir);
  if (bad.status !== 1) throw new Error(`bad data: exit ${bad.status}`);
  if (!/unknown drill/.test(bad.stderr)) throw new Error(`no message: ${bad.stderr}`);
});

test("C22", "the build step exits 1 with a message on a gym with a personal field", () => {
  const dir = mkdtempSync(join(tmpdir(), "catalog-badgym-"));
  const d = fx();
  d.gyms[0].visited = true;
  writeData(dir, d);
  const bad = run(dir);
  if (bad.status !== 1) throw new Error(`exit ${bad.status}`);
  if (!/visited/.test(bad.stderr)) throw new Error(`no message: ${bad.stderr}`);
});

// The gym list: the rules of the Gyms table (C16 to C20, C38) on a small list with mixed case, so that the order is not the byte order.
const gym = (name, country, discipline, slug = name.toLowerCase()) => ({ slug, name, country, ...(discipline ? { discipline } : {}) });
const GL = [gym("beta", "NL", ["rope"]), gym("Alpha", "DE", ["boulder"]), gym("charlie", "NL", ["rope", "boulder"]), gym("Bravo", "DE"), gym("delta", "BE", ["lead", "rope"])];
const names = (l) => l.map((g) => g.name);
test("C18", "disciplinesOf lists the disciplines of the data in the order of their first appearance, each once", () => {
  eq(G.disciplinesOf(GL), ["rope", "boulder", "lead"], "disciplines");
  eq(G.disciplinesOf([gym("x", "NL")]), [], "none");
});
test("C16", "visibleGyms sorts by name, ascending, ignoring case, and does not change the list that came in", () => {
  const before = names(GL);
  eq(names(G.visibleGyms(GL, "name", [])), ["Alpha", "beta", "Bravo", "charlie", "delta"], "by name");
  eq(names(GL), before, "input order kept");
});
test("C17", "visibleGyms sorts by country, then by name within a country", () => {
  eq(names(G.visibleGyms(GL, "country", [])), ["delta", "Alpha", "Bravo", "beta", "charlie"], "by country");
});
test("C19", "with disciplines checked, a gym shows when it has at least one of them; the sort holds", () => {
  eq(names(G.visibleGyms(GL, "name", ["boulder"])), ["Alpha", "charlie"], "one");
  eq(names(G.visibleGyms(GL, "name", ["boulder", "lead"])), ["Alpha", "charlie", "delta"], "two");
  eq(names(G.visibleGyms(GL, "country", ["rope"])), ["delta", "beta", "charlie"], "country sort holds");
});
test("C20", "a gym without disciplines does not show while a filter is on, and shows with no filter", () => {
  eq(names(G.visibleGyms(GL, "name", ["rope"])).includes("Bravo"), false, "filter on");
  eq(names(G.visibleGyms(GL, "name", [])).includes("Bravo"), true, "filter off");
});
test("C38", "with a list of visited slugs only those gyms show, together with the disciplines and the sort; null means all", () => {
  eq(names(G.visibleGyms(GL, "name", [], ["delta", "alpha", "zzz"])), ["Alpha", "delta"], "visited");
  eq(names(G.visibleGyms(GL, "country", ["rope"], ["beta", "charlie", "alpha"])), ["beta", "charlie"], "visited and discipline");
  eq(names(G.visibleGyms(GL, "name", [], [])), [], "an empty list shows none");
  eq(names(G.visibleGyms(GL, "name", [], null)).length, 5, "null shows all");
});

test("C2", "skillsByLevel: beginner, intermediate, advanced; data order within a level; the input stays", () => {
  const mk = (id, level) => ({ id, level });
  const skills = [mk("a", "advanced"), mk("b1", "beginner"), mk("i1", "intermediate"), mk("b2", "beginner"), mk("a2", "advanced"), mk("i2", "intermediate")];
  eq(C.skillsByLevel(skills).map((s) => s.id), ["b1", "b2", "i1", "i2", "a", "a2"], "order");
  eq(skills.map((s) => s.id), ["a", "b1", "i1", "b2", "a2", "i2"], "input unchanged");
});

// C36 (P1): the catalog specs and scenarios name no item of the real content data. The names are read from the data.
test("C36", "the catalog specs and scenarios name no exercise, skill, drill, side quest set or gym of the data", () => {
  const hits = findHits([...SPEC_FILES.catalog, MENU_FILE], contentNames(), onlyG25);
  if (hits.length) throw new Error(`${hits.length} hits: ${hits.join("; ")}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
