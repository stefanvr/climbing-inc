// H11 and H12 (scenarios/track/helpers.md) without a browser: the pure model of the helper Cheat sheet (src/cheat-sheet.ts). It turns the
// mapping of the route comment words, the tag codes and the Training catalog into the groups, rows, example and lines that the dialog shows.
// The fixture below holds invented words, drills and skills: the check names no item of the content data (P1).
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "cheat-sheet-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "cheat-sheet.ts", formats: ["es"], fileName: "c" } } });
const C = await import(pathToFileURL(join(out, "c.js")).href);

const tags = { AA: { field: "lead_confidence", min: 1, max: 5 }, BB: { field: "fall_fear", min: 1, max: 5 } };
const skill = (id, type, level, drills) => ({ id, title: id, type, level, description: "", look_at: [], common_errors: [], sources: [], drills });
const drill = (id) => ({ id, title: `Title ${id}`, short_description: "", complete_description: [], check: "" });
const catalog = {
  skills: [
    skill("S-FEET", "feet", "advanced", ["D-4"]),
    skill("S-MOVE-B", "move", "beginner", ["D-1", "D-2"]),
    skill("S-BODY", "body", "beginner", ["D-3"]),
    skill("S-MOVE-A", "move", "beginner", ["D-5"]),
    skill("S-TACT", "tactics", "intermediate", ["D-6"]),
  ],
  drills: ["D-1", "D-2", "D-3", "D-4", "D-5", "D-6"].map(drill),
};
const mapOf = (entries) => Object.fromEntries(Object.entries(entries).map(([w, drills]) => [w, { drills, status: "locked" }]));
const full = mapOf({ zeta: ["D-1"], "zeta two": ["D-1"], eta: ["D-2"], theta: ["D-3"], iota: ["D-4"], kappa: ["D-5"], none: [] });

test("H11", "one group per skill type in the order of the Training chips, with the columns Write and Drill", () => {
  const s = C.cheatSheet({ exercises: full, commentTags: tags }, catalog);
  eq(s.groups.map((g) => g.type), ["move", "body", "feet"], "types with a word; Tactics has no word");
});

test("H11", "rows follow the skills (level, then data order) and the drills of a skill; a row joins its words with a comma", () => {
  const s = C.cheatSheet({ exercises: full, commentTags: tags }, catalog);
  eq(s.groups[0].rows, [
    { words: "zeta, zeta two", title: "Title D-1", missing: false },
    { words: "eta", title: "Title D-2", missing: false },
    { words: "kappa", title: "Title D-5", missing: false },
  ], "move rows");
  eq(s.groups[1].rows, [{ words: "theta", title: "Title D-3", missing: false }], "body rows");
  eq(s.groups[2].rows, [{ words: "iota", title: "Title D-4", missing: false }], "feet rows");
});

test("H11", "a type without a word has no group, and a drill without a word has no row", () => {
  const s = C.cheatSheet({ exercises: mapOf({ zeta: ["D-1"] }), commentTags: tags }, catalog);
  eq(s.groups.map((g) => [g.type, g.rows.length]), [["move", 1]], "one group, one row");
});

test("H11", "the example holds the first word of the first two rows; one row gives one word; no row gives none", () => {
  eq(C.cheatSheet({ exercises: full, commentTags: tags }, catalog).example, ["zeta", "eta"], "two rows");
  eq(C.cheatSheet({ exercises: mapOf({ iota: ["D-4"] }), commentTags: tags }, catalog).example, ["iota"], "one row");
  eq(C.cheatSheet({ exercises: mapOf({ none: [] }), commentTags: tags }, catalog).example, [], "no row");
});

test("H11", "an example outside the range, or of a field that the table lacks, takes the lowest value of the range", () => {
  const s = C.cheatSheet({ exercises: {}, commentTags: { AA: { field: "lead_confidence", min: 1, max: 3 }, CC: { field: "other_field", min: 2, max: 6 } } }, catalog);
  eq(s.tags, [{ write: "AA:1", meaning: "confidence on lead, from 1 to 3" }, { write: "CC:2", meaning: "other field, from 2 to 6" }], "tags");
});

test("H11", "the tags come from the tag mapping: code, range and meaning; the line of the words without a drill lists them in mapping order", () => {
  const s = C.cheatSheet({ exercises: { ...full, other: { drills: [], status: "locked" } }, commentTags: tags }, catalog);
  eq(s.tags, [
    { write: "AA:4", meaning: "confidence on lead, from 1 to 5" },
    { write: "BB:2", meaning: "fall fear on lead, from 1 to 5" },
  ], "tags");
  eq(s.withoutDrill, ["none", "other"], "words without a drill");
});

test("H12", "a word with no drill gives no row; no such word gives an empty list; an empty mapping gives no group and no example", () => {
  const s = C.cheatSheet({ exercises: {}, commentTags: tags }, catalog);
  eq([s.groups, s.example, s.withoutDrill], [[], [], []], "empty mapping");
});

test("H12", "a drill that the Catalog lacks gives a row with its raw id, the mark and missing true; several drills of a word give a row each", () => {
  const s = C.cheatSheet({ exercises: mapOf({ lost: ["D-9"], pair: ["D-1", "D-9"] }), commentTags: tags }, catalog);
  eq(s.groups.map((g) => g.type), ["move", null], "the missing drill has no type");
  eq(s.groups[0].rows, [{ words: "pair", title: "Title D-1", missing: false }], "known drill");
  eq(s.groups[1].rows, [{ words: "lost, pair", title: "D-9 (not in Catalog)", missing: true }], "missing drill, both words");
});

test("H12", "a drill in two skills shows once, in the first skill; the catalog and the mapping stay as they are", () => {
  const cat = { ...catalog, skills: [skill("S-A", "body", "beginner", ["D-1"]), skill("S-B", "move", "beginner", ["D-1"])] };
  const map = mapOf({ zeta: ["D-1"] });
  const before = JSON.stringify([cat, map]);
  const s = C.cheatSheet({ exercises: map, commentTags: tags }, cat);
  eq(s.groups.map((g) => [g.type, g.rows.length]), [["body", 1]], "one row, in the first skill");
  eq(JSON.stringify([cat, map]), before, "inputs unchanged");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
