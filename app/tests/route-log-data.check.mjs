// Drives R6 to R8, R12, R13, R19 (scenarios/track/routes.md): the pure model of the logged routes (the form, the limits, the
// stored shape, the order, the change of a record, the reading of a malformed record, the order of saves and reads), without
// a browser. The module src/route-log.ts is bundled with vite. Every date is fixed: no check reads the clock.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "route-log-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "r"), emptyOutDir: true, minify: false, lib: { entry: SRC + "route-log.ts", formats: ["es"], fileName: "r" } } });
const R = await import(pathToFileURL(join(out, "r", "r.js")).href);

const errors = [];
console.error = (...a) => { errors.push(a.join(" ")); };
const quiet = (fn) => { errors.length = 0; const r = fn(); return [r, errors.slice()]; };
const D = "2026-12-22";
const GYM = { slug: "nl-gym-a-city-a", name: "Gym A" };
const form = (over = {}) => ({ ...R.emptyRouteForm(), num: "6", letter: "a+", rope: "top_rope", result: "flash", name: " Route A ", wall: "Wall C", colour: "green", comment: "", ...over });

await test("R3", "the form starts as route, no grade, rope or result, no repeat, tries 1", () => {
  eq(R.emptyRouteForm(), { kind: "route", num: null, letter: null, rope: null, result: null, repeat: false, tries: "1", name: "", wall: "", colour: null, comment: "", editing: null }, "start");
  eq(R.gradeOf({ num: "6", letter: "a+" }), "6a+", "6a+"); eq(R.gradeOf({ num: "4", letter: null }), "4", "4"); eq(R.gradeOf({ num: null, letter: "a" }), null, "a letter alone");
  eq(R.ropeOf({ kind: "boulder", rope: "lead" }), null, "boulder");
});
await test("R6", "a new record has the 23 keys of the route record, the id, the gym of the form, trimmed texts and empty values as null", () => {
  const r = R.newRoute(form(), D, `${D}-app-1`, GYM);
  eq(r, { id: "2026-12-22-app-1", date: D, source: "app", source_id: null, kind: "route", grade: "6a+", rope: "top_rope", result: "flash", repeat: false, tries: 1, name: "Route A", wall: "Wall C", colour: null, colour2: null, comment: null, gym: "Gym A", gym_slug: "nl-gym-a-city-a", extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: "green", colour2_chip: null, drills: [], tags: {} }, "record");
  eq(Object.keys(r).length, 23, "23 keys");
  eq(R.ROUTE_KEYS.length, 23, "the list of keys");
  eq(R.newRoute(form({ kind: "boulder", rope: "lead" }), D, `${D}-app-2`, GYM).rope, null, "a boulder has no rope");
  eq(R.newRoute(form({ num: "4", letter: null, tries: " 12 " }), D, `${D}-app-3`, GYM).tries, 12, "tries");
});
await test("R7", "tries is a whole number from 1 to 999; a name or wall over 200 and a comment over 1000 characters give a message", () => {
  for (const t of ["1", "999", " 5 "]) eq(R.routeProblems(form({ tries: t })).tries, undefined, `tries ${t}`);
  for (const t of ["0", "1000", "2.5", "abc", "", "-1", "1e2", "00001"]) eq(R.routeProblems(form({ tries: t })).tries, "Tries must be a whole number from 1 to 999.", `tries ${JSON.stringify(t)}`);
  eq(R.routeProblems(form({ name: "a".repeat(200), wall: "a".repeat(200), comment: "a".repeat(1000) })), {}, "the limits pass");
  eq(R.routeProblems(form({ name: "a".repeat(201) })), { name: "The name is too long: 201 of 200 characters." }, "name");
  eq(R.routeProblems(form({ wall: "a".repeat(201) })), { wall: "The wall is too long: 201 of 200 characters." }, "wall");
  eq(R.routeProblems(form({ comment: "a".repeat(1001) })), { comment: "The comment is too long: 1001 of 1000 characters." }, "comment");
  eq(R.routeProblems(form({ name: `  ${"a".repeat(200)}  ` })), {}, "white space does not count");
});
await test("R8", "the number of the next route is one more than the highest, as a number; the list is in the order of adding", () => {
  eq(R.nextNumber([]), 1, "none");
  eq(R.nextNumber([`${D}-app-2`, `${D}-app-10`, `${D}-app-9`]), 11, "10 is above 9");
  eq(R.nextNumber([`${D}-tlabc`]), 1, "an id without a number");
  const ids = [`${D}-app-10`, `${D}-tlz`, `${D}-app-2`, `${D}-app-9`, `${D}-8aa`];
  eq(ids.slice().sort(R.byNumber), [`${D}-app-2`, `${D}-app-9`, `${D}-app-10`, `${D}-8aa`, `${D}-tlz`], "order");
  eq(R.readRoutes(ids.map((id) => ({ id, data: R.newRoute(form(), D, id, GYM) }))).map((r) => r.id), [`${D}-app-2`, `${D}-app-9`, `${D}-app-10`, `${D}-8aa`, `${D}-tlz`], "readRoutes");
});
await test("R8", "withRow puts a saved row in the order of adding and replaces the row of the same id", () => {
  const row = (id, name = "x") => ({ ...R.readRoute(id, R.newRoute(form({ name }), D, id, GYM)) });
  const rows = [row(`${D}-app-2`), row(`${D}-app-10`)];
  eq(R.withRow(rows, row(`${D}-app-3`)).map((r) => r.id), [`${D}-app-2`, `${D}-app-3`, `${D}-app-10`], "a new row goes by its number, not as text");
  const same = R.withRow(rows, row(`${D}-app-2`, "changed"));
  eq([same.map((r) => r.id), same[0].name], [[`${D}-app-2`, `${D}-app-10`], "changed"], "the same id is replaced");
  eq(R.withRow(rows, row(`${D}-tlz`)).map((r) => r.id), [`${D}-app-2`, `${D}-app-10`, `${D}-tlz`], "a row without a number comes after them");
  eq(rows.length, 2, "the list that came in is not changed");
});
await test("R8", "a boulder clears the rope; a route keeps it (ropeOf)", () => {
  eq([R.ropeOf({ kind: "boulder", rope: "lead" }), R.ropeOf({ kind: "route", rope: "lead" }), R.ropeOf({ kind: "route", rope: null })], [null, "lead", null], "ropeOf");
});
await test("R12", "a change takes only the fields that the climber changed: the gym, the id, a name with a trailing space and the hex colours stay", () => {
  const stored = { ...R.newRoute(form(), D, `${D}-app-1`, GYM), name: "Route A ", colour: "#008000", colour2: "#FFFFFF", wall_chip: "Wall B", wall: null, extra: { project: true, zlaggable_id: "z1" }, drills: ["d1"], tags: { x: 1 } };
  const row = R.readRoute(stored.id, stored);
  eq(R.changesOf(R.formOf(row), row), {}, "an untouched form changes nothing");
  const f = { ...R.formOf(row), result: "redpoint", tries: "3" };
  const ch = R.changesOf(f, row);
  eq(ch, { result: "redpoint", tries: 3 }, "changes");
  const next = R.applyChanges(stored, ch, stored.id, D);
  eq({ ...next, result: stored.result, tries: stored.tries }, stored, "everything else as stored");
  eq([next.result, next.tries, next.gym, next.gym_slug, next.name, next.colour, next.wall_chip, next.extra], ["redpoint", 3, "Gym A", "nl-gym-a-city-a", "Route A ", "#008000", "Wall B", { project: true, zlaggable_id: "z1" }], "kept");
});
await test("R12", "a changed wall sets wall and clears the wall chip; a changed colour sets the chip and clears the hex colours; a boulder loses its rope; an unknown key is dropped", () => {
  const stored = { ...R.newRoute(form(), D, `${D}-app-1`, GYM), colour: "#008000", wall_chip: "Wall B", wall: null, junk: 1 };
  const row = R.readRoute(stored.id, stored);
  const f = { ...R.formOf(row), wall: "Wall C", colour: "mint", kind: "boulder" };
  const next = R.applyChanges(stored, R.changesOf(f, row), stored.id, D);
  eq([next.wall, next.wall_chip, next.colour_chip, next.colour, next.colour2, next.kind, next.rope], ["Wall C", null, "mint", null, null, "boulder", null], "changed");
  eq("junk" in next, false, "unknown key dropped");
  eq(Object.keys(next).sort(), [...R.ROUTE_KEYS].sort(), "the 23 keys");
});
await test("R13", "a change applies to the document that the transaction reads: a field that another device changed meanwhile stays", () => {
  const stored = R.newRoute(form(), D, `${D}-app-1`, GYM);
  const row = R.readRoute(stored.id, stored);
  const ch = R.changesOf({ ...R.formOf(row), result: "go" }, row);
  const newer = { ...stored, tries: 4, comment: "other device" };
  const next = R.applyChanges(newer, ch, stored.id, D);
  eq([next.result, next.tries, next.comment], ["go", 4, "other device"], "newer values stay");
  eq(R.applyChanges(null, {}, `${D}-app-1`, D).source, "app", "no document gives the empty record");
});
await test("R19", "a malformed stored route shows what can be read, writes one console error, never says undefined; a change keeps what it cannot read", () => {
  const bad = { ...R.newRoute(form(), D, `${D}-app-1`, GYM), rope: "kayak", grade: "17", tries: "many", result: 5, repeat: "yes" };
  delete bad.drills;
  const [row, errs] = quiet(() => R.readRoute(bad.id, bad));
  eq([row.grade, row.num, row.rope, row.tries, row.result, row.repeat], [null, null, null, 1, null, false], "unreadable values are empty");
  eq([row.name, row.wall, row.colour], ["Route A", "Wall C", "green"], "the rest reads");
  eq(row.bad.sort(), ["grade", "repeat", "result", "rope", "tries"], "bad keys");
  eq(errs.length, 1, "one console error");
  const next = R.applyChanges(bad, { name: "New" }, bad.id, D);
  eq([next.rope, next.grade, next.tries, next.name], ["kayak", "17", "many", "New"], "an unreadable value stays as stored");
  eq(next.drills, [], "a missing key is empty");
  eq(quiet(() => R.readRoute("x", "text"))[0], null, "no object");
  eq(quiet(() => R.readRoute("x", [1]))[0], null, "an array");
  eq(quiet(() => R.readRoute("x", null))[1].length, 1, "null is no route and says so");
  eq(JSON.stringify(R.readRoute(bad.id, { ...bad, name: undefined })).includes("undefined"), false, "no undefined");
});
await test("R30", "a stored result \"attempt\" reads as \"go\" without a bad key; a stored \"go\" reads as it is; the form shows the label Go", () => {
  // PROVISIONAL: the reader maps "attempt" until the live migration (scripts/migrate-go.mjs) ran.
  const rec = R.newRoute(form({ result: "flash" }), D, `${D}-app-1`, GYM);
  const [old, errs] = quiet(() => R.readRoute(rec.id, { ...rec, result: "attempt" }));
  eq([old.result, old.bad, errs.length], ["go", [], 0], "attempt reads as go");
  eq(R.readRoute(rec.id, { ...rec, result: "go" }).result, "go", "go reads as go");
  eq(R.RESULTS.map((r) => r[1]), ["Onsight", "Flash", "Redpoint", "Go"], "labels");
  eq(R.formOf(old).result, "go", "the form holds go");
});
await test("R6", "a boulder row has no rope; a wall chip shows as the wall", () => {
  const row = R.readRoute("a", { ...R.newRoute(form(), D, "a", GYM), kind: "boulder", rope: "lead", wall_chip: "Wall B", wall: "x" });
  eq([row.rope, row.wall], [null, "Wall B"], "row");
});
await test("R29", "a route with hex colours and no colour chip reads them as the hex text; a chip wins; the chip colour stays the form colour", () => {
  const base = R.newRoute(form(), D, "a", GYM);
  const hex = (o) => R.readRoute("a", { ...base, colour_chip: null, colour: null, colour2: null, ...o });
  eq([hex({ colour: "#FF0000" }).hex, hex({ colour: "#FF0000", colour2: "#FFFFFF" }).hex, hex({ colour: "#FF0000" }).colour], ["#FF0000", "#FF0000/#FFFFFF", null], "hex, pair, no chip");
  eq(hex({ colour2: "#FFFFFF" }).hex, "#FFFFFF", "the second hex alone");
  eq([hex({}).hex, hex({ colour_chip: "green", colour: "#FF0000" }).hex], [null, null], "none, chip wins");
});
await test("R11", "the messages: a lost connection, another cause, a route that is gone, a failed delete", () => {
  eq(R.describeRouteError("save", { code: "unavailable" }), "Not saved. Check the connection and try again.", "lost");
  eq(R.describeRouteError("save", new Error("x")), "Not saved. Try again later.", "other");
  eq(R.describeRouteError("save", { code: "route-gone" }), "Not saved. This route no longer exists.", "gone");
  eq(R.describeRouteError("delete", { code: "deadline-exceeded" }), "Not deleted. Check the connection and try again.", "delete lost");
  eq(R.describeRouteError("delete", {}), "Not deleted. Try again later.", "delete");
});
await test("R16", "a read waits for the saves of its date, good or failed, and not for the saves of another date; a failure of a view that is gone waits for the next view", async () => {
  const log = [];
  let release;
  const inner = {
    read: async (d) => { log.push(`read ${d}`); return []; },
    add: (d) => new Promise((res, rej) => { log.push(`add ${d}`); release = () => rej(new Error("no")); }),
    change: async () => ({}), remove: async () => {}, walls: async () => [], gyms: async () => [],
  };
  const s = R.orderedRouteStore(inner);
  const added = s.add(D, 1, () => ({})).catch(() => "failed");
  await Promise.resolve();
  const r1 = s.read(D); const r2 = s.read("2026-12-21");
  await new Promise((r) => setTimeout(r, 20));
  eq(log, ["add 2026-12-22", "read 2026-12-21"], "the read of the other date does not wait");
  release();
  await added; await r1; await r2;
  eq(log, ["add 2026-12-22", "read 2026-12-21", "read 2026-12-22"], "the read of the date waited");
  s.reportFailure(D, { what: "save", error: 1 });
  const seen = [];
  s.onFailure((d, f) => { seen.push([d, f.what]); return true; });
  eq(seen, [[D, "save"]], "kept for the next view");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
