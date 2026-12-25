// A37 and A38 of scenarios/app-shell.md. A37: no live spec, scenario, README, source, script or test names an earlier version of the product,
// and no live file names a file that does not exist. No emulator, no browser.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const repo = new URL("../..", import.meta.url).pathname;

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};

// The words are built from parts, so this file does not name them itself.
const v = (s) => s.replace(/_/g, "");
const words = new RegExp([`\\bv[12]\\b`, v("old[ -]a_pp"), v("proof of con_cept"), `\\bPo${"C"}\\b`, v("inbox a_pp"), v("earlier ver_sion"), v("the old ver_sion")].join("|"), "i");
const stale = new RegExp([v("con_cept/style-gui_de"), v("scenarios/v1-ana_lyse"), v("00-train_ing-inc"), v("Train_ing Inc\\b"), v("# Train_ing-inc")].join("|"));

// Out of scope: the log, the import area (its locked terms name the v1 mapping and normalize step), the live REST path, the old folders.
const skipFile = new Set(["concept/decisions.md", "concept/05-import.md", "scenarios/import.md", "app/scripts/import-history.mjs", "app/tests/import-data.check.mjs", "app/tests/smoke.check.mjs", "app/tests/traces-data.check.mjs"]);
const skipDir = new Set(["node_modules", "dist", "fixtures/import", "data/import"]);
// The scenario A37 names the words; the import line of the README names the v1 normalize step.
const importLine = /v1 normalize|of the v1$|"all" file of v1|^- \*\*A37\*\*/;

const files = [];
const walk = (d) => {
  for (const e of readdirSync(join(repo, d), { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) { if (!skipDir.has(e.name) && !skipDir.has(p) && !skipDir.has(p.replace(/^app\/tests\//, ""))) walk(p); } else if (/\.(mjs|ts|md|html|css|rules|json)$/.test(e.name) && !skipFile.has(p)) files.push(p);
  }
};
for (const d of ["app/scripts", "app/src", "app/tests", "concept", "scenarios", "data", "tools"]) walk(d);
files.push("README.md", "architecture.md", "app/firestore.rules");

const hitsIn = (list, re, ignoreLine) => list.flatMap((f) => readFileSync(join(repo, f), "utf8").split("\n").map((t, i) => [`${f}:${i + 1}`, t])
  .filter(([, t]) => re.test(t) && !(ignoreLine && ignoreLine.test(t))).map(([w]) => w));
const hits = (re, ignoreLine) => hitsIn(files, re, ignoreLine);

test("A37", "no live file names an earlier version of the product", () => {
  const h = hits(words, importLine);
  if (h.length) throw new Error(`${h.length} lines, first: ${h.slice(0, 5).join(", ")}`);
});
test("A37", "no live file names concept/00-training-inc.md, concept/style-guide.html or scenarios/v1-analyse.md; the concept file is concept/00-climbing-inc.md", () => {
  const h = hits(stale, importLine);
  if (h.length) throw new Error(`${h.length} lines, first: ${h.slice(0, 5).join(", ")}`);
  if (!existsSync(join(repo, "concept/00-climbing-inc.md")) || existsSync(join(repo, "concept/00-training-inc.md"))) throw new Error("the concept file is not concept/00-climbing-inc.md");
});

// A38: the climber says "test", never "re-test". The joined form is also out of every live file: no word, no part of an identifier,
// no field, key or variable. The word is built from parts, so that this file does not hold it. The log and the import area are out of scope (skipFile, skipDir).
// The form is a word or follows a separator ("last_retest"), or it is a camel-case part ("lastRetest"). A word that merely contains the letters, such as "pretest", is no hit.
const secondTest = new RegExp(`(?<![A-Za-z])[Rr][Ee]-?[Tt][Ee][Ss][Tt]|(?<=[a-z])Re-?[Tt]est`);
const wordLine = /^- \*\*A38\*\*/;
test("A38", "no live spec, scenario, source, script, test, glossary or data file says the hyphen or the joined form of the second test, as a word or as part of a name", () => {
  const h = hits(secondTest, wordLine);
  if (h.length) throw new Error(`${h.length} lines, first: ${h.slice(0, 5).join(", ")}`);
});

process.exit(failed ? 1 : 0);
