// I1 to I8, I10 to I17 (slice 1) and I20 to I40 (slice 2) of scenarios/import.md: the import script turns the inputs of data/import into the
// seed data of data/seed/track. Runs the script on the small fixture files of tests/fixtures/import (a copy per case, changed where a
// case needs it) and on the real inputs. No emulator, no browser.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const app = new URL("..", import.meta.url).pathname;
const repo = join(app, "..");
const fixture = join(app, "tests/fixtures/import");
const KEYS = ["id", "date", "source", "source_id", "kind", "grade", "rope", "result", "repeat", "tries", "name", "wall", "colour", "colour2", "comment", "gym", "gym_slug", "extra", "wall_chip", "colour_chip", "colour2_chip", "drills", "tags"];
const SESSION_KEYS = ["date", "location", "gym_slug", "focus", "intensity", "additions", "feel", "lead_confidence", "symptoms", "note"];
const NOTE_KEYS = ["id", "date", "text", "tags", "routes", "created", "skill", "origin", "chips"];
const SEED_FILES = ["routes.json", "sessions.json", "track_daily.json", "measures.json", "notes.json"];

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const scratch = [];

// The data folders of data/import that the cases change: name -> { file name -> parsed JSON, or a string that is written as it is }.
const FOLDERS = ["logged", "oldapp/days", "oldapp/routes", "oldapp/sessions", "oldapp/tests", "oldapp/training"];
const FILES = { a8: "v1/8a.json", tl: "v1/toplogger.json", map8: "v1/mapping/8a.json", mapTl: "v1/mapping/toplogger.json", mapEx: "v1/mapping/exercises.json", mapTags: "v1/mapping/comment-tags.json", mapOld: "v1/mapping/oldapp.json", given: "given-results.json" };

// Copy the fixture, let `change` edit its parsed files, run the script into a new output folder.
function run(change = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "import-check-"));
  scratch.push(dir);
  const inDir = join(dir, "in");
  const out = join(dir, "out");
  cpSync(fixture, inDir, { recursive: true });
  const data = { csv: readFileSync(join(inDir, "v1/8a-classify.csv"), "utf8"), folders: {} };
  for (const [k, f] of Object.entries(FILES)) data[k] = json(join(inDir, f));
  for (const f of FOLDERS) data.folders[f] = Object.fromEntries(readdirSync(join(inDir, f)).map((n) => [n, readFileSync(join(inDir, f, n), "utf8")]));
  const d = { ...data, logged: data.folders.logged, days: data.folders["oldapp/days"], oldRoutes: data.folders["oldapp/routes"], tests: data.folders["oldapp/tests"], training: data.folders["oldapp/training"] };
  // The folder entries are parsed on demand: `obj(d.logged, name)` gives the parsed value, `set` writes one back.
  change(d);
  for (const [k, f] of Object.entries(FILES)) writeFileSync(join(inDir, f), JSON.stringify(d[k], null, 1));
  writeFileSync(join(inDir, "v1/8a-classify.csv"), d.csv);
  for (const f of FOLDERS) {
    rmSync(join(inDir, f), { recursive: true, force: true });
    mkdirSync(join(inDir, f), { recursive: true });
    for (const [n, v] of Object.entries(data.folders[f])) writeFileSync(join(inDir, f, n), typeof v === "string" ? v : JSON.stringify(v, null, 1));
  }
  const r = spawnSync("node", ["scripts/import-history.mjs", "--in", inDir, "--out", out, "--basecamp", join(inDir, "basecamp.json")], { cwd: app, encoding: "utf8" });
  const read = (name) => (existsSync(join(out, name)) ? json(join(out, name)) : null);
  return { r, out, inDir, routes: read("routes.json"), sessions: read("sessions.json"), days: read("track_daily.json"), measures: read("measures.json"), notes: read("notes.json") };
}
const obj = (folder, name) => JSON.parse(folder[name]);
const put = (folder, name, v) => { folder[name] = v; };
const byId = (routes, id) => routes.find((x) => x.id === id);
const wrote = (r) => (existsSync(r.out) ? readdirSync(r.out) : []);
const stops = (r, what) => {
  if (r.r.status !== 1) throw new Error(`${what}: exit ${r.r.status}`);
  if (wrote(r).length) throw new Error(`${what}: the script wrote ${wrote(r)}`);
  if (!/stopped|Import stopped/i.test(r.r.stderr)) throw new Error(`${what}: no message: ${r.r.stderr}`);
};
const DAY8 = "2026-12-20-8a.txt";
const dayDoc = (d, name = DAY8) => JSON.parse(d.logged[name]);
const setDay = (d, doc, name = DAY8) => { d.logged[name] = JSON.stringify(doc); };
const OLD3 = "2026-12-20-8a9200003.json";
const ID1 = "2026-12-20-8a9200001", ID2 = "2026-12-20-8a9200002", ID3 = "2026-12-20-8a9200003";

