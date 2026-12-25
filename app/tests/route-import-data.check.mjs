// Drives I54 to I61, I63 and I71, I76 (scenarios/import.md, Day import): the pure rules of the day import (src/route-import.ts), on the small fixture
// files of tests/fixtures/route-import (a mapping and a day file of each source). No browser, no emulator. The real mapping files pass
// only the parity check (I63), as the structure check of P1 allows.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const app = new URL("..", import.meta.url).pathname;
const repo = join(app, "..");
const fx = (n) => JSON.parse(readFileSync(join(app, "tests/fixtures/route-import", n), "utf8"));
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "route-import-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "r"), emptyOutDir: true, minify: false, lib: { entry: join(app, "src/route-import.ts"), formats: ["es"], fileName: "r" } } });
const R = await import(pathToFileURL(join(out, "r", "r.js")).href);

const maps = fx("maps.json");
const d8 = fx("8a-day.json");
const dTl = fx("toplogger-day.json");
const day = (v) => R.readDay(JSON.stringify(v)).day;
const rows8 = (stored = []) => R.importRows(day(d8), maps, stored);
const rowsTl = (stored = []) => R.importRows(day(dTl), maps, stored);
const byId = (rows, id) => rows.find((r) => r.id === id);
const KEYS = ["id", "date", "source", "source_id", "kind", "grade", "rope", "result", "repeat", "name", "wall", "colour", "colour2", "comment", "gym", "gym_slug", "extra", "wall_chip", "colour_chip", "colour2_chip", "drills", "tags"];

await test("I54", "Read accepts day data of both sources and refuses the rest with one line each", () => {
  eq(R.readDay(JSON.stringify(d8)).day.source, "8a.nu", "8a.nu");
  eq(R.readDay(JSON.stringify(dTl)).day.rows.filter((r) => r.kind === "boulder").length, 1, "TopLogger boulders");
  const NOT = "This is not day data of 8a.nu or TopLogger. Copy it again with the bookmarklet.";
  eq(R.NOT_DAY, NOT, "the line");
  for (const bad of ["", "not json", "[]", "{}", JSON.stringify({ ...d8, source: "other" }), JSON.stringify({ ...d8, date: "2026-02-30" }), JSON.stringify({ ...d8, date: "22-12-2026" }), JSON.stringify({ ...d8, rows: "x" }),
    JSON.stringify({ source: "toplogger", before: "2026-12-22", days: [] }), JSON.stringify({ ...d8, routes: d8.rows, rows: undefined }), JSON.stringify({ ...d8, rows: [1] }), JSON.stringify({ ...d8, rows: [{ ...d8.rows[0], source_id: null }] }),
    JSON.stringify({ ...d8, rows: [{ ...d8.rows[0], kind: "boulder" }] }), JSON.stringify({ ...dTl, rows: [{ ...dTl.rows[0], kind: "wall" }] })]) eq(R.readDay(bad), { error: NOT }, `bad ${bad.slice(0, 30)}`);
  eq(R.readDay(JSON.stringify({ ...d8, rows: [] })), { error: "No routes for 2026-12-22." }, "no routes");
  eq(R.readDay(JSON.stringify({ ...dTl, rows: [] })), { error: "No routes for 2026-12-22." }, "no routes, TopLogger");
  eq(R.readDay(JSON.stringify({ ...dTl, rows: dTl.rows.filter((r) => r.kind === "boulder") })).day.rows.length, 1, "a day with boulders only reads");
});

await test("I78", "a day file with a row of more than 1 try is refused as a whole, with one line that names the climb; tries 0, 1 and null pass; the import ignores the value", () => {
  const bump = (d, i, tries) => JSON.stringify({ ...d, rows: d.rows.map((r, k) => (k === i ? { ...r, tries } : r)) });
  eq(R.readDay(bump(dTl, 0, 2)), { error: "Climb tla has 2 tries. Log each go as its own route. Nothing is imported." }, "TopLogger");
  eq(R.readDay(bump(d8, 0, 3)).error, `${d8.rows[0].name ?? `${d8.rows[0].grade} (${d8.rows[0].source_id})`} has 3 tries. Log each go as its own route. Nothing is imported.`, "8a.nu (director default)");
  for (const t of [0, 1, null, undefined, "2"]) eq("day" in R.readDay(bump(dTl, 0, t)), true, `tries ${JSON.stringify(t)} passes`);
  eq(R.importRows(day(d8), maps, []).every((r) => !("tries" in r.record)), true, "no row keeps tries");
});

