// Drives AN1 to AN12 (scenarios/analyse.md): the pure model of Stats (which routes count, sends, the six tiles, the rows of the
// table, the repeats filter, the pyramid rows, the grade order), without a browser and without Firebase. The module src/stats.ts is
// bundled with vite. The fixture routes are in tests/lib/stats-fixture.mjs. Every date is fixed: no check reads the clock.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ONLY_REPEATS, ROUTES, ROWS, ROWS_NO_REPEATS, TILES, items, stored } from "./lib/stats-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "stats-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "stats.ts", formats: ["es"], fileName: "s" } } });
const S = await import(pathToFileURL(join(out, "s", "s.js")).href);

const errors = [];
console.error = (...a) => { errors.push(a.join(" ")); };
const counted = (routes = ROUTES) => S.statRoutes(items(routes));
const tiles = (st) => st.tiles.map((t) => [t.value, t.label]);
const rows = (st) => st.rows.map((x) => [x.grade, x.rope === "lead" ? "Lead" : "TR", x.os, x.fl, x.rp, x.att, x.sends, x.first]);

await test("AN1", "no counted route gives no stats: no routes, only boulders, only routes without a rope or a grade", () => {
  eq(S.computeStats([], false), null, "no routes");
  eq(S.computeStats(counted([]), false), null, "empty list");
  eq(S.computeStats(counted([ROUTES[7], ROUTES[8]]), false), null, "boulder and ropeless route");
  eq(S.computeStats(counted([stored("2026-03-02-app-1", { grade: null, rope: "lead", result: "flash" })]), false), null, "no grade");
  eq(S.EMPTY, "No stats yet. They appear here once routes are logged.", "empty line");
});
await test("AN2", "a route counts when it has a grade and a rope and is no boulder; the other routes are left out of every number", () => {
  eq(counted().length, 7, "seven counted routes");
  eq(counted().map((x) => x.rope), ["top_rope", "top_rope", "lead", "lead", "top_rope", "top_rope", "lead"], "ropes");
  const st = S.computeStats(counted(), false);
  eq(tiles(st), TILES, "the boulder and the route without a rope change no tile (not Start, not Highest)");
});
await test("AN3", "a send is a route with the result onsight, flash or redpoint: an attempt and a route without a result are none, and no number counts them but Start", () => {
  eq(["onsight", "flash", "redpoint"].map((result) => S.isSend({ result })), [true, true, true], "sends");
  eq(["attempt", null].map((result) => S.isSend({ result })), [false, false], "no sends");
  const st = S.computeStats(counted(), false);
  eq(st.tiles[3].value, "4", "four sends of seven routes");
  eq(rows(st).find((x) => x[0] === "4"), undefined, "the route without a result has no row");
  eq(st.tiles[0].value, "Feb 2026", "but it sets Start");
  const none = S.computeStats(counted([stored("2026-02-15-app-1", { grade: "4", rope: "lead", result: null })]), false);
  eq([tiles(none), none.rows, none.onlyRepeats], [[["Feb 2026", "Start"], ["–", "Highest: top-rope"], ["–", "Highest: lead"], ["0", "Ascents logged"], ["–", "First sends (0 of 0)"], ["–", "Lead share (0 of 0)"]], [], false], "only a route without a result");
});
await test("AN4", "the six tiles, in order, with their values and labels", () => {
  eq(tiles(S.computeStats(counted(), false)), TILES, "tiles");
  eq(S.computeStats(counted(), false).tiles.length, 6, "six");
});
await test("AN5", "Start is the month and year of the first counted route, an attempt and a repeat included", () => {
  const a = (id, over) => stored(id, { grade: "5a", rope: "top_rope", result: "attempt", ...over });
  eq(S.computeStats(counted([a("2027-01-12-app-1", {}), a("2026-11-30-app-1", { repeat: true })]), false).tiles[0], { value: "Nov 2026", label: "Start" }, "start");
  eq(S.computeStats(counted([a("2027-12-31-app-1", {})]), false).tiles[0].value, "Dec 2027", "december");
});
await test("AN6", "Highest is the hardest send of each rope; an attempt does not count; with no send it is a dash", () => {
  const t = tiles(S.computeStats(counted([stored("2026-03-02-app-1", { grade: "6b", rope: "top_rope", result: "attempt" }), stored("2026-03-02-app-2", { grade: "5c+", rope: "top_rope", result: "flash" })]), false));
  eq([t[1], t[2]], [["5c+", "Highest: top-rope"], ["–", "Highest: lead"]], "highest");
});
await test("AN7", "First sends counts the sends that are not repeats, Lead share the lead sends, each with its count and a rounded percent; with no send both are a dash", () => {
  const two = [stored("2026-03-02-app-1", { grade: "5a", rope: "lead", result: "flash" }), stored("2026-03-02-app-2", { grade: "5a", rope: "top_rope", result: "flash", repeat: true }), stored("2026-03-02-app-3", { grade: "5a", rope: "top_rope", result: "onsight", repeat: true })];
  const t = tiles(S.computeStats(counted(two), false));
  eq([t[4], t[5]], [["33%", "First sends (1 of 3)"], ["33%", "Lead share (1 of 3)"]], "one third");
  const att = tiles(S.computeStats(counted([stored("2026-03-02-app-1", { grade: "5a", rope: "lead", result: "attempt" })]), false));
  eq(att.slice(3), [["0", "Ascents logged"], ["–", "First sends (0 of 0)"], ["–", "Lead share (0 of 0)"]], "only an attempt");
  const third = [0, 1].map((n) => stored(`2026-03-02-app-${n + 1}`, { grade: "5a", rope: n ? "lead" : "top_rope", result: "flash" })).concat([stored("2026-03-02-app-3", { grade: "5a", rope: "top_rope", result: "flash" })]);
  eq(tiles(S.computeStats(counted(third), false)).slice(4), [["100%", "First sends (3 of 3)"], ["33%", "Lead share (1 of 3)"]], "100 and 33");
});
await test("AN8", "the table has one row for each grade and rope with a counted route, easiest grade first, top-rope before lead, with OS, FL, RP, attempts, sends and first sends", () => {
  eq(rows(S.computeStats(counted(), false)), ROWS, "rows");
  const row = S.computeStats(counted(), false).rows[3];
  eq(Object.keys(row).sort(), ["att", "first", "fl", "grade", "os", "rope", "rp", "sends"], "keys");
});
await test("AN9", "Hide repeats takes the repeats out of the rows and keeps every tile; when only repeats are logged the rows are empty and the flag onlyRepeats is set", () => {
  const st = S.computeStats(counted(), true);
  eq(rows(st), ROWS_NO_REPEATS, "rows without repeats");
  eq(tiles(st), TILES, "the tiles keep all");
  eq(st.onlyRepeats, false, "not only repeats");
  const only = S.computeStats(counted(ONLY_REPEATS), true);
  eq([only.rows, only.onlyRepeats, only.tiles[3].value], [[], true, "1"], "only repeats");
  eq(S.computeStats(counted(ONLY_REPEATS), false).onlyRepeats, false, "shown repeats");
  eq(S.ONLY_REPEATS, "Only repeats are logged so far.", "the line of the chart");
  eq([S.repeatsLabel(false), S.repeatsLabel(true)], ["Hide repeats", "Show repeats"], "the button");
  const input = JSON.stringify(counted());
  S.computeStats(counted(), true);
  eq(JSON.stringify(counted()), input, "the input stays");
});
await test("AN10", "the pyramid has one row for each grade, hardest first; each side has its segments in the order OS, FL, RP, attempts without the empty ones, and the sends", () => {
  const p = S.pyramidRows(S.computeStats(counted(), false).rows);
  eq(p.map((x) => x.grade), ["6a+", "6a", "5b", "5a"], "grades");
  const seg = (b) => (b ? [b.segments.map((s) => `${s.kind}:${s.n}`), b.sends] : null);
  eq(p.map((x) => [seg(x.lead), seg(x.top)]), [
    [null, [["att:1"], 0]],
    [[["rp:1"], 1], null],
    [[["fl:1", "att:1"], 1], null],
    [null, [["os:1", "rp:1"], 2]],
  ], "sides");
  eq(S.pyramidRows(S.computeStats(counted(), false).rows.slice().reverse()).map((x) => x.grade), ["6a+", "6a", "5b", "5a"], "hardest first whatever the order of the rows");
  eq(S.pyramidRows([]), [], "none");
});
await test("AN11", "grades are in French order: a number, then a, a+, b, b+, c, c+", () => {
  const g = ["6a+", "7", "4c+", "6a", "5c", "4", "4a", "6b+", "2", "4b", "3", "4a+", "6c"];
  eq(g.slice().sort((a, b) => S.gradeRank(a) - S.gradeRank(b)), ["2", "3", "4", "4a", "4a+", "4b", "4c+", "5c", "6a", "6a+", "6b+", "6c", "7"], "order");
});
await test("AN12", "a stored route that the app never writes is read as far as it can be: a bad value is empty and the route stays out when it has no grade or rope", () => {
  errors.length = 0;
  const odd = [{ id: "2026-03-02-app-1", data: { ...stored("2026-03-02-app-1", { grade: "9z", rope: "lead", result: "flash" }) } }, { id: "2026-03-02-app-2", data: "no route" },
    { id: "2026-03-02-app-3", data: { ...stored("2026-03-02-app-3", { grade: "5a", rope: "lead", result: "swim" }) } }];
  const c = S.statRoutes(odd);
  eq(c.map((x) => [x.grade, x.result]), [["5a", null]], "the route with a bad result has no result");
  eq(errors.length, 3, "one console error for each route that holds what the app does not read");
});
await test("AN12", "a route with a date outside the form is counted, and Start ignores it", () => {
  const c = S.statRoutes([{ id: "x-1", data: { ...stored("x-1", { grade: "5a", rope: "lead", result: "flash" }), date: "later" } }, { id: "2026-05-05-app-1", data: stored("2026-05-05-app-1", { grade: "5a", rope: "lead", result: "flash" }) }]);
  eq(c.map((x) => x.date), [null, "2026-05-05"], "dates");
  eq(S.computeStats(c, false).tiles[0].value, "May 2026", "start");
});
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
