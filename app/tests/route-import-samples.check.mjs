// I67 and I70 (scenarios/import.md, Day import): the six day files of data/samples/logged are real outputs of the bookmarklets of tools/. Each one
// reads as day data and gives import rows with the real bundled mapping files. No browser, no emulator.
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const app = new URL("..", import.meta.url).pathname;
const repo = join(app, "..");
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "route-import-samples-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "r"), emptyOutDir: true, minify: false, lib: { entry: join(app, "src/route-import.ts"), formats: ["es"], fileName: "r" } } });
const R = await import(pathToFileURL(join(out, "r", "r.js")).href);
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "n"), emptyOutDir: true, minify: false, lib: { entry: join(app, "src/training-notes.ts"), formats: ["es"], fileName: "n" } } });
const N = await import(pathToFileURL(join(out, "n", "n.js")).href);

const json = (p) => JSON.parse(readFileSync(join(repo, p), "utf8"));
const maps = {
  m8a: json("data/import/mapping/8a.json"), mtl: json("data/import/mapping/toplogger.json"),
  exercises: json("data/import/mapping/exercises.json"), commentTags: json("data/import/mapping/comment-tags.json"),
};
const dir = join(repo, "data/samples/logged");
const EXPECTED = {
  "2026-12-11-toplogger.json": ["toplogger", "2026-12-11", 5],
  "2026-12-13.json": ["8a.nu", "2026-12-13", 7],
  "2026-12-15.json": ["8a.nu", "2026-12-15", 7],
  "2026-12-17.json": ["8a.nu", "2026-12-17", 5],
  "2026-12-19.json": ["8a.nu", "2026-12-19", 5],
  "2026-12-22.json": ["8a.nu", "2026-12-22", 9],
};

await test("I67", "the sample files are exactly the six of the list", () => eq(readdirSync(dir).sort(), Object.keys(EXPECTED), "files"));
for (const [file, [source, date, count]] of Object.entries(EXPECTED)) {
  await test("I67", `${file} reads as a day of ${source} on ${date} and gives ${count} rows that can import`, () => {
    const r = R.readDay(readFileSync(join(dir, file), "utf8"));
    if ("error" in r) throw new Error(r.error);
    eq([r.day.source, r.day.date], [source, date], "source and date");
    const rows = R.importRows(r.day, maps, []);
    eq(rows.length, count, "row count");
    eq(rows.filter((x) => x.problem !== null).map((x) => [x.id, x.problem]), [], "rows with a problem");
    eq(rows.every((x) => x.id.startsWith(`${date}-${source === "8a.nu" ? "8a" : "tl"}`) && x.record.date === date && x.record.source === source), true, "ids and records");
  });
}
// The comment of a row is parsed by the app, not by the bookmarklet: every sample row with a comment, as the import shows it
// [date, source_id, comment text, tags, drills, tag, no drill link].
const COMMENTS = [
  ["2026-12-13", "9182040", "Warmup: silent feet, watch feet", {}, ["DRILL-001", "DRILL-004"], "warm-up: silent feet, watch feet", false],
  ["2026-12-13", "9182041", "Warmup: silent feet , watch feet", {}, ["DRILL-001", "DRILL-004"], "warm-up: silent feet , watch feet", false],
  ["2026-12-13", "9182043", "Warmup: free", {}, [], "warm-up: free", true],
  ["2026-12-13", "9182612", "SLTBWI", {}, [], null, false],
  ["2026-12-13", "9182624", "Op volume bij punt van frietzak", {}, [], null, false],
  ["2026-12-15", "9187924", "Ex: silent feet", {}, ["DRILL-001"], "exercise: silent feet", false],
  ["2026-12-15", "9187928", "Ex: fast", {}, [], "exercise: fast", true],
  ["2026-12-15", "9187929", "Ex: fast", {}, [], "exercise: fast", true],
  ["2026-12-15", "9187930", "Ex: silent feet", {}, ["DRILL-001"], "exercise: silent feet", false],
  ["2026-12-17", "9191181", "Warmup: heavy feet", { lead_confidence: 5 }, ["DRILL-007"], "warm-up: heavy feet", false],
  ["2026-12-17", "9191182", "Warmup: 3 Point balance", { lead_confidence: 5 }, ["DRILL-008"], "warm-up: 3 Point balance", false],
  ["2026-12-17", "9191183", "Warmup: free", { lead_confidence: 5 }, [], "warm-up: free", true],
  ["2026-12-17", "9191241", "", { lead_confidence: 3 }, [], null, false],
  ["2026-12-17", "9191321", "", { lead_confidence: 3, fall_fear: 4 }, [], null, false],
  ["2026-12-19", "9193462", "Ex: edge inside", {}, ["DRILL-006"], "exercise: edge inside", false],
  ["2026-12-19", "9193463", "Ex: edge outside", {}, ["DRILL-006"], "exercise: edge outside", false],
  ["2026-12-19", "9193465", "Ex: long arms", {}, ["DRILL-009"], "exercise: long arms", false],
];
await test("I67", "the comment of every sample row is parsed by the import: its text, tags, drills and tag", () => {
  const got = [];
  for (const file of Object.keys(EXPECTED)) {
    const day = R.readDay(readFileSync(join(dir, file), "utf8")).day;
    for (const row of R.importRows(day, maps, [])) {
      if (row.record.comment === null) continue;
      got.push([day.date, row.record.source_id, R.parseComment(maps, row.record.comment).text, row.record.tags, row.record.drills, row.tag, row.noDrillLink]);
    }
  }
  eq(got, COMMENTS, "the parsed comments");
});

