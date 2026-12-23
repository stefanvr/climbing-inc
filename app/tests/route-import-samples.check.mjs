// I67 (scenarios/import.md, Day import): the five day files of data/samples/logged are real outputs of the bookmarklets of tools/. Each one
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
};

await test("I67", "the sample files are exactly the five of the list", () => eq(readdirSync(dir).sort(), Object.keys(EXPECTED), "files"));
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
process.exit(failed ? 1 : 0);