await test("I80", "a day file with two rows of the same source_id is refused as a whole, with one line that names the id", () => {
  const dup = (d, i, j) => JSON.stringify({ ...d, rows: d.rows.map((r, k) => (k === j ? { ...r, source_id: d.rows[i].source_id } : r)) });
  eq(R.readDay(dup(dTl, 0, 1)), { error: `Climb ${dTl.rows[0].source_id} is in the file twice. Nothing is imported.` }, "TopLogger");
  eq(R.readDay(dup(d8, 0, 2)), { error: `Ascent ${d8.rows[0].source_id} is in the file twice. Nothing is imported.` }, "8a.nu");
  eq(R.readDay(JSON.stringify({ ...d8, rows: d8.rows.map((r, k) => (k === 1 ? { ...r, source_id: String(d8.rows[0].source_id) } : r)) })).error, `Ascent ${d8.rows[0].source_id} is in the file twice. Nothing is imported.`, "a number and its text are the same id");
  eq("day" in R.readDay(JSON.stringify(d8)) && "day" in R.readDay(JSON.stringify(dTl)), true, "distinct ids pass");
});

await test("I55", "an old day file that says result attempt imports as go, for both sources", () => {
  const old = (d) => ({ ...d, rows: d.rows.map((r) => (r.result === "go" ? { ...r, result: "attempt" } : r)) });
  eq(R.importRows(day(old(d8)), maps, []).map((r) => r.result), R.importRows(day(d8), maps, []).map((r) => r.result), "8a.nu");
  eq(R.importRows(day(old(dTl)), maps, []).map((r) => r.result), R.importRows(day(dTl), maps, []).map((r) => r.result), "TopLogger");
  eq(R.importRows(day(old(d8)), maps, []).some((r) => r.result === "go"), true, "a go is there");
});
await test("I55", "8a.nu rows (day data in the order of the bookmarklet, newest ascent id first): oldest ascent id first, the rope and the result of the day data, a project is a go, a route without result needs one", () => {
  const rows = rows8();
  eq(rows.map((r) => r.id), ["2026-12-22-8a2001", "2026-12-22-8a2002", "2026-12-22-8a2003", "2026-12-22-8a2004", "2026-12-22-8a2005", "2026-12-22-8a2006", "2026-12-22-8a2007"], "order and ids");
  eq(rows.map((r) => [r.record.rope, r.result, r.needsResult]), [["top_rope", null, true], ["top_rope", "redpoint", false], ["lead", "onsight", false], ["lead", "go", false], ["top_rope", "redpoint", false], ["top_rope", null, true], ["lead", null, true]], "rope and result");
  eq(byId(rows, "2026-12-22-8a2002").record.repeat, true, "repeat");
  eq("tries" in byId(rows, "2026-12-22-8a2002").record, false, "no tries");
  eq(byId(rows, "2026-12-22-8a2003").record.name, null, "the name of the row");
  eq(byId(rows, "2026-12-22-8a2004").record.extra, { project: true, zlaggable_id: null }, "project");
  eq(rows.every((r) => !r.ropeChoice), true, "no rope toggle");
});

