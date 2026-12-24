// I75 (scenarios/import.md): the seed files of data/seed/track hold the agreed content of the go-live (agenda step 5): counts, dates, the two corrected comments and the
// gym route id of the 22 Dec routes. Reads files only; no emulator, no browser. SEED_ROOT points the check at another copy of the repository.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.env.SEED_ROOT ?? join(new URL("../..", import.meta.url).pathname);
const json = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const seed = (f) => json(`data/seed/track/${f}`);
let failed = 0;
const test = async (msg, fn) => {
  try { await fn(); console.log(`PASS ${msg}`); } catch (e) { failed++; console.log(`FAIL ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const countBy = (list, f) => Object.fromEntries(Object.entries(list.reduce((m, x) => ({ ...m, [f(x)]: (m[f(x)] ?? 0) + 1 }), {})).sort());

await test("I75 the sessions are the five of 13, 14, 17, 19 and 22 Dec, as the live database holds them", () => {
  const sessions = seed("sessions.json");
  eq(sessions.map((s) => s.date), ["2026-12-13", "2026-12-14", "2026-12-17", "2026-12-19", "2026-12-22"], "dates");
  eq(sessions.every((s) => !("_id" in s)), true, "no _id");
  eq(sessions.find((s) => s.date === "2026-12-19").symptoms.fingers, "mild", "19 Dec fingers");
});
await test("I75 the days are the ten day records of 13 and 15 to 23 Dec, each with its date and items only", () => {
  const days = seed("days.json");
  eq(days.map((d) => d.date), ["2026-12-13", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"], "dates");
  eq(days.map((d) => Object.keys(d).sort()), days.map(() => ["date", "items"]), "keys");
});
await test("I75 routes.json holds 33 routes: 24 of 13 to 19 Dec and 9 of 22 Dec", () => {
  const routes = seed("routes.json");
  eq(routes.length, 33, "count");
  eq(countBy(routes, (r) => r.date), { "2026-12-13": 7, "2026-12-15": 7, "2026-12-17": 5, "2026-12-19": 5, "2026-12-22": 9 }, "per date");
  eq(new Set(routes.map((r) => r.id)).size, 33, "unique ids");
});
await test("I75 the comment of every route is the comment of its row in the sample file of its date (the two corrected ones included)", () => {
  const routes = seed("routes.json");
  for (const date of ["2026-12-13", "2026-12-15", "2026-12-17", "2026-12-19", "2026-12-22"]) {
    const rows = json(`data/samples/logged/${date}.json`).rows;
    for (const r of routes.filter((x) => x.date === date)) eq(r.comment, rows.find((x) => String(x.source_id) === r.source_id).comment, r.id);
  }
  const by = (id) => seed("routes.json").find((r) => r.id === id).comment;
  eq(by("2026-12-13-8a9182041"), "Warmup: silent feet , watch feet", "13 Dec");
  eq(by("2026-12-19-8a9193462"), "Ex: edge inside ", "19 Dec");
});
await test("I75 the 22 Dec routes hold the picked result and the gym route id of their sample row", () => {
  const rows = json("data/samples/logged/2026-12-22.json").rows;
  const routes = seed("routes.json").filter((r) => r.date === "2026-12-22");
  for (const r of routes) {
    eq(r.extra, { project: false, zlaggable_id: rows.find((x) => String(x.source_id) === r.source_id).extra.zlaggable_id }, r.id);
    if (r.result === null) throw new Error(`${r.id} has no result`);
  }
  eq(routes.map((r) => r.result).sort(), ["go", "go", "go", "go", "onsight", "onsight", "onsight", "onsight", "redpoint"], "results");
});
await test("I75 the seven hand-picked results of 13 to 19 Dec stay: a route whose sample row has no result holds the picked one", () => {
  const picked = [];
  for (const r of seed("routes.json").filter((x) => x.date < "2026-12-22")) {
    const row = json(`data/samples/logged/${r.date}.json`).rows.find((x) => String(x.source_id) === r.source_id);
    if (row.result === null) picked.push(`${r.id} ${r.result}`);
    else eq(r.result, row.result === "attempt" ? "go" : row.result, r.id); // the sample day files are a source format: "attempt" there is "go" here
  }
  eq(picked.sort(), [
    "2026-12-13-8a9182610 go", "2026-12-13-8a9182612 go", "2026-12-13-8a9182621 go", "2026-12-13-8a9182624 go",
    "2026-12-15-8a9187931 onsight", "2026-12-15-8a9187933 onsight", "2026-12-19-8a9193678 go",
  ], "picked");
});

await test("I75 the notes seed builds one automatic note for each route date, with the historic text of that date and no manual note", async () => {
  const { buildNotes } = await import("../scripts/notes-seed.mjs");
  const notes = await buildNotes(join(root, "data/seed/track"));
  const routes = seed("routes.json");
  eq(notes.map((n) => n.id), ["2026-12-13-auto", "2026-12-15-auto", "2026-12-17-auto", "2026-12-19-auto", "2026-12-22-auto"], "ids");
  for (const n of notes) {
    eq([n.origin, n.skill, n.date], ["auto", null, n.id.slice(0, 10)], `${n.id} fields`);
    eq(n.routes, routes.filter((r) => r.date === n.date).map((r) => r.id).sort(), `${n.id} routes`);
  }
  eq(notes.map((n) => n.text), ["Observatie: moeite lange armen te houden en best vermoeide handen gekregen.\nMogelijke oorzaak:  druk op voeten niet goed", "", "", "", ""], "texts");
  eq(notes.map((n) => [n.tags, n.chips]), [
    [["FOOT-001", "FOOT-002", "DRILL-001", "DRILL-004"], ["warmup"]], [["FOOT-001", "DRILL-001"], ["ex"]],
    [["MOV-002", "BODY-001", "DRILL-007", "DRILL-008"], ["warmup"]], [["FOOT-005", "MOV-003", "DRILL-006", "DRILL-009"], ["ex"]], [[], []],
  ], "tags and approaches");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