const base = run();
if (base.r.status !== 0) throw new Error(`the script fails on the fixture: exit ${base.r.status}: ${base.r.stderr}${base.r.stdout}`);

await test("I1", "the script writes the five seed files to the output folder and nothing else; the app has no import screen", () => {
  eq(readdirSync(base.out).sort(), [...SEED_FILES].sort(), "files");
  const src = readdirSync(join(app, "src"), { recursive: true }).map(String);
  if (src.some((f) => /import/i.test(f))) throw new Error("the app source has an import module");
  const main = readFileSync(join(app, "src/main.ts"), "utf8");
  if (/import[-_ ]?(view|screen)/i.test(main)) throw new Error("main.ts wires an import screen");
});
await test("I2", "a second run on the same input writes the same bytes", () => {
  const again = run(() => {});
  for (const f of SEED_FILES) {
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
  if (!x) throw new Error(`ids: ${r.routes?.map((q) => q.id)} ${r.r.stderr}`);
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
    if (!Array.isArray(x.drills) || x.tags === null || typeof x.tags !== "object" || Array.isArray(x.tags)) throw new Error(`${x.id}: drills or tags`);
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
  for (const [what, change] of [["an 8a.nu crag", (d) => { d.a8.rows[0].gym_id = "unknown-crag"; }], ["a TopLogger gym", (d) => { d.tl.rows[0].gym_id = "unknown-gym"; }], ["a day file gym", (d) => { const doc = dayDoc(d); doc.rows[0].gym_id = "unknown-crag"; setDay(d, doc); }]]) {
    const r = run(change);
    stops(r, what);
    if (!/no gym/i.test(r.r.stderr)) throw new Error(`${what}: no gym message: ${r.r.stderr}`);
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
});

// Slice 2.
await test("I20", "a day file of 8a.nu with 3 rows after the last v1 date gives 3 more routes with the ids <date>-8a<source_id>; the record rules hold", () => {
  const without = run((d) => { delete d.logged[DAY8]; delete d.oldRoutes[OLD3]; });
  eq(base.routes.length - without.routes.length, 3, "three more routes");
  for (const id of [ID1, ID2, ID3]) {
    const x = byId(base.routes, id);
    if (!x) throw new Error(`no ${id}`);
    eq(Object.keys(x), KEYS, `keys of ${id}`);
    eq([x.source, x.date, x.gym_slug, x.wall_chip, x.colour_chip, x.tries], ["8a.nu", "2026-12-20", "nl-ivy-climbing-sittard", "sharma", "yellow", 1], `fields of ${id}`);
  }
  eq(byId(base.routes, ID1).extra, { project: false, zlaggable_id: 91 }, "extra");
  const zero = run((d) => { const doc = dayDoc(d); doc.rows[0].tries = 0; doc.rows[1].tries = null; setDay(d, doc); });
  eq([byId(zero.routes, ID1).tries, byId(zero.routes, ID2).tries], [1, 1], "tries 0 and null");
});
await test("I21", "a day file of TopLogger with 2 rows gives 2 routes with the ids <date>-tl<source_id>, the source toplogger and the gym of the mapping", () => {
  for (const id of ["2026-12-21-tlzz1abc", "2026-12-21-tlzz2abc"]) {
    const x = byId(base.routes, id);
    if (!x) throw new Error(`no ${id}`);
    eq([x.source, x.gym, x.gym_slug], ["toplogger", "Neoliet Heerlen", "nl-neoliet-heerlen"], id);
  }
  eq(byId(base.routes, "2026-12-21-tlzz1abc").result, "onsight", "result");
});
await test("I22", "a day file and the v1 log with the same id and another grade give one route with the grade of the day file", () => {
  const r = run((d) => {
    const doc = dayDoc(d);
    doc.date = "2026-12-12";
    doc.rows = [{ ...doc.rows[0], date: "2026-12-12", source_id: "102", grade: "6b", result: "redpoint" }];
    delete d.logged[DAY8];
    d.logged["2026-12-12-8a.txt"] = JSON.stringify(doc);
    delete d.oldRoutes[OLD3];
  });
  const same = r.routes.filter((x) => x.id === "2026-12-12-8a102");
  eq(same.length, 1, "one route");
  eq([same[0].grade, same[0].result], ["6b", "redpoint"], "day file wins");
});
await test("I23", "an 8a.nu day file and a TopLogger day file of one date give the TopLogger routes and no 8a.nu route of it", () => {
  const r = run((d) => {
    const doc = dayDoc(d);
    const tl = JSON.parse(d.logged["2026-12-21-tl.txt"]);
    tl.date = "2026-12-20"; tl.rows.forEach((x) => { x.date = "2026-12-20"; });
    d.logged["2026-12-21-tl.txt"] = JSON.stringify(tl);
    setDay(d, doc);
    delete d.oldRoutes[OLD3];
  });
  eq(r.routes.filter((x) => x.date === "2026-12-20").map((x) => x.source), ["toplogger", "toplogger"], "sources of 2026-12-20");
});
await test("I24", "3 old-app day files give 3 days; ticks are the keys of done with the value true (through the old-app key mapping), and added, values and picks follow the file", () => {
  eq(base.days.today.map((x) => x.date), ["2026-12-13", "2026-12-15", "2026-12-16"], "dates");
  eq(Object.keys(base.days), ["captured", "today"], "top keys");
  const [d13, d15, d16] = base.days.today;
  for (const x of base.days.today) eq(Object.keys(x), ["date", "ticks", "added", "values", "notes", "picks"], `keys of ${x.date}`);
  eq(d13.ticks, ["climbing"], "ticks 13");
  eq(d15.ticks, ["climbing", "mobility-deep-squat", "balance-one-leg-while-brushing-teeth", "core-plank", "balance"], "ticks 15");
  eq(d15.added, ["balance-one-leg-while-brushing-teeth", "balance"], "added 15");
  eq(d15.picks, { balance: "balance-board-squat" }, "picks 15");
  eq(d15.values, { "mobility-deep-squat": { exercise: "deep-squat", values: [{ rep: 1, side: null, value: 10 }] }, "core-plank": { exercise: "plank", values: [{ rep: 1, side: null, value: 30 }] } }, "values 15");
  eq([d16.ticks, d16.notes], [["core-plank", "fitness"], {}], "16");
});
await test("I25", "an old-app test with push-ups 13 on knees, dead-hang 22, slackline 5 and 10, null grip and plank, and the note 91.6kg gives 5 results and an empty note", () => {
  eq(base.measures, [{ date: "2026-12-14", note: "", results: [
    { id: "push-ups", side: null, value: 13, step: "knee-push-ups", unit: "reps" },
    { id: "dead-hang", side: null, value: 22, step: "dead-hang", unit: "seconds" },
    { id: "slackline-stand", side: "left", value: 5, step: "slackline-board-standing", unit: "seconds" },
    { id: "slackline-stand", side: "right", value: 10, step: "slackline-board-standing", unit: "seconds" },
    { id: "weight", side: null, value: 91.6, step: null, unit: "kg" }] }], "measures");
});
await test("I26", "a day file row with the result null takes the result of the old-app route: attempt, and RP gives redpoint", () => {
  eq(byId(base.routes, ID3).result, "attempt", "attempt");
  const rp = run((d) => { const o = obj(d.oldRoutes, OLD3); o.result = "RP"; put(d.oldRoutes, OLD3, o); });
  eq(byId(rp.routes, ID3).result, "redpoint", "RP");
  const lower = run((d) => { const o = obj(d.oldRoutes, OLD3); o.result = "os"; put(d.oldRoutes, OLD3, o); });
  eq(byId(lower.routes, ID3).result, "onsight", "os without case");
  const bad = run((d) => { const o = obj(d.oldRoutes, OLD3); o.result = "sent"; put(d.oldRoutes, OLD3, o); });
  stops(bad, "unknown result code");
});
await test("I27", "the result of the day file row beats the old-app route; the old-app route beats given-results.json", () => {
  const row = run((d) => { const doc = dayDoc(d); doc.rows[2].result = "redpoint"; setDay(d, doc); });
  eq(byId(row.routes, ID3).result, "redpoint", "row result");
  const given = run((d) => { d.given[ID3] = "onsight"; });
  eq(byId(given.routes, ID3).result, "attempt", "old-app route before given result");
  const only = run((d) => { d.given[ID3] = "onsight"; delete d.oldRoutes[OLD3]; });
  eq(byId(only.routes, ID3).result, "onsight", "given result");
});
await test("I28", "a null day file row of a top-rope route after an earlier send is a redpoint (repeat rule); without an earlier send it is null", () => {
  eq(byId(base.routes, ID2).result, "redpoint", "repeat rule");
  const none = run((d) => { const doc = dayDoc(d); doc.rows[1].extra.zlaggable_id = 777; setDay(d, doc); delete d.oldRoutes[OLD3]; });
  eq([byId(none.routes, ID2).result, byId(none.routes, ID3).result], [null, null], "no earlier send");
  const lead = run((d) => { const doc = dayDoc(d); doc.rows[1].rope = "lead"; setDay(d, doc); });
  eq(byId(lead.routes, ID2).result, null, "a lead row has no repeat rule");
});
await test("I29", "the old-app fields exercise, kind warmup, project and single_try are no keys; kind is the kind of the day file row; the comment of the day file row wins", () => {
  const x = byId(base.routes, ID3);
  for (const k of ["exercise", "single_try", "project", "ascentId", "colour_raw", "wall_raw", "updated"]) if (k in x) throw new Error(`the route has ${k}`);
  eq([x.kind, x.comment, x.extra.project], ["route", "Warmup: free", false], "kind, comment, project");
});
await test("I36", "the given results of the climber give the results of the day file rows", () => {
  const r = run((d) => {
    const mk = (date, id, grade, name) => ({ ...dayDoc(d).rows[0], date, source_id: id, grade, name, result: null, comment: null, repeat: false, extra: { ...dayDoc(d).rows[0].extra, zlaggable_id: null } });
    const doc = (date, rows) => JSON.stringify({ source: "8a.nu", date, rows });
    d.logged["2026-12-15-8a.txt"] = doc("2026-12-15", [mk("2026-12-15", "9187933", "5a", "A"), mk("2026-12-15", "9187931", "5b", "B")]);
    d.logged["2026-12-19-8a.txt"] = doc("2026-12-19", [mk("2026-12-19", "9193678", "6c+", "C")]);
    d.given = { "2026-12-15-8a9187933": "onsight", "2026-12-15-8a9187931": "onsight", "2026-12-19-8a9193678": "attempt" };
  });
  eq(["2026-12-15-8a9187933", "2026-12-15-8a9187931", "2026-12-19-8a9193678"].map((id) => byId(r.routes, id)?.result), ["onsight", "onsight", "attempt"], "given results");
  const bad = run((d) => { d.given["2026-12-20-8a9200001"] = "sent"; });
  stops(bad, "unknown given result");
});
await test("I37", "a file in logged holds one day document, whatever its name; two documents, text after it, a wrong shape or two files of one source and date stop the script", () => {
  const renamed = run((d) => { d.logged["notes-of-sunday.txt"] = d.logged[DAY8]; delete d.logged[DAY8]; });
  eq(renamed.routes.filter((x) => x.date === "2026-12-20").length, 3, "the name is not read");
  stops(run((d) => { d.logged[DAY8] = `${d.logged[DAY8]}\n${d.logged[DAY8]}`; }), "two documents");
  stops(run((d) => { d.logged[DAY8] = `${d.logged[DAY8]}\nsome text`; }), "text after the document");
  stops(run((d) => { d.logged[DAY8] = JSON.stringify({ source: "8a.nu", date: "2026-12-20" }); }), "no rows");
  stops(run((d) => { d.logged[DAY8] = JSON.stringify([1, 2]); }), "not an object");
  stops(run((d) => { d.logged["copy.txt"] = d.logged[DAY8]; }), "two files of one source and date");
});
await test("I38", "the drills of a route come from the comment of the day file row; the old-app drills are not read", () => {
  eq([byId(base.routes, ID1).drills, byId(base.routes, ID1).tags], [["DRILL-001", "DRILL-004"], { lead_confidence: 3 }], "warm-up with a tag");
  eq(byId(base.routes, ID3).drills, [], "Warmup: free, while the old-app route holds DRILL-004");
  const ex = run((d) => { const doc = dayDoc(d); doc.rows[1].comment = "Ex: silent, free\nFFL:4"; setDay(d, doc); });
  eq([byId(ex.routes, ID2).drills, byId(ex.routes, ID2).tags], [["DRILL-001"], { fall_fear: 4 }], "Ex: and a tag");
  const odd = run((d) => { const doc = dayDoc(d); doc.rows[1].comment = "Warmup: fast, silent\nCL:9\nZZ:1"; setDay(d, doc); });
  eq([byId(odd.routes, ID2).drills, byId(odd.routes, ID2).tags], [["DRILL-001"], {}], "unmapped part, value out of range, unknown code");
  if (!/UNMAPPED exercise: .*fast/.test(odd.r.stdout) || !/UNMAPPED comment tag: .*CL:9/.test(odd.r.stdout)) throw new Error(`no lines: ${odd.r.stdout}`);
});
await test("I39", "an old-app route with an ascent id that no day file or log holds stops the script with nothing written", () => {
  const r = run((d) => { const o = obj(d.oldRoutes, OLD3); o.ascentId = 9999999; put(d.oldRoutes, "2026-12-20-8a9999999.json", o); });
  stops(r, "unknown ascent id");
  if (!/9999999/.test(r.r.stderr)) throw new Error(`the message does not name the id: ${r.r.stderr}`);
});
await test("I30", "a training note becomes one manual note: the id <date>-app-1, the nine fields, the tags and routes of the file", () => {
  eq(base.notes, [{ id: "2026-12-13-app-1", date: "2026-12-13", text: "Observatie: test", tags: ["DRILL-001", "FOOT-001"], routes: ["2026-12-13-8a103", "2026-12-13-8a104"], created: "2026-12-13T19:22:14.083Z", skill: null, origin: "app", chips: [] }], "notes");
  eq(Object.keys(base.notes[0]), NOTE_KEYS, "keys");
  const two = run((d) => {
    const n = obj(d.training, "2026-12-13-abc123.json");
    put(d.training, "2026-12-13-zzz.json", { ...n, created: "2026-12-13T08:00:00.000Z", text: "earlier" });
  });
  eq(two.notes.map((n) => [n.id, n.text]), [["2026-12-13-app-1", "earlier"], ["2026-12-13-app-2", "Observatie: test"]], "ids by created");
});
await test("I31", "a note with a tag that is not in the training catalog, or a route that the seed lacks, stops the script with nothing written", () => {
  stops(run((d) => { const n = obj(d.training, "2026-12-13-abc123.json"); n.tags = ["NOPE-999"]; put(d.training, "2026-12-13-abc123.json", n); }), "unknown tag");
  stops(run((d) => { const n = obj(d.training, "2026-12-13-abc123.json"); n.routes = ["2026-12-13-8a999"]; put(d.training, "2026-12-13-abc123.json", n); }), "unknown route");
  stops(run((d) => { const n = obj(d.training, "2026-12-13-abc123.json"); n.routes = ["2026-12-14-8a106"]; put(d.training, "2026-12-13-abc123.json", n); }), "a route of another date");
});
await test("I32", "a failing step writes none of the five files", () => {
  const r = run((d) => { d.a8.rows[0].gym_id = "unknown-crag"; });
  stops(r, "gym");
  const late = run((d) => { const n = obj(d.training, "2026-12-13-abc123.json"); n.tags = ["NOPE-999"]; put(d.training, "2026-12-13-abc123.json", n); });
  eq(wrote(late), [], "no file after a failure in the last step");
});
await test("I35", "the sessions come from oldapp/sessions: 4 files give 4 session records", () => {
  eq(base.sessions.length, 4, "sessions");
  const three = run((d) => { delete d.folders["oldapp/sessions"]["2026-12-19.json"]; });
  eq(three.sessions.length, 3, "3 files, 3 records");
});

// The real inputs of data/import. The literals are the hand-written seed files that the import replaces (days and measures).
const OLD_DAYS = [
  { date: "2026-12-13", ticks: ["climbing"], added: [], values: {}, notes: {}, picks: {} },
  { date: "2026-12-15", ticks: ["climbing", "mobility-deep-squat", "balance-one-leg-while-brushing-teeth", "core-plank", "balance"], added: ["balance-one-leg-while-brushing-teeth", "balance"], values: { "mobility-deep-squat": { exercise: "deep-squat", values: [{ rep: 1, side: null, value: 10 }] }, "core-plank": { exercise: "plank", values: [{ rep: 1, side: null, value: 30 }] } }, notes: {}, picks: { balance: "balance-board-squat" } },
  { date: "2026-12-16", ticks: ["core-plank", "fitness"], added: [], values: { "core-plank": { exercise: "plank", values: [{ rep: 1, side: null, value: 30 }] } }, notes: {}, picks: {} },
  { date: "2026-12-17", ticks: ["climbing", "balance-one-leg-while-brushing-teeth", "core-plank"], added: ["balance-one-leg-while-brushing-teeth"], values: { "core-plank": { exercise: "plank", values: [{ rep: 1, side: null, value: 30 }] } }, notes: {}, picks: {} },
  { date: "2026-12-18", ticks: ["core-plank"], added: [], values: { "core-plank": { exercise: "plank", values: [{ rep: 1, side: null, value: 30 }] } }, notes: {}, picks: {} },
];
const real = join(mkdtempSync(join(tmpdir(), "import-real-")), "out");
scratch.push(join(real, ".."));
const realRun = spawnSync("node", ["scripts/import-history.mjs", "--out", real], { cwd: app, encoding: "utf8" });
const realRoutes = existsSync(join(real, "routes.json")) ? json(join(real, "routes.json")) : [];

// The files of `committed` that differ from `fresh`; a missing file counts as different.
const stale = (committed, fresh) => SEED_FILES.filter((f) => !existsSync(join(committed, f)) || readFileSync(join(committed, f), "utf8") !== readFileSync(join(fresh, f), "utf8"));

await test("I24", "the five days of the export give the days of the hand-written seed", () => {
  if (realRun.status !== 0) throw new Error(`the real inputs fail: ${realRun.stderr}`);
  const days = json(join(real, "track_daily.json"));
  eq(days.today, OLD_DAYS, "days");
});
await test("I25", "the real test of 2026-12-14 gives the five results of the hand-written seed and an empty note", () => {
  eq(json(join(real, "measures.json")), json(join(repo, "data/seed/track/measures.json")).map((m) => ({ ...m })), "measures equal the committed file");
  const m = json(join(real, "measures.json"));
  eq([m.length, m[0].date, m[0].note, m[0].results.length, m[0].results[4]], [1, "2026-12-14", "", 5, { id: "weight", side: null, value: 91.6, step: null, unit: "kg" }], "measure");
});
await test("I26", "no route of 13 to 19 Dec has the result null: the 24 rows of 8a.nu are in the seed, the 7 without a result got theirs", () => {
  const rows = realRoutes.filter((x) => x.source === "8a.nu" && x.date >= "2026-12-13" && x.date <= "2026-12-19");
  eq(rows.length, 24, "24 rows");
  eq(rows.filter((x) => x.result === null).map((x) => x.id), [], "results");
  eq(["2026-12-13-8a9182624", "2026-12-13-8a9182621", "2026-12-13-8a9182612", "2026-12-13-8a9182610"].map((id) => byId(realRoutes, id).result), ["attempt", "attempt", "attempt", "attempt"], "13 Dec");
  eq(["2026-12-15-8a9187933", "2026-12-15-8a9187931", "2026-12-19-8a9193678"].map((id) => byId(realRoutes, id).result), ["onsight", "onsight", "attempt"], "given results");
});
await test("I21", "the TopLogger day of 2026-12-11 gives Series L 5c and Series k 5c", () => {
  const tl = realRoutes.filter((x) => x.source === "toplogger" && x.date === "2026-12-11");
  eq(tl.length, 5, "5 climbs");
  eq([tl.find((x) => x.name === "Series L").grade, tl.find((x) => x.name === "Series k").grade], ["5c", "5c"], "grades");
});
await test("I38", "the warm-ups of 2026-12-13 have the drills of the v1 mapping", () => {
  eq(["2026-12-13-8a9182040", "2026-12-13-8a9182041", "2026-12-13-8a9182043"].map((id) => byId(realRoutes, id).drills), [["DRILL-001", "DRILL-004"], ["DRILL-001", "DRILL-004"], []], "drills");
  eq(byId(realRoutes, "2026-12-17-8a9191321").tags, { lead_confidence: 3, fall_fear: 4 }, "tags");
});
await test("I40", "the real inputs have no UNMAPPED exercise; the warm-ups and exercises of 15 to 19 Dec have their drills", () => {
  if (/UNMAPPED/.test(realRun.stdout)) throw new Error(`UNMAPPED line: ${realRun.stdout}`);
  eq(["2026-12-15-8a9187929", "2026-12-15-8a9187930", "2026-12-17-8a9191181", "2026-12-17-8a9191182", "2026-12-17-8a9191183", "2026-12-19-8a9193462", "2026-12-19-8a9193463", "2026-12-19-8a9193465"].map((id) => byId(realRoutes, id).drills),
    [[], ["DRILL-001"], ["DRILL-007"], ["DRILL-008"], [], ["DRILL-006"], ["DRILL-006"], ["DRILL-009"]], "drills");
});
await test("I30", "the one training note of the export is the manual note 2026-12-13-app-1", () => {
  const notes = json(join(real, "notes.json"));
  eq(notes.length, 1, "one note");
  eq([notes[0].id, notes[0].origin, notes[0].skill, notes[0].chips, notes[0].tags, notes[0].routes], ["2026-12-13-app-1", "app", null, [], ["DRILL-001", "FOOT-001"], ["2026-12-13-8a9182040", "2026-12-13-8a9182041"]], "note");
});
await test("I35", "the real sessions folder holds 4 files and the seed holds 4 sessions; the v1 folder holds none", () => {
  eq(readdirSync(join(repo, "data/import/oldapp/sessions")).length, 4, "files");
  eq(json(join(real, "sessions.json")).map((s) => s.date), ["2026-12-13", "2026-12-14", "2026-12-17", "2026-12-19"], "sessions");
  if (existsSync(join(repo, "data/import/v1/sessions"))) throw new Error("data/import/v1/sessions still exists");
});
await test("I32", "a second run on the real inputs gives the same bytes in the five files", () => {
  const again = join(real, "..", "again");
  const r = spawnSync("node", ["scripts/import-history.mjs", "--out", again], { cwd: app, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  eq(stale(real, again), [], "files that differ");
});
await test("I33", "each committed seed file equals the script output on the committed inputs; a stale file is named", () => {
  const names = stale(join(repo, "data/seed/track"), real);
  if (names.length) throw new Error(`stale seed file(s) ${names.join(", ")}: run node scripts/import-history.mjs`);
  const copy = join(real, "..", "staled");
  cpSync(real, copy, { recursive: true });
  writeFileSync(join(copy, "notes.json"), "[]\n");
  eq(stale(copy, real), ["notes.json"], "the comparison names the changed file");
});
await test("I33", "the committed route seed holds the v1 history and the day files: counts", () => {
  const tlDates = new Set(realRoutes.filter((x) => x.source === "toplogger").map((x) => x.date));
  eq(tlDates.has("2026-12-11"), true, "TopLogger date");
  eq(realRoutes.filter((x) => x.source === "8a.nu" && tlDates.has(x.date)).length, 0, "no 8a.nu row on a TopLogger date");
  eq(new Set(realRoutes.map((x) => x.id)).size, realRoutes.length, "unique ids");
});

for (const d of scratch) rmSync(d, { recursive: true, force: true });
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