await test("I56", "TopLogger rows: the rope starts at the lead mark, the result comes from the day data, a boulder is a route record of kind boulder without rope", () => {
  const rows = rowsTl();
  eq(rows.map((r) => r.id), ["2026-12-22-tla", "2026-12-22-tlb", "2026-12-22-tlc", "2026-12-22-tld", "2026-12-22-tle", "2026-12-22-tlz"], "ids: routes then boulders");
  const a = rows[0], b = rows[1], z = rows[5];
  eq([a.rope, a.ropeChoice, a.result, a.needsResult], ["lead", true, "flash", false], "lead mark");
  eq([b.rope, b.result], ["top_rope", "go"], "top-rope, go");
  eq([z.kind, z.record.kind, z.record.rope, z.ropeChoice, z.result], ["boulder", "boulder", null, false, "redpoint"], "boulder");
  eq(a.record.wall, "Wall T", "the raw wall");
  eq(a.record.wall_chip, null, "no wall chip");
  eq(z.record.wall, null, "a boulder without wall");
  eq(a.record.source_id, "a", "source_id");
  eq(a.record.extra, { project: false, zlaggable_id: null }, "extra");
});

await test("I57", "a row that cannot import has one line and no tick: unknown gym, grade that is no grade of the app, unknown grade, no result", () => {
  const r8 = rows8();
  eq(byId(r8, "2026-12-22-8a2006").problem, "Gym Gym Z is not known.", "unknown gym");
  eq(byId(r8, "2026-12-22-8a2005").problem, "8c is not a grade of the app. Not imported.", "8c");
  eq(r8.filter((r) => r.problem === null).length, 5, "the others import");
  const rt = rowsTl();
  eq(byId(rt, "2026-12-22-tlc").problem, "Unknown grade. Not imported.", "unknown grade");
  eq([byId(rt, "2026-12-22-tld").problem, byId(rt, "2026-12-22-tld").needsResult, byId(rt, "2026-12-22-tld").result], [null, true, null], "a TopLogger row without result needs one, as an 8a.nu row");
  eq(byId(rt, "2026-12-22-tle").problem, "Gym Gym Q is not known.", "unknown TopLogger gym id");
  eq(R.canTick(byId(r8, "2026-12-22-8a2006")), false, "no tick");
  eq(R.GRADE.test("3+") || R.GRADE.test("8a") || R.GRADE.test("1"), false, "grades");
  eq(["2", "5c+", "7c", "4"].every((g) => R.GRADE.test(g)), true, "app grades");
});

await test("I58", "the wall, the colour chips, the drills, the tags and the tag of a row follow the mapping files", () => {
  const rows = rows8();
  const w = byId(rows, "2026-12-22-8a2002").record, a = byId(rows, "2026-12-22-8a2001"), e = byId(rows, "2026-12-22-8a2004");
  eq([w.wall, w.wall_chip], ["Wall F", "wall-f"], "wall chip");
  eq([w.colour_chip, w.colour2_chip, w.colour, w.colour2], ["white/yellow", null, "#FFFFFF", "#FFFF00"], "a two-colour key");
  eq([a.record.wall, a.record.wall_chip], ["Wall G", null], "a wall without chip keeps the raw wall");
  eq([a.record.drills, a.tag, a.noDrillLink], [["DRILL-001"], "warm-up: silent feet", false], "warm-up");
  eq([e.record.tags, e.record.drills, e.tag, e.noDrillLink], [{ lead_confidence: 3 }, [], "exercise: fast", true], "exercise and tag");
  eq(byId(rows, "2026-12-22-8a2002").tag, null, "no tag");
  eq(byId(rowsTl(), "2026-12-22-tla").record.colour_chip, "red", "TopLogger colour");
  eq(byId(rowsTl(), "2026-12-22-tlz").record.colour_chip, "blue", "TopLogger boulder colour");
  eq(R.drillsOf(maps, "Warm-up: silent feet, fast, unknown"), ["DRILL-001"], "drills");
  const seen = []; R.drillsOf(maps, "Ex: nope", (k, w2) => seen.push([k, w2]));
  eq(seen, [["exercise", "nope"]], "report");
});

