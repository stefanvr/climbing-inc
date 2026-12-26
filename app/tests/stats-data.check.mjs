// Drives AN1 to AN12 (scenarios/analyse.md): the pure model of Stats (which routes count, sends, the six tiles, the rows of the
// table, the repeats filter, the pyramid rows, the grade order), without a browser and without Firebase. The module src/stats.ts is
// bundled with vite. The fixture routes are in tests/lib/stats-fixture.mjs. Every date is fixed: no check reads the clock.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ONLY_REPEATS, PERIOD_NOW, PERIOD_PLAN, PERIOD_ROUTES, PERIOD_TESTS, ROUTES, ROWS, ROWS_NO_REPEATS, TILES, items, stored } from "./lib/stats-fixture.mjs";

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
const rows = (st) => st.rows.map((x) => [x.grade, x.rope === "lead" ? "Lead" : "TR", x.os, x.fl, x.rp, x.go, x.sends, x.first]);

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
await test("AN3", "a send is a route with the result onsight, flash or redpoint: a go and a route without a result are none, and no number counts them but Start", () => {
  eq(["onsight", "flash", "redpoint"].map((result) => S.isSend({ result })), [true, true, true], "sends");
  eq(["go", null].map((result) => S.isSend({ result })), [false, false], "no sends");
  const st = S.computeStats(counted(), false);
  eq(st.tiles[3].value, "4", "four sends of seven routes");
  eq(rows(st).find((x) => x[0] === "4"), undefined, "the route without a result has no row");
  eq(st.tiles[0].value, "Feb 2026", "but it sets Start");
  const none = S.computeStats(counted([stored("2026-02-15-app-1", { grade: "4", rope: "lead", result: null })]), false);
  eq([tiles(none), none.rows, none.onlyRepeats], [[["Feb 2026", "Start"], ["–", "Highest: top-rope"], ["–", "Highest: lead"], ["0", "Ascents logged"], ["–", "First sends (0 of 0)"], ["–", "Lead share (0 of 0)"]], [], false], "only a route without a result");
});
await test("AN30", "a stored result \"go\" counts as a go in the table and the pyramid", () => {
  const st = S.computeStats(counted([stored("2026-03-02-app-1", { grade: "5a", rope: "lead", result: "go" })]), false);
  eq(rows(st), [["5a", "Lead", 0, 0, 0, 1, 0, 0]], "table");
});
await test("AN4", "the six tiles, in order, with their values and labels", () => {
  eq(tiles(S.computeStats(counted(), false)), TILES, "tiles");
  eq(S.computeStats(counted(), false).tiles.length, 6, "six");
});
await test("AN5", "Start is the month and year of the first counted route, a go and a repeat included", () => {
  const a = (id, over) => stored(id, { grade: "5a", rope: "top_rope", result: "go", ...over });
  eq(S.computeStats(counted([a("2027-01-12-app-1", {}), a("2026-11-30-app-1", { repeat: true })]), false).tiles[0], { value: "Nov 2026", label: "Start" }, "start");
  eq(S.computeStats(counted([a("2027-12-31-app-1", {})]), false).tiles[0].value, "Dec 2027", "december");
});
await test("AN6", "Highest is the hardest send of each rope; a go does not count; with no send it is a dash", () => {
  const t = tiles(S.computeStats(counted([stored("2026-03-02-app-1", { grade: "6b", rope: "top_rope", result: "go" }), stored("2026-03-02-app-2", { grade: "5c+", rope: "top_rope", result: "flash" })]), false));
  eq([t[1], t[2]], [["5c+", "Highest: top-rope"], ["–", "Highest: lead"]], "highest");
});
await test("AN7", "First sends counts the sends that are not repeats, Lead share the lead sends, each with its count and a rounded percent; with no send both are a dash", () => {
  const two = [stored("2026-03-02-app-1", { grade: "5a", rope: "lead", result: "flash" }), stored("2026-03-02-app-2", { grade: "5a", rope: "top_rope", result: "flash", repeat: true }), stored("2026-03-02-app-3", { grade: "5a", rope: "top_rope", result: "onsight", repeat: true })];
  const t = tiles(S.computeStats(counted(two), false));
  eq([t[4], t[5]], [["33%", "First sends (1 of 3)"], ["33%", "Lead share (1 of 3)"]], "one third");
  const att = tiles(S.computeStats(counted([stored("2026-03-02-app-1", { grade: "5a", rope: "lead", result: "go" })]), false));
  eq(att.slice(3), [["0", "Ascents logged"], ["–", "First sends (0 of 0)"], ["–", "Lead share (0 of 0)"]], "only a go");
  const third = [0, 1].map((n) => stored(`2026-03-02-app-${n + 1}`, { grade: "5a", rope: n ? "lead" : "top_rope", result: "flash" })).concat([stored("2026-03-02-app-3", { grade: "5a", rope: "top_rope", result: "flash" })]);
  eq(tiles(S.computeStats(counted(third), false)).slice(4), [["100%", "First sends (3 of 3)"], ["33%", "Lead share (1 of 3)"]], "100 and 33");
});
await test("AN8", "the table has one row for each grade and rope with a counted route, easiest grade first, top-rope before lead, with OS, FL, RP, go, sends and first sends", () => {
  eq(rows(S.computeStats(counted(), false)), ROWS, "rows");
  const row = S.computeStats(counted(), false).rows[3];
  eq(Object.keys(row).sort(), ["first", "fl", "go", "grade", "os", "rope", "rp", "sends"], "keys");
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
  eq(S.REPEATS_LABEL, "Hide repeats", "the toggle chip keeps one label");
  eq(S.PERIODS.map((x) => [x.label, x.short]), [["All time", "All"], ["Cycle", "Cycle"], ["Quarter", "Q"], ["Year", "Year"]], "the labels and the short names of the period chips");
  const input = JSON.stringify(counted());
  S.computeStats(counted(), true);
  eq(JSON.stringify(counted()), input, "the input stays");
});
await test("AN10", "the pyramid has one row for each grade, hardest first; each side has its segments in the order OS, FL, RP, go without the empty ones, and the sends", () => {
  const p = S.pyramidRows(S.computeStats(counted(), false).rows);
  eq(p.map((x) => x.grade), ["6a+", "6a", "5b", "5a"], "grades");
  const seg = (b) => (b ? [b.segments.map((s) => `${s.kind}:${s.n}`), b.sends] : null);
  eq(p.map((x) => [seg(x.lead), seg(x.top)]), [
    [null, [["go:1"], 0]],
    [[["rp:1"], 1], null],
    [[["fl:1", "go:1"], 1], null],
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

// The periods (AN21 to AN27): bounds, labels, limits and the route filter, on the fixture dates and an injected "today".
const ctxOf = (over = {}) => ({ now: PERIOD_NOW, tests: PERIOD_TESTS, routes: counted(PERIOD_ROUTES), ...over });
const P = (kind, back = 0, over = {}) => { const x = S.period(kind, back, ctxOf(over)); return [x.from, x.to, x.label, x.hasPrev, x.hasNext]; };
const startOf = (kind, back = 0, over = {}) => S.computeStats(S.routesIn(counted(PERIOD_ROUTES), S.period(kind, back, ctxOf(over))), false)?.tiles[0].value;
await test("AN21", "the chips are All time, Cycle, Quarter and Year; Cycle, Quarter and Year step, All time does not; there is no Year to date; Stats opens on the current cycle", () => {
  eq(S.PERIODS.map((x) => x.label), ["All time", "Cycle", "Quarter", "Year"], "chips");
  eq(S.PERIODS.map((x) => x.steps), [false, true, true, true], "which step");
  eq(S.PERIODS.some((x) => x.kind === "ytd"), false, "no year to date");
  eq(S.DEFAULT_PERIOD, "cycle", "default");
  eq(S.period("all", 0, ctxOf()).hasPrev || S.period("all", 0, ctxOf()).hasNext, false, "no stepping");
});
await test("AN22", "a cycle runs from a test entry up to the day before the next one; the current cycle from the latest test up to today; a skip, a note and a test after today start none", () => {
  eq(P("cycle", 0), ["2026-12-14", "2026-12-22", "14 Dec – 22 Dec", true, false], "current");
  eq(P("cycle", 1), ["2026-09-07", "2026-12-13", "7 Sep – 13 Dec", true, true], "one back");
  eq(P("cycle", 2), ["2026-04-20", "2026-09-06", "20 Apr – 6 Sep", true, true], "two back");
  const fromPlan = S.testDates(PERIOD_PLAN);
  eq(fromPlan, [...PERIOD_TESTS, "2027-01-04"], "the plan gives the test dates, sorted, without the skip and the note");
  eq(P("cycle", 0, { tests: fromPlan }), P("cycle", 0), "a test after today starts no cycle");
  eq(P("cycle", 0, { tests: [...PERIOD_TESTS, "2026-12-22"] })[0], "2026-12-22", "a test today starts the current cycle today");
});
await test("AN23", "cycle: before the first test entry the cycle starts at the first logged route; with no test the one cycle runs from the first route", () => {
  eq(P("cycle", 3), ["2025-11-03", "2026-04-19", "3 Nov – 19 Apr", false, true], "before the first test");
  eq(P("cycle", 0, { tests: [] }), ["2025-11-03", "2026-12-22", "3 Nov – 22 Dec", false, false], "no test");
  eq(P("cycle", 0, { tests: ["2025-10-01"] }), ["2025-10-01", "2026-12-22", "1 Oct – 22 Dec", false, false], "a test before the first route");
  eq(P("cycle", 9)[0], "2025-11-03", "a step past the first cycle stays on it");
});
await test("AN24", "Quarter and Year are calendar periods, Year runs from 1 Jan to 31 Dec also in the current year, All time has no bounds", () => {
  eq(P("quarter", 0), ["2026-10-01", "2026-12-31", "Q4 2026", true, false], "this quarter");
  eq(P("quarter", 1), ["2026-07-01", "2026-09-30", "Q3 2026", true, true], "one back");
  eq(P("quarter", 4), ["2025-10-01", "2025-12-31", "Q4 2025", false, true], "a year back");
  eq(P("year", 0), ["2026-01-01", "2026-12-31", "2026", true, false], "this year");
  eq(P("year", 1), ["2025-01-01", "2025-12-31", "2025", false, true], "last year");
  eq(P("all"), [null, null, null, false, false], "all time");
  eq(P("quarter", 0, { now: "2027-01-10" })[2], "Q1 2027", "a quarter across the year change");
});
await test("AN24", "Year on 1 Jan is the new calendar year and counts that day only; on 31 Dec it runs from 1 Jan to 31 Dec of that year", () => {
  const routes = counted([...PERIOD_ROUTES, stored("2027-01-01-app-1", { grade: "5a", rope: "lead", result: "flash" }), stored("2027-01-01-app-2", { grade: "5b", rope: "lead", result: "go" })]);
  const ytd = (now) => { const x = S.period("year", 0, { now, tests: PERIOD_TESTS, routes }); return [x.from, x.to, S.routesIn(routes, x).map((r) => r.date)]; };
  eq(ytd("2027-01-01"), ["2027-01-01", "2027-12-31", ["2027-01-01", "2027-01-01"]], "1 Jan");
  eq(ytd("2026-12-31"), ["2026-01-01", "2026-12-31", ["2026-01-10", "2026-04-19", "2026-04-20", "2026-09-06", "2026-09-07", "2026-12-14", "2026-12-20", "2026-12-21"]], "31 Dec");
});
await test("AN25", "limits: next is disabled at the current period; prev is disabled at the first period with a logged route", () => {
  for (const k of ["cycle", "quarter", "year"]) eq(P(k, 0)[4], false, `${k}: next at the current period`);
  for (const k of ["cycle", "quarter", "year"]) eq(P(k, 1)[4], true, `${k}: next one back`);
  eq([P("quarter", 3)[3], P("quarter", 4)[3], P("year", 0)[3], P("year", 1)[3], P("cycle", 3)[3]], [true, false, true, false, false], "prev");
  eq(P("quarter", 0, { routes: [] })[3], false, "no route, no prev");
});
await test("AN43", "the period logic takes the first day from the context: a first day replaces the first route, and a step past the first period is clamped", () => {
  eq(P("cycle", 0, { routes: [], first: "2026-01-01" }), ["2026-12-14", "2026-12-22", "14 Dec – 22 Dec", true, false], "a first day without routes");
  eq(S.clampBack("cycle", 9, ctxOf()), 3, "cycle: four cycles, the first is 3 back");
  eq(S.clampBack("quarter", 9, ctxOf()), 4, "quarter: Q4 2025 is the first");
  eq(S.clampBack("year", 9, ctxOf()), 1, "year: 2025 is the first");
  eq(S.clampBack("all", 9, ctxOf()), 0, "all time does not step");
  eq(S.clampBack("cycle", 1, ctxOf()), 1, "a step that exists stays");
  eq(S.clampBack("cycle", 5, ctxOf({ routes: [] })), 0, "no first day, no step back");
});
await test("AN26", "everything follows the period: the routes in it, Start is its first route, the repeats filter works inside it; an empty period has no routes", () => {
  const all = counted(PERIOD_ROUTES), inP = (k, b = 0, o = {}) => S.routesIn(all, S.period(k, b, ctxOf(o))).map((x) => x.date);
  eq(inP("cycle", 0), ["2026-12-14", "2026-12-20", "2026-12-21"], "current cycle");
  eq(inP("cycle", 1), ["2026-09-07"], "the test day belongs to the new cycle");
  eq(inP("cycle", 2), ["2026-04-20", "2026-09-06"], "second cycle");
  eq(inP("cycle", 3), ["2025-11-03", "2026-01-10", "2026-04-19"], "first cycle");
  eq(inP("quarter", 1), ["2026-09-06", "2026-09-07"], "Q3");
  eq(inP("year", 1), ["2025-11-03"], "2025");
  eq(inP("year", 0).length, 8, "2026");
  eq(inP("all").length, 9, "all time");
  eq([startOf("cycle"), startOf("quarter", 1), startOf("year", 1), startOf("all")], ["Dec 2026", "Sep 2026", "Nov 2025", "Nov 2025"], "Start is the first route of the period");
  const cur = S.routesIn(all, S.period("cycle", 0, ctxOf()));
  const st = S.computeStats(cur, false), hid = S.computeStats(cur, true);
  eq([tiles(st).map((t) => t[0]), st.rows.length, hid.rows.length, tiles(hid)], [["Dec 2026", "5c+", "6c", "3", "67%", "67%"], 3, 2, tiles(st)], "the current cycle with and without repeats");
  eq(S.routesIn(all, S.period("quarter", 0, ctxOf({ now: "2027-01-10" }))), [], "an empty period has no route");
  eq(S.computeStats([], false), null, "and no stats");
  eq(S.NO_ROUTES, "No routes in this period.", "the line");
  const odd = S.statRoutes([{ id: "x-1", data: { ...stored("x-1", { grade: "5a", rope: "lead", result: "flash" }), date: "later" } }]);
  eq([S.routesIn(odd, S.period("all", 0, ctxOf())).length, S.routesIn(odd, S.period("year", 0, ctxOf())).length], [1, 0], "a route without a date is in All time only");
});
await test("AN27", "the test dates come from the plan record as far as it can be read: a record that is no map, a missing planning, bad dates give none", () => {
  eq(S.testDates(null), [], "no record");
  eq(S.testDates("plan"), [], "not a map");
  eq(S.testDates({ planning: { entries: "x" } }), [], "entries that are no list");
  eq(S.testDates({ planning: { entries: [{ kind: "test", from: "soon" }, null, { kind: "test" }, { kind: "test", from: "2026-05-05" }, { kind: "test", from: "2026-05-05" }] } }), ["2026-05-05"], "bad entries and a double date");
});
await test("AN60", "the chart rows without the goes: the go segment and a grade with only goes leave the chart rows; the table rows and the sends stay", () => {
  const st = S.computeStats(counted(), false);
  const kept = S.diagramRows(st.rows, true);
  eq(kept.map((x) => [x.grade, x.rope, x.os, x.fl, x.rp, x.go, x.sends]), [["5a", "top_rope", 1, 0, 1, 0, 2], ["5b", "lead", 0, 1, 0, 0, 1], ["6a", "lead", 0, 0, 1, 0, 1]], "rows without goes");
  eq(S.diagramRows(st.rows, false), st.rows, "not pressed: all rows");
  eq(rows(st), ROWS, "the table rows stay");
  eq(S.pyramidRows(kept).map((r) => r.grade), ["6a", "5b", "5a"], "pyramid rows");
});
await test("AN61", "only goes: no chart row is left and the line is No sends to show.", () => {
  const st = S.computeStats(counted([ROUTES[3]]), false);
  eq([S.diagramRows(st.rows, true), st.rows.length, S.NO_SENDS], [[], 1, "No sends to show."], "only goes");
});
await test("AN62", "the choice is kept in the storage under its key; a missing, empty or broken value, and a blocked storage, mean not pressed", () => {
  const mem = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
  const st = mem();
  eq([S.DIAGRAM_ONLY_KEY, S.readDiagramOnly(st)], ["climbing-inc.statsDiagramOnly", false], "key and missing value");
  S.keepDiagramOnly(st, true);
  eq([st.m.get("climbing-inc.statsDiagramOnly"), S.readDiagramOnly(st)], ["1", true], "kept");
  S.keepDiagramOnly(st, false);
  eq([st.m.size, S.readDiagramOnly(st)], [0, false], "removed");
  for (const v of ["", "true", "yes", "0", "{"]) { st.setItem(S.DIAGRAM_ONLY_KEY, v); eq(S.readDiagramOnly(st), false, `value ${v}`); }
  const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
  eq(S.readDiagramOnly(blocked), false, "blocked read");
  S.keepDiagramOnly(blocked, true);
  eq(S.readDiagramOnly(null), false, "no storage");
});
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
