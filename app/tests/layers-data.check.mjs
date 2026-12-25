// architecture.md › Layers of the code, without a browser: no domain module imports a view module, and the later-date
// rule lives in one pure function of src/plan-logic.ts that the five date views call, and the scripts hold no copy of a rule of that file.
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

// A domain module is a file that is neither a view, a store nor the shell, and holds no DOM or Firebase code.
const files = readdirSync(SRC).filter((f) => f.endsWith(".ts") && !f.endsWith(".d.ts"));
const domain = files.filter((f) => !/-view\.ts$|-store\.ts$/.test(f) && !["main.ts", "firebase.ts", "date-bar.ts", "keep-focus.ts", "update.ts", "routes.ts", "ordered-store.ts", "route-lines.ts"].includes(f));

test("AR1", "domain modules import no view module", () => {
  const bad = [];
  for (const f of domain) {
    for (const m of readFileSync(SRC + f, "utf8").matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+"\.\/([^"]+)"/gms)) {
      if (m[1].endsWith("-view")) bad.push(`${f} imports ${m[1]}`);
    }
  }
  eq(bad, [], "view imports in domain modules");
});

// A type-only import is erased at build time and makes no cycle.
test("AR5", "the modules of src/ have no import cycle", () => {
  const names = new Set(files.map((f) => f.replace(/\.ts$/, "")));
  const graph = new Map(files.map((f) => [f.replace(/\.ts$/, ""), [...readFileSync(SRC + f, "utf8").matchAll(/^\s*(?:import|export)(?!\s+type\b)\b[^;]*?\bfrom\s+"\.\/([^"]+)"/gms)].map((m) => m[1]).filter((m) => names.has(m))]));
  const state = new Map();
  const cycles = [];
  const walk = (n, path) => {
    if (state.get(n) === 2) return;
    if (state.get(n) === 1) { cycles.push([...path.slice(path.indexOf(n)), n].join(" > ")); return; }
    state.set(n, 1);
    for (const m of graph.get(n) ?? []) walk(m, [...path, n]);
    state.set(n, 2);
  };
  for (const n of graph.keys()) walk(n, []);
  eq(cycles, [], "import cycles");
});

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "layers-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "plan-logic.ts", formats: ["es"], fileName: "p" } } });
const P = await import(pathToFileURL(join(out, "p.js")).href);

test("AR2", "isLaterDate is true only for a date after today", () => {
  if (typeof P.isLaterDate !== "function") throw new Error("plan-logic.ts exports no isLaterDate");
  eq([P.isLaterDate("2026-12-22", "2026-12-21"), P.isLaterDate("2026-12-21", "2026-12-21"), P.isLaterDate("2026-12-20", "2026-12-21")], [true, false, false], "later, same, earlier");
  eq([P.isLaterDate("2027-01-01", "2026-12-31"), P.isLaterDate("2026-12-31", "2027-01-01")], [true, false], "year change");
});

test("AR3", "the date views call isLaterDate and keep no copy of the rule", () => {
  for (const f of ["session-view.ts", "route-log-view.ts", "training-view.ts", "today-view.ts", "measure-view.ts"]) {
    const src = readFileSync(SRC + f, "utf8");
    if (!src.includes("isLaterDate(")) throw new Error(`${f} does not call isLaterDate`);
    if (/\bd > o\.now\b/.test(src)) throw new Error(`${f} still holds the comparison d > o.now`);
  }
});

test("AR4", "the scripts take WEEKDAYS, weekdayOf and activeItems from plan-logic.ts and define no copy", () => {
  const SCRIPTS = new URL("../scripts/", import.meta.url).pathname;
  const bad = [];
  for (const f of readdirSync(SCRIPTS).filter((n) => n.endsWith(".mjs"))) {
    const src = readFileSync(SCRIPTS + f, "utf8");
    for (const m of src.matchAll(/^\s*(?:export\s+)?(?:const|let|var|function)\s+(WEEKDAYS|weekdayOf|activeItems|activeOn)\b/gm)) bad.push(`${f} defines ${m[1]}`);
  }
  eq(bad, [], "copies of plan-logic.ts rules in scripts");
  for (const f of ["plan-rules.mjs"]) {
    if (!/^import\b[^;]*\bfrom\s+"\.\.\/src\/plan-logic\.ts"/m.test(readFileSync(SCRIPTS + f, "utf8"))) throw new Error(`${f} does not import plan-logic.ts`);
  }
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
