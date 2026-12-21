// I1 to I8 and I10 to I19 (scenarios/import.md): the import script turns the v1 history into seed data. Runs the script on the small
// fixture files of tests/fixtures/import (a copy per case, changed where a case needs it) and on the real inputs. No emulator, no browser.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const app = new URL("..", import.meta.url).pathname;
const repo = join(app, "..");
const fixture = join(app, "tests/fixtures/import");
const KEYS = ["id", "date", "source", "source_id", "kind", "grade", "rope", "result", "repeat", "tries", "name", "wall", "colour", "colour2", "comment", "gym", "gym_slug", "extra", "wall_chip", "colour_chip", "colour2_chip", "drills", "tags"];
const SESSION_KEYS = ["date", "location", "gym_slug", "focus", "intensity", "additions", "feel", "lead_confidence", "symptoms", "note"];

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const scratch = [];

// Copy the fixture, let `change` edit its parsed files, run the script into a new output folder.
function run(change = () => {}, { input } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "import-check-"));
  scratch.push(dir);
  const inDir = join(dir, "in");
  const out = join(dir, "out");
  if (input === undefined) {
    cpSync(fixture, inDir, { recursive: true });
    const files = { a8: join(inDir, "8a.json"), tl: join(inDir, "toplogger.json"), csv: join(inDir, "8a-classify.csv"), map8: join(inDir, "mapping/8a.json"), mapTl: join(inDir, "mapping/toplogger.json") };
    const data = { a8: json(files.a8), tl: json(files.tl), csv: readFileSync(files.csv, "utf8"), map8: json(files.map8), mapTl: json(files.mapTl) };
    change(data);
    for (const k of ["a8", "tl", "map8", "mapTl"]) writeFileSync(files[k], JSON.stringify(data[k], null, 1));
    writeFileSync(files.csv, data.csv);
  }
  const r = spawnSync("node", ["scripts/import-history.mjs", "--in", input ?? inDir, "--out", out, "--basecamp", join(inDir, "basecamp.json")], { cwd: app, encoding: "utf8" });
  const read = (name) => (existsSync(join(out, name)) ? json(join(out, name)) : null);
  return { r, out, routes: read("routes.json"), sessions: read("sessions.json") };
}
const byId = (routes, id) => routes.find((x) => x.id === id);
const base = run();
if (base.r.status !== 0) throw new Error(`the script fails on the fixture: exit ${base.r.status}: ${base.r.stderr}${base.r.stdout}`);