await test("I59", "every record has the 22 keys, an id of the date and the source, and a re-import keeps the result and the rope that the climber picked", () => {
  for (const r of [...rows8(), ...rowsTl()]) { eq(Object.keys(r.record), KEYS, `keys ${r.id}`); eq(r.id.startsWith(r.record.date + "-"), true, "id starts with the date"); }
  const again = rows8([{ id: "2026-12-22-8a2001", rope: "top_rope", result: "flash" }, { id: "2026-12-22-8a2002", rope: "top_rope", result: "go" }]);
  eq([byId(again, "2026-12-22-8a2001").result, byId(again, "2026-12-22-8a2001").saved], ["flash", true], "the picked result stays");
  eq(byId(again, "2026-12-22-8a2002").result, "redpoint", "a result of the day data wins");
  eq(byId(again, "2026-12-22-8a2003").saved, false, "not saved");
  const tl = rowsTl([{ id: "2026-12-22-tla", rope: "top_rope", result: "flash" }]);
  eq([byId(tl, "2026-12-22-tla").rope, byId(tl, "2026-12-22-tla").saved], ["top_rope", true], "the picked rope stays");
  eq(JSON.stringify(rows8()), JSON.stringify(rows8()), "same ids on the same data");
});

await test("I60", "a TopLogger day replaces the 8a.nu routes of the date; an 8a.nu day on a date with TopLogger routes gives no rows; a boulder replaces nothing", () => {
  const ids = ["2026-12-22-8a1", "2026-12-22-8a2", "2026-12-22-app-1", "2026-12-21-8a9"];
  eq(R.replacedIds(day(dTl), ids, 2), ["2026-12-22-8a1", "2026-12-22-8a2"], "replaced");
  eq(R.replacedIds(day(dTl), ids, 0), [], "boulders only");
  eq(R.replacedIds(day(d8), ids, 2), [], "an 8a.nu day replaces nothing");
  eq(R.leftOut(day(d8), ["2026-12-22-tlx", "2026-12-22-tly"]), 2, "left out");
  eq(rows8([{ id: "2026-12-22-tlx", rope: null, result: null }]), [], "no rows");
  eq(R.leftOutLine(2), "2 TopLogger routes of this date. The 8a.nu routes are left out.", "line");
  eq(R.replacesLine(2), "Replaces 2 8a.nu routes of this date.", "replaces line");
  eq(R.replacesLine(1), "Replaces 1 8a.nu route of this date.", "replaces line, one");
  eq(R.otherDate(day(d8), "2026-12-21"), true, "other date");
  eq(R.otherDate(day(d8), "2026-12-22"), false, "same date");
});

await test("I61", "the save counts the ticked rows, waits for a result on a ticked row, and writes the picks", () => {
  const rows = rows8();
  const picks = rows.map((r) => ({ tick: R.canTick(r), rope: r.rope, result: r.result }));
  eq(R.ticked(rows, picks).length, 5, "ticked");
  eq(R.missingResults(rows, picks), 2, "two without result");
  eq(R.pickLine(2), "Pick a result for each route (2 left).", "line");
  picks[0].result = "flash"; picks[6].tick = false; picks[5].tick = false;
  eq(R.missingResults(rows, picks), 0, "none left");
  eq(R.saveLabel(1), "Save 1 route", "one"); eq(R.saveLabel(4), "Save 4 routes", "four");
  eq(R.recordOf(rows[0], picks[0]).result, "flash", "the picked result");
  eq(R.recordOf(rows[1], { tick: true, rope: "lead", result: "go" }).result, "redpoint", "a result of the day data stays");
  const tl = rowsTl();
  eq(R.recordOf(tl[0], { tick: true, rope: "top_rope", result: null }).rope, "top_rope", "the picked rope");
  eq(R.recordOf(tl[5], { tick: true, rope: "lead", result: null }).rope, null, "a boulder has no rope");
  eq(R.savedLine(3, 3), "Saved 3 routes.", "saved"); eq(R.savedLine(1, 3), "Saved 1 of 3 routes. Save again to retry.", "partly");
});

