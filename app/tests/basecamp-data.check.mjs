// B13 to B17 (scenarios/basecamp.md): the data rules for data/maintained/basecamp.json. Each rule fails on the fixture of tests/fixtures/basecamp/ (P1: the checks name no content item); the real data passes.
// The check step is scripts/check-basecamp.mjs; it exits 1 with a message.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validateBasecamp } from "../scripts/basecamp-rules.mjs";
import { SPEC_FILES, contentNames, findHits } from "./lib/content-names.mjs";

const ROOT = new URL("../../data/", import.meta.url).pathname;
const real = () => ({
  basecamp: JSON.parse(readFileSync(ROOT + "maintained/basecamp.json", "utf8")),
  gyms: JSON.parse(readFileSync(ROOT + "catalog/gyms.json", "utf8")),
});
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/basecamp/${name}`, import.meta.url), "utf8"));
// The fixture record and the fixture gym list: generic names, one location of each kind.
const fx = () => ({ basecamp: fixture("record.json"), gyms: JSON.parse(readFileSync(new URL("./fixtures/catalog/gyms.json", import.meta.url), "utf8")) });

// The view rules (B2, B3, B24) live in src/basecamp.ts: bundled with Vite and called here, without a browser.
const { build } = await import("vite");
const bcOut = mkdtempSync(join(tmpdir(), "basecamp-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: bcOut, emptyOutDir: true, minify: false, lib: { entry: new URL("../src/basecamp.ts", import.meta.url).pathname, formats: ["es"], fileName: "b" } } });
const B = await import(pathToFileURL(join(bcOut, "b.js")).href);
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = fx();
  mutate(d.basecamp);
  const problems = validateBasecamp(d.basecamp, d.gyms);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});
const locations = (b) => b.setup.locations;
// In the fixture, the first location is the base location with a gym; the second is a fitness location without a gym.
const [withGym, fitnessOnly] = [0, 1];

test("B13", "the real data passes", () => {
  const d = real();
  const problems = validateBasecamp(d.basecamp, d.gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
});
test("B13", "the fixture passes", () => {
  const d = fx();
  const problems = validateBasecamp(d.basecamp, d.gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// B13: ids and references
expectProblem("B13", (b) => { delete locations(b)[fitnessOnly].id; }, "id is required");
expectProblem("B13", (b) => { delete b.profile.health[0].id; }, "id is required");
expectProblem("B13", (b) => { locations(b)[fitnessOnly].id = locations(b)[withGym].id; }, "repeated id");
expectProblem("B13", (b) => { b.setup.base_location_id = "no-such-location"; }, "no location");
expectProblem("B13", (b) => { locations(b)[fitnessOnly].activities = []; }, "no activity");
expectProblem("B13", (b) => { locations(b)[withGym].activities = ["fitness"]; delete locations(b)[withGym].gym; }, "no climbing activity");
// B14: climbing needs a gym slug of the gym list
expectProblem("B14", (b) => { delete locations(b)[withGym].gym; }, "needs a gym");
expectProblem("B14", (b) => { locations(b)[withGym].gym = "nl-no-such-gym"; }, "is no slug of the gym list");
// B15: no gym means fitness only
expectProblem("B15", (b) => { locations(b)[fitnessOnly].activities = ["climbing", "fitness"]; }, "only activity is fitness");
// B16: a slug appears at most once
expectProblem("B16", (b) => {
  const second = { id: "location-again", name: "Location again", activities: ["climbing"], gym: locations(b)[withGym].gym };
  locations(b).push(second);
}, "repeated gym");
// B17: the base location has a gym
// The base location has climbing and no gym: only the rule "the base location has a gym" matches "has no gym" here.
expectProblem("B17", (b) => { delete locations(b)[withGym].gym; }, "has no gym");

// Failing-case fixtures through the check step. The fixtures name gyms that the real gym list lacks, so a message about the gym list may come with the message of the rule.
const runStep = (file) => spawnSync("node", ["scripts/check-basecamp.mjs", new URL(`./fixtures/basecamp/${file}`, import.meta.url).pathname], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
test("B13", "the check step exits 0 on the real data", () => {
  const r = spawnSync("node", ["scripts/check-basecamp.mjs"], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
});
for (const [id, file, word] of [
  ["B13", "bad-reference.json", "no location"],
  ["B14", "bad-gym.json", "is no slug of the gym list"],
  ["B15", "bad-fitness-only.json", "only activity is fitness"],
  ["B16", "bad-repeated-gym.json", "repeated gym"],
  ["B17", "bad-base-gym.json", "has no gym"],
]) {
  test(id, `the check step exits 1 on fixture ${file}`, () => {
    fixture(file);
    const r = runStep(file);
    if (r.status !== 1) throw new Error(`exit ${r.status}`);
    if (!r.stderr.includes(word)) throw new Error(`no message with "${word}": ${r.stderr}`);
  });
}

test("B2", "dayKey: the local date of a clock value as YYYY-MM-DD", () => {
  eq(B.dayKey(new Date(2026, 11, 5, 23, 59)), "2026-12-05", "late evening");
  eq(B.dayKey(new Date(2026, 0, 1, 0, 0)), "2026-01-01", "new year");
});
test("B2", "todayOf: a valid ?today date wins over the clock; a bad one is ignored", () => {
  const clock = new Date(2026, 5, 15, 12, 0);
  eq(B.todayOf("2027-02-03", clock), "2027-02-03", "hook");
  eq(B.todayOf(null, clock), "2026-06-15", "no hook");
  eq(B.todayOf("tomorrow", clock), "2026-06-15", "bad hook");
  eq(B.todayOf("2027-2-3", clock), "2026-06-15", "bad shape");
});
test("B3", "newestFirst: health items by start, newest first; the input stays; equal starts keep their order", () => {
  const h = [{ id: "a", start: "2025-11" }, { id: "d", start: "2026-11" }, { id: "b", start: "2026-04" }, { id: "b2", start: "2026-04" }];
  eq(B.newestFirst(h).map((x) => x.id), ["d", "b", "b2", "a"], "order");
  eq(h.map((x) => x.id), ["a", "d", "b", "b2"], "input unchanged");
  eq(B.newestFirst(undefined), [], "no health items");
});
test("B24", "isBaseLocation: only the location of base_location_id", () => {
  const b = { profile: { birth_date: "1990-01-01" }, setup: { base_location_id: "x", locations: [{ id: "x" }, { id: "y" }] } };
  eq(b.setup.locations.map((l) => B.isBaseLocation(b, l)), [true, false], "marks");
});

// B22 (P1): the Basecamp specs and scenarios name no location, health item, gym or birth date of the data. The names are read from the data.
test("B22", "the Basecamp specs and scenarios name no item of the real record or the real catalog data", () => {
  const hits = findHits(SPEC_FILES.basecamp, contentNames());
  if (hits.length) throw new Error(`${hits.length} hits: ${hits.join("; ")}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