await test("I1", "the script writes routes.json and sessions.json to the output folder and nothing else; the app has no import screen", () => {
  eq(readdirSync(base.out).sort(), ["routes.json", "sessions.json"], "files");
  const src = readdirSync(join(app, "src"), { recursive: true }).map(String);
  if (src.some((f) => /import/i.test(f))) throw new Error("the app source has an import module");
  const main = readFileSync(join(app, "src/main.ts"), "utf8");
  if (/import[-_ ]?(view|screen)/i.test(main)) throw new Error("main.ts wires an import screen");
});
await test("I2", "a second run on the same input writes the same bytes", () => {
  const again = run(() => {});
  for (const f of ["routes.json", "sessions.json"]) {
    if (readFileSync(join(base.out, f), "utf8") !== readFileSync(join(again.out, f), "utf8")) throw new Error(`${f} differs`);
  }
});
await test("I3", "the picks os, fl, rp and att give onsight, flash, redpoint and attempt", () => {
  eq(["2026-12-12-8a9181041", "2026-12-12-8a102", "2026-12-14-8a107", "2026-12-13-8a104"].map((id) => byId(base.routes, id).result), ["onsight", "flash", "redpoint", "attempt"], "results");
});
await test("I4", "a pick wins after an earlier send; a row without a pick after an earlier send is a redpoint; an earlier attempt gives no redpoint", () => {
  eq(byId(base.routes, "2026-12-13-8a103").result, "redpoint", "pick rp after an earlier send (lead onsight of the same route)");
  eq(byId(base.routes, "2026-12-15-8a110").result, "redpoint", "no pick, earlier send of route 1");
  const picked = run((d) => { d.csv = d.csv.replace("2026-12-14;6a;;;106;os;", "2026-12-14;6a;;;106;att;").replace("2026-12-13;6a;;;103;rp;repeat", "2026-12-13;6a;;;103;att;"); });
  eq(byId(picked.routes, "2026-12-13-8a103").result, "attempt", "pick att keeps the pick after an earlier send");
  eq(byId(base.routes, "2026-12-14-8a106").result, "onsight", "pick os after an earlier attempt only");
  const attemptOnly = run((d) => { d.csv = d.csv.replace("2026-12-13;6a;;;103;rp;repeat", "2026-12-13;6a;;;103;att;"); d.a8.rows.find((x) => x.source_id === "103").result = null; d.a8.rows.find((x) => x.source_id === "100").result = "attempt"; });
  eq(byId(attemptOnly.routes, "2026-12-15-8a110").result, null, "no pick, earlier ascents are attempts only");
});
await test("I5", "a row without a pick has the result null", () => {
  eq(byId(base.routes, "2026-12-13-8a105").result, null, "no pick");
});
await test("I6", "an 8a.nu ascent 9181041 on 2026-12-11 has the id 2026-12-11-8a9181041, the source 8a.nu and the source_id 9181041", () => {
  const r = run((d) => {
    d.a8.rows.find((x) => x.source_id === "9181041").date = "2026-12-11";
    d.a8.rows.splice(d.a8.rows.findIndex((x) => x.source_id === "108"), 1);
    for (const t of d.tl.rows) t.date = "2026-12-15";
    d.csv = d.csv.replace("2026-12-12;6a;;;9181041", "2026-12-11;6a;;;9181041");
  });
  const x = byId(r.routes, "2026-12-11-8a9181041");
  if (!x) throw new Error(`ids: ${r.routes.map((q) => q.id)}`);
  eq([x.source, x.source_id, x.date], ["8a.nu", "9181041", "2026-12-11"], "fields");
});
await test("I7", "a TopLogger climb on 2026-12-11 has the id 2026-12-11-tl<climb id>, the source toplogger and the climb id as source_id", () => {
  const x = byId(base.routes, "2026-12-11-tlds9wswe7vgetvzesia0xn");
  if (!x) throw new Error("no route");
  eq([x.source, x.source_id], ["toplogger", "ds9wswe7vgetvzesia0xn"], "fields");
});
await test("I8", "tries 0 becomes 1", () => {
  eq(byId(base.routes, "2026-12-12-8a9181041").tries, 1, "tries");
});
await test("I9", "every route has exactly the keys of the route record, in order, and a grade, tries, kind and ids that the rules accept", () => {
  for (const x of base.routes) {
    eq(Object.keys(x), KEYS, `keys of ${x.id}`);
    if (!/^[2-7]([abc]\+?)?$/.test(x.grade) || !Number.isInteger(x.tries) || x.tries < 1 || x.tries > 999) throw new Error(`${x.id}: grade or tries`);
    if (!x.id.startsWith(`${x.date}-`)) throw new Error(`${x.id}: id does not start with the date`);
    eq([x.drills, x.tags], [[], {}], `drills and tags of ${x.id}`);
  }
  eq(new Set(base.routes.map((x) => x.id)).size, base.routes.length, "unique ids");
});
await test("I10", "tries null becomes 1", () => {
  eq(byId(base.routes, "2026-12-12-8a102").tries, 1, "tries");
});
await test("I11", "a route has the gym and the gym_slug of the v1 mapping; a gym id that the mapping lacks stops the script with nothing written", () => {
  const a = byId(base.routes, "2026-12-12-8a102");
  eq([a.gym, a.gym_slug], ["IVY Climbing", "nl-ivy-climbing-sittard"], "8a.nu gym");
  const t = byId(base.routes, "2026-12-11-tlds9wswe7vgetvzesia0xn");
  eq([t.gym, t.gym_slug], ["Neoliet Heerlen", "nl-neoliet-heerlen"], "toplogger gym");
  for (const [what, change] of [["an 8a.nu crag", (d) => { d.a8.rows[0].gym_id = "unknown-crag"; }], ["a TopLogger gym", (d) => { d.tl.rows[0].gym_id = "unknown-gym"; }]]) {
    const r = run(change);
    if (r.r.status !== 1) throw new Error(`${what}: exit ${r.r.status}`);
    if (existsSync(r.out) && readdirSync(r.out).length) throw new Error(`${what}: the script wrote ${readdirSync(r.out)}`);
    if (!/stopped|no gym/i.test(r.r.stderr)) throw new Error(`${what}: no message: ${r.r.stderr}`);
  }
});
await test("I12", "a known wall and colour give wall_chip and colour_chip; an unknown wall or colour gives null and a printed line", () => {
  const known = byId(base.routes, "2026-12-12-8a9181041");
  eq([known.wall_chip, known.colour_chip], ["1450", "yellow"], "known");
  const unknown = byId(base.routes, "2026-12-14-8a109");
  eq([unknown.wall_chip, unknown.colour_chip], [null, null], "unknown");
  if (!/UNMAPPED wall: .*9999/.test(base.r.stdout) || !/UNMAPPED colour: .*#123456/.test(base.r.stdout)) throw new Error(`no line: ${base.r.stdout}`);
  eq(byId(base.routes, "2026-12-11-tlds9wswe7vgetvzesia0xn").colour_chip, "mint", "toplogger colour");
});
await test("I13", "extra keeps project and zlaggable_id only", () => {
  eq(byId(base.routes, "2026-12-12-8a9181041").extra, { project: true, zlaggable_id: 2 }, "8a.nu extra");
  eq(byId(base.routes, "2026-12-11-tlds9wswe7vgetvzesia0xn").extra, { project: false, zlaggable_id: null }, "toplogger extra");
});
await test("I14", "repeat is true for a normalized row with repeat true and for a classify row with a repeat cell", () => {
  eq(byId(base.routes, "2026-12-13-8a103").repeat, true, "normalized repeat");
  eq(byId(base.routes, "2026-12-14-8a107").repeat, true, "classify repeat cell");
  eq(byId(base.routes, "2026-12-12-8a102").repeat, false, "no repeat");
});
await test("I15", "on a date in both logs the seed data holds the TopLogger rows and no 8a.nu row", () => {
  const day = base.routes.filter((x) => x.date === "2026-12-11");
  eq(day.map((x) => x.source), ["toplogger", "toplogger"], "sources of 2026-12-11");
});
await test("I16", "the 4 old-app sessions are session records with the key date and the old-app values", () => {
  eq(base.sessions.map((s) => s.date), ["2026-12-13", "2026-12-14", "2026-12-17", "2026-12-19"], "dates");
  for (const s of base.sessions) eq(Object.keys(s), SESSION_KEYS, `keys of ${s.date}`);
  const a = base.sessions[0], b = base.sessions[1], c = base.sessions[2];
  eq([a.intensity, a.additions, a.feel, a.lead_confidence, a.symptoms, a.note], ["hard", [], 3, null, { fingers: "mild", ankle: "none", knee: "none", fatigue: "none" }, null], "13 Dec");
  eq([b.intensity, b.note], ["moderate", "Felt slow"], "14 Dec");
  eq([c.additions, c.lead_confidence], [["lead"], 3], "17 Dec");
});
await test("I17", "location is the base location, gym_slug its gym, focus is lower case, and the planned and updated values are dropped", () => {
  for (const s of base.sessions) eq([s.location, s.gym_slug], ["ivy-climbing", "nl-ivy-climbing-sittard"], `location of ${s.date}`);
  eq(base.sessions.map((s) => s.focus), ["projecting", "endurance", "technique", "technique"], "focus");
  for (const s of base.sessions) for (const k of ["planned_focus", "planned_intensity", "planned_additions", "updated"]) if (k in s) throw new Error(`${s.date} has ${k}`);
  const real = run(() => {});
  const basecamp = json(join(repo, "data/basecamp/basecamp.json"));
  const loc = basecamp.setup.locations.find((l) => l.id === basecamp.setup.base_location_id);
  const r = spawnSync("node", ["scripts/import-history.mjs", "--in", join(repo, "data/import/v1"), "--out", join(real.out, "..", "real")], { cwd: app, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`real inputs: ${r.stderr}`);
  const sessions = json(join(real.out, "..", "real/sessions.json"));
  eq(sessions.map((s) => [s.location, s.gym_slug]), sessions.map(() => [loc.id, loc.gym]), "real base location");
});
await test("I18", "the script writes nothing for the old-app days", () => {
  eq(readdirSync(base.out).filter((f) => /daily|days/i.test(f)), [], "day files");
});
await test("I19", "the seed data holds no old-app route and no training note", () => {
  for (const x of base.routes) if (!["8a.nu", "toplogger"].includes(x.source)) throw new Error(`${x.id}: source ${x.source}`);
  eq(readdirSync(base.out).filter((f) => /note|training/i.test(f)), [], "note files");
});
await test("I2", "the committed seed data equals a fresh run on data/import/v1 (counts: routes per source and sessions)", () => {
  const out = join(base.out, "..", "real2");
  const r = spawnSync("node", ["scripts/import-history.mjs", "--in", join(repo, "data/import/v1"), "--out", out], { cwd: app, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  for (const f of ["routes.json", "sessions.json"]) {
    const committed = join(repo, "data/seed/track", f);
    if (!existsSync(committed)) throw new Error(`${committed} is missing: run node scripts/import-history.mjs`);
    if (readFileSync(committed, "utf8") !== readFileSync(join(out, f), "utf8")) throw new Error(`${f} is stale: run node scripts/import-history.mjs`);
  }
  const routes = json(join(out, "routes.json"));
  const tl = routes.filter((x) => x.source === "toplogger").length;
  const tlDates = new Set(routes.filter((x) => x.source === "toplogger").map((x) => x.date));
  const a8 = json(join(repo, "data/import/v1/8a.json")).rows.filter((x) => !tlDates.has(x.date)).length;
  eq([tl, routes.filter((x) => x.source === "8a.nu").length, json(join(out, "sessions.json")).length], [29, a8, 4], "counts");
});

for (const d of scratch) rmSync(d, { recursive: true, force: true });
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