// I63: one copy of the mapping rules. The seed script imports them from the module; the module gives the stored drills and tags of the real history.
await test("I63", "the seed script imports the mapping rules of the day import and holds no copy; the rules give the drills and tags of every real history route", () => {
  const seed = readFileSync(join(app, "scripts/import-history.mjs"), "utf8");
  if (!/from "\.\.\/src\/route-import\.ts"/.test(seed)) throw new Error("the seed does not import route-import.ts");
  if (/function parseComment|\(\?<!\[\\w-\]\)/.test(seed)) throw new Error("the seed holds a copy of a comment rule");
  const real = { m8a: JSON.parse(readFileSync(join(repo, "data/import/mapping/8a.json"), "utf8")), mtl: JSON.parse(readFileSync(join(repo, "data/import/mapping/toplogger.json"), "utf8")),
    exercises: JSON.parse(readFileSync(join(repo, "data/import/mapping/exercises.json"), "utf8")), commentTags: JSON.parse(readFileSync(join(repo, "data/import/mapping/comment-tags.json"), "utf8")) };
  const history = JSON.parse(readFileSync(join(repo, "data/seed/track/routes-history.json"), "utf8"));
  for (const r of history) {
    eq(R.drillsOf(real, r.comment), r.drills, `drills of ${r.id}`);
    eq(R.tagsOf(real, r.comment), r.tags, `tags of ${r.id}`);
  }
});
await test("I71", "the note is the comment without its tags, when that text is no drill comment; empty text gives no note; the preview row says \"note: <text>\"", () => {
  const cases = [[null, null], ["", null], ["   ", null], ["CL:3", null], ["slippery start", "slippery start"], ["CL:3 slippery start", "slippery start"], ["Ex: fast", null], ["Warmup: x", null], ["warm-up: x", null], ["CL:2 Ex: fast", null], ["exact line", "exact line"], ["Exit: now", "Exit: now"]];
  for (const [c, n] of cases) eq(R.noteOf(c), n, `note of ${JSON.stringify(c)}`);
  const rows = R.importRows(day({ ...d8, rows: d8.rows.map((r, i) => ({ ...r, comment: i === 0 ? "CL:3 slippery start" : r.comment })) }), maps, []);
  const first = rows.find((r) => r.record.comment === "CL:3 slippery start");
  eq([first.note, first.tag], ["note: slippery start", null], "a note row");
  eq(rows.filter((r) => r.tag).every((r) => r.note === null), true, "a drill comment is no note");
});
await test("I76", "a line that starts with \"Note:\" carries a note, also in a drill comment; the parts join with a space; an empty Note: line gives none; a Note: line is no drill text and raises no report", () => {
  const cases = [
    ["Warmup: free\nNote: wet holds", "wet holds"], ["Warm-up: fast\nnote : a\nNOTE:b", "a b"], ["Ex: fast\nCL:3 Note: tired", "tired"],
    ["slippery start\nNote: long reach", "slippery start long reach"], ["Note: first\nthen text\nNote: last", "first then text last"],
    ["Note:", null], ["Note:   \nNote:", null], ["Warmup: free\nNote:", null], ["Warmup: free\nCL:5", null], ["Note: 5 tries", "5 tries"], ["Note:5", "5"], ["a Note: b", "a Note: b"],
  ];
  for (const [c, n] of cases) eq(R.noteOf(c), n, `note of ${JSON.stringify(c)}`);
  const reports = [];
  const report = (k, w) => reports.push([k, w]);
  eq(R.drillsOf(maps, "Warmup: silent feet\nNote: not a drill, nor this", report), R.drillsOf(maps, "Warmup: silent feet"), "drills ignore the Note: line");
  eq([R.drillChipOf(maps, "Warmup: silent feet\nNote: x"), R.drillChipOf(maps, "Note: x\nEx: fast")], ["warmup", "ex"], "the approach ignores the Note: line");
  eq(R.parseComment(maps, "Note: x CL:3", report).tags, { lead_confidence: 3 }, "tags in a Note: line still count");
  eq(reports, [], "no report for a Note: line");
  const rows = R.importRows(day({ ...d8, rows: d8.rows.map((r, i) => ({ ...r, comment: i === 0 ? "Warmup: fast\nNote: wet holds" : r.comment })) }), maps, []);
  const first = rows.find((r) => r.record.comment === "Warmup: fast\nNote: wet holds");
  eq([first.note, first.tag, first.record.drills], ["note: wet holds", "warm-up: fast", []], "the preview row of a drill comment with a note");
});

process.exit(failed ? 1 : 0);
