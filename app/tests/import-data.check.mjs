// I1 to I15, I33, I38, I40 to I44 and I46 to I48 and I51 of scenarios/import.md: the import script turns the raw history files of data/import into
// data/seed/track/routes-history.json. Runs the script on the small fixture files of tests/fixtures/import (a copy per case, changed where a
// case needs it) and on the real inputs. No emulator, no browser.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const app = new URL("..", import.meta.url).pathname;
const repo = join(app, "..");
const fixture = join(app, "tests/fixtures/import");
const KEYS = ["id", "date", "source", "source_id", "kind", "grade", "rope", "result", "repeat", "tries", "name", "wall", "colour", "colour2", "comment", "gym", "gym_slug", "extra", "wall_chip", "colour_chip", "colour2_chip", "drills", "tags"];
const HISTORY = "routes-history.json";
const CUT = "2026-12-12";
const HAR = "raw/2026-12-16-ascents.har.json";
const TL = "raw/2026-12-13-all.json";

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const scratch = [];

// Copy the fixture, let `change` edit its parsed files, run the script into a new output folder.
// d.pages: the pages of the HAR, d.ascents: every ascent of those pages, d.tl: the TopLogger file, d.csv: the classify text,
// d.map8, d.mapTl, d.mapEx, d.mapTags: the mapping files, d.files: other files of the input folder, name -> text (null deletes).
function run(change = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), "import-check-"));
  scratch.push(dir);
  const inDir = join(dir, "in");
  const out = join(dir, "out");
  cpSync(fixture, inDir, { recursive: true });
  const har = json(join(inDir, HAR));
  const pages = har.log.entries.filter((e) => e.response.content?.text && e.request.url.includes("/ascents?")).map((e) => ({ entry: e, doc: JSON.parse(e.response.content.text) }));
  const d = {
    har, pages, ascents: pages.flatMap((p) => p.doc.ascents), tl: json(join(inDir, TL)), csv: readFileSync(join(inDir, "mapping/8a-classify.csv"), "utf8"),
    map8: json(join(inDir, "mapping/8a.json")), mapTl: json(join(inDir, "mapping/toplogger.json")), mapEx: json(join(inDir, "mapping/exercises.json")), mapTags: json(join(inDir, "mapping/comment-tags.json")), files: {},
  };
  change(d);
  for (const p of d.pages) p.entry.response.content.text = JSON.stringify(p.doc);
  writeFileSync(join(inDir, HAR), JSON.stringify(d.har, null, 1));
  writeFileSync(join(inDir, TL), JSON.stringify(d.tl, null, 1));
  writeFileSync(join(inDir, "mapping/8a-classify.csv"), d.csv);
  for (const [k, f] of [["map8", "8a.json"], ["mapTl", "toplogger.json"], ["mapEx", "exercises.json"], ["mapTags", "comment-tags.json"]]) writeFileSync(join(inDir, "mapping", f), JSON.stringify(d[k], null, 1));
  for (const [name, text] of Object.entries(d.files)) {
    if (text === null) rmSync(join(inDir, name), { force: true });
    else { mkdirSync(join(inDir, name, ".."), { recursive: true }); writeFileSync(join(inDir, name), text); }
  }
  const r = spawnSync("node", ["scripts/import-history.mjs", "--in", inDir, "--out", out], { cwd: app, encoding: "utf8" });
  return { r, out, inDir, routes: existsSync(join(out, HISTORY)) ? json(join(out, HISTORY)) : null };
}
const byId = (routes, id) => routes.find((x) => x.id === id);
const wrote = (r) => (existsSync(r.out) ? readdirSync(r.out) : []);
const stops = (r, what) => {
  if (r.r.status !== 1) throw new Error(`${what}: exit ${r.r.status}`);
  if (wrote(r).length) throw new Error(`${what}: the script wrote ${wrote(r)}`);
  if (!/stopped/i.test(r.r.stderr)) throw new Error(`${what}: no message: ${r.r.stderr}`);
};
const ascent = (d, id) => d.ascents.find((a) => a.ascentId === id);