// I70: the automatic notes of each sample day, with the real mapping and the real training catalog.
const catalog = json("data/catalog/training-catalog.json");
const ORDER = [...catalog.skills, ...catalog.drills].map((x) => x.id);
const SKILLS = catalog.skills.map((s) => ({ id: s.id, drills: s.drills }));
// The note of each day: the tags (skills, then drills, in catalog order) and the approaches. It lists every row of the day.
const NOTES = {
  "2026-12-11-toplogger.json": [[], []],
  "2026-12-13.json": [["FOOT-001", "FOOT-002", "DRILL-001", "DRILL-004"], ["warmup"]],
  "2026-12-15.json": [["FOOT-001", "DRILL-001"], ["ex"]],
  "2026-12-17.json": [["MOV-002", "BODY-001", "DRILL-007", "DRILL-008"], ["warmup"]],
  "2026-12-19.json": [["FOOT-005", "MOV-003", "DRILL-006", "DRILL-009"], ["ex"]],
  "2026-12-22.json": [[], []],
};
await test("I70", "the mapping reads edge inside as DRILL-006, like edge outside", () => eq(maps.exercises["edge inside"], maps.exercises["edge outside"], "entry"));
for (const [file, [tags, chips]] of Object.entries(NOTES)) {
  await test("I70", `${file} gives one automatic note with every route, the tags of its drills and its approaches`, () => {
    const day = R.readDay(readFileSync(join(dir, file), "utf8")).day;
    const rows = R.importRows(day, maps, []);
    const routes = rows.map((r) => ({ id: r.id, chip: R.drillChipOf(maps, r.record.comment), drills: r.record.drills }));
    eq(N.autoNote(routes, SKILLS, ORDER), { tags, routes: rows.map((r) => r.id), chips }, "note");
  });
}
await test("I70", "the mapping links the seven words of the drills Feet, hip, reach, Outside flag, Clipping and Falling, and every drill id of the mapping is in the Training catalog", () => {
  const WORDS = { "hip turn": "DRILL-015", breath: "DRILL-016", flag: "DRILL-017", "flag test": "DRILL-018", clip: "DRILL-012", "fall toprope": "DRILL-013", "fall lead": "DRILL-014" };
  for (const [word, drill] of Object.entries(WORDS)) eq(R.drillsOf(maps, `Ex: ${word}`), [drill], word);
  eq(R.drillsOf(maps, "Ex: flag, hip turn"), ["DRILL-017", "DRILL-015"], "two words");
  const ids = new Set(catalog.drills.map((d) => d.id));
  for (const [word, entry] of Object.entries(maps.exercises)) for (const d of entry.drills) if (!ids.has(d)) throw new Error(`${word}: ${d} is not in the catalog`);
});
await test("I70", "drillChipOf reads Warmup, Warm-up and Ex in any case, and no prefix as none", () => {
  eq(["Warmup: free", "warm-up: free", "WARM-UP: x", "Ex: fast", "ex:silent", "Ex: silent\nCL:5", "CL:5\nWarmup: heavy feet", "SLTBWI", "", null].map((c) => R.drillChipOf(maps, c)),
    ["warmup", "warmup", "warmup", "ex", "ex", "ex", "warmup", null, null, null], "chips");
});

// I72: the day import keeps the 8a.nu gym route id; a TopLogger row and a row without a whole-number id hold null.
await test("I72", "an 8a.nu row saves its extra.zlaggable_id; TopLogger and a row without a whole number save null", () => {
  let seen = 0;
  for (const file of Object.keys(EXPECTED)) {
    const day = R.readDay(readFileSync(join(dir, file), "utf8")).day;
    const rows = R.importRows(day, maps, []);
    for (const row of rows) {
      const raw = day.rows.find((r) => String(r.source_id) === String(row.record.source_id));
      const want = day.source === "8a.nu" && Number.isInteger(raw.extra?.zlaggable_id) ? raw.extra.zlaggable_id : null;
      eq(row.record.extra, { project: row.record.extra.project, zlaggable_id: want }, `${file} ${row.id}`);
      eq(Object.keys(row.record.extra), ["project", "zlaggable_id"], "extra keys");
      if (want !== null) seen++;
    }
  }
  if (seen === 0) throw new Error("no sample row holds a gym route id");
  const day = R.readDay(readFileSync(join(dir, "2026-12-13.json"), "utf8")).day;
  const odd = (v) => { const d = { ...day, rows: day.rows.map((r) => ({ ...r, extra: { ...r.extra, zlaggable_id: v } })) }; return R.importRows(d, maps, []).map((x) => x.record.extra.zlaggable_id); };
  for (const v of [null, "12", 1.5, undefined]) if (odd(v).some((x) => x !== null)) throw new Error(`value ${JSON.stringify(v)} is not null`);
});

process.exit(failed ? 1 : 0);
