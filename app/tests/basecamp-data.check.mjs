// B13 to B17 (scenarios/basecamp.md): the data rules for data/maintained/basecamp.json. Each rule fails on its fixture; the real data passes.
// The check step is scripts/check-basecamp.mjs; it exits 1 with a message.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { validateBasecamp } from "../scripts/basecamp-rules.mjs";

const ROOT = new URL("../../data/", import.meta.url).pathname;
const real = () => ({
  basecamp: JSON.parse(readFileSync(ROOT + "maintained/basecamp.json", "utf8")),
  gyms: JSON.parse(readFileSync(ROOT + "catalog/gyms.json", "utf8")),
});
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const expectProblem = (id, mutate, word) => test(id, `fails on: ${word}`, () => {
  const d = real();
  mutate(d.basecamp);
  const problems = validateBasecamp(d.basecamp, d.gyms);
  if (!problems.length) throw new Error("no problem reported");
  if (!problems.some((p) => p.includes(word))) throw new Error(`no message with "${word}": ${JSON.stringify(problems)}`);
});
const locations = (b) => b.setup.locations;
const [ivy, sportvision] = [0, 1];

test("B13", "the real data passes", () => {
  const d = real();
  const problems = validateBasecamp(d.basecamp, d.gyms);
  if (problems.length) throw new Error(JSON.stringify(problems));
});

// B13: ids and references
expectProblem("B13", (b) => { delete locations(b)[sportvision].id; }, "id is required");
expectProblem("B13", (b) => { delete b.profile.health[0].id; }, "id is required");
expectProblem("B13", (b) => { locations(b)[sportvision].id = locations(b)[ivy].id; }, "repeated id");
expectProblem("B13", (b) => { b.setup.base_location_id = "no-such-location"; }, "no location");
expectProblem("B13", (b) => { locations(b)[sportvision].activities = []; }, "no activity");
expectProblem("B13", (b) => { locations(b)[ivy].activities = ["fitness"]; delete locations(b)[ivy].gym; }, "no climbing activity");
// B14: climbing needs a gym slug of the gym list
expectProblem("B14", (b) => { delete locations(b)[ivy].gym; }, "needs a gym");
expectProblem("B14", (b) => { locations(b)[ivy].gym = "nl-no-such-gym"; }, "is no slug of the gym list");
// B15: no gym means fitness only
expectProblem("B15", (b) => { locations(b)[sportvision].activities = ["climbing", "fitness"]; }, "only activity is fitness");
// B16: a slug appears at most once
expectProblem("B16", (b) => {
  const second = { id: "ivy-again", name: "IVY again", activities: ["climbing"], gym: locations(b)[ivy].gym };
  locations(b).push(second);
}, "repeated gym");
// B17: the base location has a gym
// The base location has climbing and no gym: only the rule "the base location has a gym" matches "has no gym" here.
expectProblem("B17", (b) => { delete locations(b)[ivy].gym; }, "has no gym");

// Failing-case fixtures through the check step
const runStep = (file) => spawnSync("node", ["scripts/check-basecamp.mjs", new URL(`./fixtures/${file}`, import.meta.url).pathname], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
test("B13", "the check step exits 0 on the real data", () => {
  const r = spawnSync("node", ["scripts/check-basecamp.mjs"], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
});
for (const [id, file, word] of [
  ["B13", "basecamp-bad-reference.json", "no location"],
  ["B14", "basecamp-bad-gym.json", "is no slug of the gym list"],
  ["B15", "basecamp-bad-fitness-only.json", "only activity is fitness"],
  ["B16", "basecamp-bad-repeated-gym.json", "repeated gym"],
  ["B17", "basecamp-bad-base-gym.json", "has no gym"],
]) {
  test(id, `the check step exits 1 on fixture ${file}`, () => {
    fixture(file);
    const r = runStep(file);
    if (r.status !== 1) throw new Error(`exit ${r.status}`);
    if (!r.stderr.includes(word)) throw new Error(`no message with "${word}": ${r.stderr}`);
  });
}

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