const base = run();
if (base.r.status !== 0) throw new Error(`the script fails on the fixture: exit ${base.r.status}: ${base.r.stderr}${base.r.stdout}`);

await test("I1", "the script writes routes-history.json to the output folder and nothing else; the app has no import screen", () => {
  eq(readdirSync(base.out), [HISTORY], "files");
  const src = readdirSync(join(app, "src"), { recursive: true }).map(String);
  if (src.some((f) => /import/i.test(f))) throw new Error("the app source has an import module");
  const main = readFileSync(join(app, "src/main.ts"), "utf8");
  if (/import[-_ ]?(view|screen)/i.test(main)) throw new Error("main.ts wires an import screen");
});
await test("I2", "a second run on the same input writes the same bytes", () => {
  const again = run(() => {});
  if (readFileSync(join(base.out, HISTORY), "utf8") !== readFileSync(join(again.out, HISTORY), "utf8")) throw new Error(`${HISTORY} differs`);
});
await test("I3", "the picks os, fl, rp and att give onsight, flash, redpoint and attempt", () => {
  eq(["2026-12-11-8a9181041", "2026-12-11-8a102", "2026-12-11-8a107", "2026-12-11-8a104"].map((id) => byId(base.routes, id).result), ["onsight", "flash", "redpoint", "attempt"], "results");
});
await test("I4", "a pick wins after an earlier send; a row without a pick after an earlier send is a redpoint; an earlier attempt gives no redpoint", () => {
  eq(byId(base.routes, "2026-12-11-8a103").result, "redpoint", "pick rp after an earlier send (lead onsight of the same route)");
  eq(byId(base.routes, "2026-12-11-8a110").result, "redpoint", "no pick, earlier send of route 1");
  const picked = run((d) => { d.csv = d.csv.replace("2026-12-11;6a;;;103;rp;repeat", "2026-12-11;6a;;;103;att;"); });
  eq(byId(picked.routes, "2026-12-11-8a103").result, "attempt", "pick att keeps the pick after an earlier send");
  eq(byId(base.routes, "2026-12-11-8a106").result, "onsight", "pick os after an earlier attempt only");
  const attemptOnly = run((d) => { ascent(d, 100).type = "go"; d.csv = d.csv.replace("2026-12-11;6a;;;103;rp;repeat", "2026-12-11;6a;;;103;att;"); });
  eq(byId(attemptOnly.routes, "2026-12-11-8a110").result, null, "no pick, the earlier ascent is an attempt only");
  eq(byId(attemptOnly.routes, "2026-12-11-8a103").result, "attempt", "a pick still gives its result");
});
await test("I5", "a row without a pick has the result null", () => {
  eq(byId(base.routes, "2026-12-11-8a105").result, null, "no pick");
});
await test("I6", "an 8a.nu ascent 9181041 on 2026-12-11 has the id 2026-12-11-8a9181041, the source 8a.nu and the source_id 9181041", () => {
  const x = byId(base.routes, "2026-12-11-8a9181041");
  if (!x) throw new Error(`ids: ${base.routes.map((q) => q.id)}`);
  eq([x.source, x.source_id, x.date], ["8a.nu", "9181041", "2026-12-11"], "fields");
});
await test("I7", "a TopLogger climb on 2026-12-08 has the id 2026-12-08-tl<climb id>, the source toplogger and the climb id as source_id", () => {
  const x = byId(base.routes, "2026-12-08-tlds9wswe7vgetvzesia0xn");
  if (!x) throw new Error("no route");
  eq([x.source, x.source_id], ["toplogger", "ds9wswe7vgetvzesia0xn"], "fields");
});
await test("I8", "tries 0 becomes 1", () => {
  eq(byId(base.routes, "2026-12-11-8a9181041").tries, 1, "tries");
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
  eq(byId(base.routes, "2026-12-11-8a102").tries, 1, "tries");
});
await test("I11", "a route has the gym and the gym_slug of the mapping; a gym id that the mapping lacks stops the script with nothing written", () => {
  const a = byId(base.routes, "2026-12-11-8a102");
  eq([a.gym, a.gym_slug], ["IVY Climbing", "nl-ivy-climbing-sittard"], "8a.nu gym");
  const t = byId(base.routes, "2026-12-08-tlds9wswe7vgetvzesia0xn");
  eq([t.gym, t.gym_slug], ["Neoliet Heerlen", "nl-neoliet-heerlen"], "toplogger gym");
  for (const [what, change] of [
    ["an 8a.nu crag", (d) => { ascent(d, 100).cragSlug = "unknown-crag"; }],
    ["a TopLogger gym", (d) => { d.tl.days[0].routes[0].gymId = "unknown-gym"; }],
    ["a row from the cut on", (d) => { ascent(d, 115).cragSlug = "unknown-crag"; }],
  ]) {
    const r = run(change);
    stops(r, what);
    if (!/no gym/i.test(r.r.stderr)) throw new Error(`${what}: no gym message: ${r.r.stderr}`);
  }
});
await test("I12", "a known wall and colour give wall_chip and colour_chip; an unknown wall or colour gives null and a printed line", () => {
  const known = byId(base.routes, "2026-12-11-8a9181041");
  eq([known.wall_chip, known.colour_chip], ["1450", "yellow"], "known");
  const unknown = byId(base.routes, "2026-12-09-8a109");
  eq([unknown.wall_chip, unknown.colour_chip], [null, null], "unknown");
  if (!/UNMAPPED wall: .*9999/.test(base.r.stdout) || !/UNMAPPED colour: .*#123456/.test(base.r.stdout)) throw new Error(`no line: ${base.r.stdout}`);
  eq(byId(base.routes, "2026-12-08-tlds9wswe7vgetvzesia0xn").colour_chip, "mint", "toplogger colour");
});
await test("I13", "extra keeps project and zlaggable_id only", () => {
  eq(byId(base.routes, "2026-12-11-8a9181041").extra, { project: true, zlaggable_id: 2 }, "8a.nu extra");
  eq(byId(base.routes, "2026-12-08-tlds9wswe7vgetvzesia0xn").extra, { project: false, zlaggable_id: null }, "toplogger extra");
});
await test("I14", "repeat is true for a row with repeat true and for a classify row with a repeat cell", () => {
  const row = run((d) => { ascent(d, 105).repeat = true; });
  eq(byId(row.routes, "2026-12-11-8a105").repeat, true, "repeat of the raw row");
  eq(byId(base.routes, "2026-12-11-8a107").repeat, true, "classify repeat cell");
  eq(byId(base.routes, "2026-12-11-8a102").repeat, false, "no repeat");
});
await test("I15", "on a date in both sources the history holds the TopLogger rows and no 8a.nu row", () => {
  const day = base.routes.filter((x) => x.date === "2026-12-08");
  eq(day.map((x) => x.source), ["toplogger", "toplogger", "toplogger"], "sources of 2026-12-08");
  if (byId(base.routes, "2026-12-08-8a108")) throw new Error("the 8a.nu row of that date stays");
});
await test("I38", "the drills and tags of a route come from the comment: Warmup: and Ex: lists, the mapping of exercises, the tags of comment-tags", () => {
  eq([byId(base.routes, "2026-12-10-8a111").drills, byId(base.routes, "2026-12-10-8a111").tags], [["DRILL-001", "DRILL-004"], { lead_confidence: 3 }], "warm-up with a tag");
  eq([byId(base.routes, "2026-12-10-8a112").drills, byId(base.routes, "2026-12-10-8a112").tags], [["DRILL-001"], { fall_fear: 4 }], "Ex: and a tag");
  eq([byId(base.routes, "2026-12-10-8a113").drills, byId(base.routes, "2026-12-10-8a113").tags], [["DRILL-001"], {}], "unmapped part, value out of range, unknown code");
  if (!/UNMAPPED exercise: .*fast/.test(base.r.stdout) || !/UNMAPPED comment tag: .*CL:9/.test(base.r.stdout)) throw new Error(`no lines: ${base.r.stdout}`);
  const free = run((d) => { ascent(d, 111).comment = "Warmup: free"; });
  eq(byId(free.routes, "2026-12-10-8a111").drills, [], "Warmup: free");
  eq(byId(base.routes, "2026-12-11-8a102").drills, [], "no comment");
});
await test("I41", "the rows follow the normalize rules of v1: result, rope, grade, name, colours, comment and the kind of a TopLogger boulder", () => {
  const lead = byId(base.routes, "2026-12-10-8a111");
  eq([lead.rope, lead.result, lead.name, lead.comment], ["lead", "attempt", "Named route", "Warmup: silent feet, watch feet\nCL:3"], "type go: an unfinished lead climb is an attempt, the comment is trimmed");
  eq([byId(base.routes, "2026-12-10-8a112").result, byId(base.routes, "2026-12-10-8a113").result, byId(base.routes, "2026-12-09-8a109").result], ["flash", "onsight", "redpoint"], "types f, os and rp");
  eq(byId(base.routes, "2026-12-09-8a109").name, null, "the route name equals the gym name");
  eq(byId(base.routes, "2026-12-09-8a109").grade, "6a+", "grade in lower case");
  const proj = run((d) => { const a = ascent(d, 113); a.project = true; });
  eq(byId(proj.routes, "2026-12-10-8a113").result, "attempt", "a project is an attempt");
  eq(byId(base.routes, "2026-12-10-8a112").colour2_chip, "white", "colour2");
  const b = byId(base.routes, "2026-12-08-tlzzboulder");
  eq([b.kind, b.rope, b.result, b.grade, b.wall], ["boulder", null, "onsight", "5c", "Croco"], "boulder");
  const l = byId(base.routes, "2026-12-08-tlzz9attempt");
  eq([l.rope, l.result], ["lead", "attempt"], "TopLogger lead climb");
});
await test("I42", "the history holds the rows dated before 2026-12-12; a row of that date or later is not in the file", () => {
  eq(base.routes.filter((x) => x.date >= CUT).length, 0, "rows from the cut on");
  if (!base.routes.some((x) => x.date === "2026-12-11")) throw new Error("no row of 2026-12-11");
  if (byId(base.routes, "2026-12-12-8a114") || byId(base.routes, "2026-12-15-8a115") || byId(base.routes, "2026-12-14-tlzzlate")) throw new Error("a row from the cut on is in the file");
  eq(base.routes.map((x) => x.date), [...base.routes.map((x) => x.date)].sort().reverse(), "newest date first");
});
await test("I43", "an ascent id that two pages hold counts once; a later raw file replaces an earlier one", () => {
  eq(base.routes.filter((x) => x.source_id === "104").length, 1, "104 once");
  const r = run((d) => {
    const second = JSON.parse(JSON.stringify(d.har));
    const a = JSON.parse(second.log.entries[0].response.content.text);
    a.ascents = a.ascents.filter((x) => x.ascentId === 100).map((x) => ({ ...x, difficulty: "7A" }));
    second.log.entries = [{ ...second.log.entries[0], response: { status: 200, content: { text: JSON.stringify(a) } } }];
    d.files["raw/2026-12-17-ascents.har.json"] = JSON.stringify(second);
  });
  eq(byId(r.routes, "2026-12-10-8a100").grade, "7a", "the later file wins");
});
await test("I44", "a missing raw folder or file, a file of the wrong shape or a row with a grade that the rules refuse stops the script with nothing written", () => {
  stops(run((d) => { d.files[HAR] = null; }), "no HAR");
  stops(run((d) => { d.files[TL] = null; }), "no TopLogger file");
  stops(run((d) => { d.files[HAR] = JSON.stringify({ log: {} }); }), "HAR without entries");
  stops(run((d) => { d.files[HAR] = "not json"; }), "HAR is no JSON");
  stops(run((d) => { d.files[TL] = JSON.stringify({ source: "toplogger" }); }), "TopLogger without days");
  const grade = run((d) => { ascent(d, 100).difficulty = "9z"; });
  stops(grade, "a grade");
  if (!/2026-12-10-8a100/.test(grade.r.stderr)) throw new Error(`the message does not name the route: ${grade.r.stderr}`);
  const exec = run((d) => { d.files["mapping/8a-classify.csv"] = "date;grade\n"; });
  stops(exec, "classify header");
});

// The real inputs of data/import.
const real = join(mkdtempSync(join(tmpdir(), "import-real-")), "out");
scratch.push(join(real, ".."));
const realRun = spawnSync("node", ["scripts/import-history.mjs", "--out", real], { cwd: app, encoding: "utf8" });
const realRoutes = existsSync(join(real, HISTORY)) ? json(join(real, HISTORY)) : [];
const snapshot = json(join(repo, "data/seed/track/routes.json"));

await test("I2", "a second run on the real inputs gives the same bytes", () => {
  if (realRun.status !== 0) throw new Error(`the real inputs fail: ${realRun.stderr}`);
  const again = join(real, "..", "again");
  const r = spawnSync("node", ["scripts/import-history.mjs", "--out", again], { cwd: app, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  if (readFileSync(join(real, HISTORY), "utf8") !== readFileSync(join(again, HISTORY), "utf8")) throw new Error("the runs differ");
  eq(readdirSync(real), [HISTORY], "files");
});
await test("I15", "the real history has unique ids and no 8a.nu row on a date that TopLogger holds", () => {
  const tlDates = new Set(realRoutes.filter((x) => x.source === "toplogger").map((x) => x.date));
  eq(tlDates.has("2026-12-11"), true, "TopLogger date");
  eq(realRoutes.filter((x) => x.source === "8a.nu" && tlDates.has(x.date)).length, 0, "no 8a.nu row on a TopLogger date");
  eq(new Set(realRoutes.map((x) => x.id)).size, realRoutes.length, "unique ids");
  eq(realRoutes.filter((x) => x.date >= CUT).length, 0, "no row from the cut on");
});
await test("I33", "the committed routes-history.json equals the script output on the committed inputs; a stale file is named", () => {
  const committed = join(repo, "data/seed/track", HISTORY);
  if (!existsSync(committed) || readFileSync(committed, "utf8") !== readFileSync(join(real, HISTORY), "utf8")) throw new Error(`stale seed file ${HISTORY}: run node scripts/import-history.mjs`);
  const copy = join(real, "..", "staled");
  mkdirSync(copy, { recursive: true });
  writeFileSync(join(copy, HISTORY), "[]\n");
  if (readFileSync(join(copy, HISTORY), "utf8") === readFileSync(join(real, HISTORY), "utf8")) throw new Error("the comparison does not see a changed file");
});
await test("I40", "the real inputs have no UNMAPPED exercise; the exercise names of the warm-ups map to their drills", () => {
  if (realRun.status !== 0) throw new Error(`the real inputs fail: ${realRun.stderr}`);
  if (/UNMAPPED/.test(realRun.stdout)) throw new Error(`UNMAPPED line: ${realRun.stdout}`);
  eq(["2026-12-15-8a9187929", "2026-12-15-8a9187930", "2026-12-17-8a9191181", "2026-12-17-8a9191182", "2026-12-17-8a9191183", "2026-12-19-8a9193462", "2026-12-19-8a9193463", "2026-12-19-8a9193465"].map((id) => byId(snapshot, id).drills),
    [[], ["DRILL-001"], ["DRILL-007"], ["DRILL-008"], [], ["DRILL-006"], ["DRILL-006"], ["DRILL-009"]], "drills of the snapshot routes");
});
await test("I47", "the raw files hold no header, cookie, token or e-mail address; the 8a.nu user id is <user>", () => {
  const forbidden = [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/i, /bearer\s+[A-Za-z0-9._~+/=-]{20,}/i, /set-cookie|cookie\s*:|authorization|\btoken\b/i, /[\w.+-]+@[\w-]+\.[\w.-]+/];
  const files = readdirSync(join(repo, "data/import/raw"));
  eq(files.length, 2, "two raw files");
  for (const f of files) {
    const text = readFileSync(join(repo, "data/import/raw", f), "utf8");
    for (const re of forbidden) if (re.test(text)) throw new Error(`${f} matches ${re}`);
    if (f.endsWith(".har.json")) {
      eq([...new Set([...text.matchAll(/\/users\/([^/?#"]+)\/ascents\?/g)].map((m) => m[1]))], ["<user>"], "user id in the urls");
      for (const e of json(join(repo, "data/import/raw", f)).log.entries) eq(Object.keys(e.request).sort(), ["method", "url"], "request keys");
      for (const e of json(join(repo, "data/import/raw", f)).log.entries) eq(Object.keys(e.response).sort(), ["content", "status"], "response keys");
    }
  }
});
await test("I46", "data/import holds only raw and mapping; the day files are samples; no old-app export, given results or v1 folder is in data", () => {
  eq(readdirSync(join(repo, "data/import")).sort(), ["mapping", "raw"], "data/import");
  eq(readdirSync(join(repo, "data/import/mapping")).sort(), ["8a-classify.csv", "8a.json", "comment-tags.json", "exercises.json", "toplogger.json"], "mapping");
  eq(readdirSync(join(repo, "data/samples/logged")).length, 5, "day files");
  for (const p of ["data/import/oldapp", "data/import/v1", "data/import/given-results.json", "data/import/logged"]) if (existsSync(join(repo, p))) throw new Error(`${p} still exists`);
});
await test("I51", "the chat-maintained files are data/maintained/basecamp.json and plan.json; no live script, source, test, spec or scenario names the old folders", () => {
  for (const f of ["basecamp.json", "plan.json"]) if (!existsSync(join(repo, "data/maintained", f))) throw new Error(`data/maintained/${f} is missing`);
  for (const d of ["basecamp", "plan"]) if (existsSync(join(repo, "data", d))) throw new Error(`data/${d} still exists`);
  // The old names are built from parts, so this file does not name them itself.
  const old = new RegExp([`${"da"}ta/(basecamp|plan)\\b`, "\\b(basecamp|plan)/(basecamp|plan)\\.json", "\\}(basecamp|plan)/", "ROOT \\+ \"(basecamp|plan)/"].join("|"));
  const files = [];
  const walk = (d) => {
    for (const e of readdirSync(join(repo, d), { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules" && p !== "app/tests/fixtures/import") walk(p); } else if (/\.(mjs|ts|md|html|json|css)$/.test(e.name)) files.push(p);
    }
  };
  for (const d of ["app/scripts", "app/src", "app/tests", "concept", "scenarios"]) walk(d);
  files.push("README.md", "architecture.md", "AGENTS.md");
  const hits = files.filter((f) => f !== "concept/decisions.md" && f !== "app/tests/import-data.check.mjs" && old.test(readFileSync(join(repo, f), "utf8")));
  eq(hits, [], "files that name an old data folder");
});
await test("I48", "the snapshot holds only records from 2026-12-12 on: routes, sessions, days, measures and notes", () => {
  const seed = (f) => json(join(repo, "data/seed/track", f));
  eq(snapshot.filter((x) => x.date < CUT).length, 0, "routes before the cut");
  eq(seed("sessions.json").filter((x) => x.date < CUT).length, 0, "sessions before the cut");
  eq(seed("track_daily.json").today.filter((x) => x.date < CUT).length, 0, "days before the cut");
  eq(seed("measures.json").filter((x) => x.date < CUT).length, 0, "measures before the cut");
  eq(seed("notes.json").filter((x) => x.date < CUT).length, 0, "notes before the cut");
  const ids = new Set(snapshot.map((x) => x.id));
  eq(realRoutes.filter((x) => ids.has(x.id)).length, 0, "an id in both route files");
});

for (const d of scratch) rmSync(d, { recursive: true, force: true });
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
