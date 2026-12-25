// G6, G7, G10, G14, G16 to G18, G27 to G29 and H7 (scenarios/track/helpers.md): the pure parser of a gym route list and its rules, without a browser.
// src/gym-routes.ts is bundled with Vite and imported here. Set GYM_ROUTES_REAL=<snapshot.json> to also run the
// parser on a real snapshot (it holds the names of setters: never commit it); the counts print and nothing is stored.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { findHits, SPEC_FILES, trackNames } from "./lib/content-names.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const fixture = JSON.parse(readFileSync(new URL("./fixtures/gym-routes-fixture.json", import.meta.url), "utf8"));
const gyms = JSON.parse(readFileSync(new URL("./fixtures/catalog/gyms.json", import.meta.url), "utf8")); // the gym fixture of the Catalog: Gym A has the slug8a of the fixture list

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "gym-routes-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "gym-routes.ts", formats: ["es"], fileName: "gr" } } });
const P = await import(pathToFileURL(join(out, "gr.js")).href);

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const clone = () => structuredClone(fixture);
const NOW = new Date("2026-12-20T12:00:00Z"); // the clock is an argument of the parser (G6): the check sets it
const parse = (d, stored = [], now = NOW) => P.parseImport(typeof d === "string" ? d : JSON.stringify(d), gyms, stored, now);
const KEYS = ["id", "kind", "name", "grade", "sector", "wall", "colour", "colour2", "card_label", "set_at", "expires_at", "height"];

test("G16", "a good text gives a list with the keys source, gym, extracted_at and gym_routes; the gym is the Catalog slug", () => {
  const r = parse(fixture);
  if (!r.ok) throw new Error(r.reason);
  eq(Object.keys(r.list), ["source", "gym", "extracted_at", "gym_routes"], "list keys");
  eq([r.list.source, r.list.gym, r.list.extracted_at], ["8a.nu", "nl-gym-a-city-a", "2026-12-19T17:50:11Z"], "list header");
  eq(r.list.gym_routes.length, 12, "rows");
});
test("G16", "each gym route has exactly the stored keys: no setter, no flag, no 8a.nu wall id", () => {
  const r = parse(fixture);
  for (const g of r.list.gym_routes) eq(Object.keys(g), KEYS, `keys of ${g.id}`);
  if (JSON.stringify(r.list).includes("Test Setter")) throw new Error("the setter is stored");
});
test("G16", "kind replaces discipline; a name is trimmed; a missing value is null", () => {
  const g = parse(fixture).list.gym_routes;
  eq([g[0].kind, g[7].kind], ["rope", "boulder"], "kinds");
  eq(g[1].name, "Test Bravo", "trimmed name");
  eq([g[6].sector, g[6].wall, g[6].card_label, g[6].set_at, g[6].expires_at, g[6].height, g[6].colour2], [null, null, null, null, null, null, null], "nulls");
  eq(g[3].colour2, "#FFFFFF", "colour2");
});
test("G16", "a row without the optional keys parses with nulls", () => {
  const d = clone();
  d.routes = [{ id: 1, discipline: "rope", name: "Bare", grade: "4a" }];
  const g = parse(d).list.gym_routes[0];
  eq(Object.keys(g), KEYS, "keys");
  eq([g.sector, g.colour, g.height], [null, null, null], "nulls");
});
test("G17", "the order of the import stays", () => {
  eq(parse(fixture).list.gym_routes.map((g) => g.id), fixture.routes.map((r) => r.id), "ids");
});
test("G17", "a lower-case colour is stored in capitals; text from the text stays a string", () => {
  const d = clone();
  d.routes[0].colour = "#ffaa00";
  eq(parse(d).list.gym_routes[0].colour, "#FFAA00", "colour");
  eq(parse(fixture).list.gym_routes[11].name, "<b>Test</b> & <img src=x onerror=alert(1)>", "name");
});

const refuse = (id, msg, mutate, word, stored = []) => test(id, `refused: ${msg}`, () => {
  const d = clone();
  const text = mutate(d) ?? d;
  const r = parse(text, stored);
  if (r.ok) throw new Error("accepted");
  if (!r.reason.includes(word)) throw new Error(`reason "${r.reason}" lacks "${word}"`);
});
refuse("G6", "the text is not JSON", () => "this is { not json", "not JSON");
refuse("G6", "an empty text", () => "  ", "not JSON");
refuse("G6", "JSON that is not an object", () => "[1,2]", "not a gym route list");
refuse("G6", "another source", (d) => { d.source = "other"; }, "not a gym route list");
refuse("G6", "no extracted_at", (d) => { delete d.extracted_at; }, "not a gym route list");
refuse("G6", "an extracted_at that is not a date", (d) => { d.extracted_at = "yesterday"; }, "not a gym route list");
refuse("G6", "no routes list", (d) => { d.routes = "x"; }, "not a gym route list");
refuse("G6", "no missing list", (d) => { delete d.missing; }, "not a gym route list");
refuse("G6", "a gym that the Catalog does not link", (d) => { d.gym = "xx-unknown"; }, "xx-unknown");
refuse("G6", "a missing list that is not empty (boulders)", (d) => { d.missing = ["boulder"]; }, "boulders");
refuse("G6", "a missing list that is not empty (both)", (d) => { d.missing = ["rope", "boulder"]; }, "ropes and boulders");
refuse("G6", "no gym routes", (d) => { d.routes = []; }, "no gym routes");
refuse("G6", "more than 400 gym routes", (d) => { d.routes = Array.from({ length: 401 }, (_, i) => ({ ...d.routes[0], id: i + 1 })); }, "more than 400");
test("G6", "400 gym routes pass", () => {
  const d = clone();
  d.routes = Array.from({ length: 400 }, (_, i) => ({ ...d.routes[0], id: i + 1 }));
  if (!parse(d).ok) throw new Error("refused");
});
refuse("G6", "a row that is not an object", (d) => { d.routes[2] = 5; }, "Row 3");
refuse("G6", "a row without an id", (d) => { delete d.routes[0].id; }, "Row 1");
refuse("G6", "an id that is not a whole number", (d) => { d.routes[4].id = 1.5; }, "Row 5");
refuse("G6", "a repeated id", (d) => { d.routes[1].id = d.routes[0].id; }, "Row 2");
refuse("G6", "a discipline that is not rope or boulder", (d) => { d.routes[0].discipline = "trad"; }, "Row 1");
refuse("G6", "an empty name", (d) => { d.routes[0].name = "  "; }, "Row 1");
refuse("G6", "a name that is not a text", (d) => { d.routes[0].name = 7; }, "Row 1");
refuse("G6", "an empty grade", (d) => { d.routes[3].grade = ""; }, "Row 4");
refuse("G6", "a height that is not a number", (d) => { d.routes[0].height = "15"; }, "Row 1");
refuse("G6", "a negative height", (d) => { d.routes[0].height = -1; }, "Row 1");
refuse("G6", "a wall that is not a text", (d) => { d.routes[0].wall = 3; }, "Row 1");
refuse("G6", "a set date that is not a date", (d) => { d.routes[0].set_at = "soon"; }, "Row 1");
refuse("G6", "an end date that is not a date", (d) => { d.routes[0].expires_at = "2027-13-45T00:00:00Z"; }, "Row 1");
refuse("G6", "an import date older than the stored list", () => undefined, "older", [{ gym: "nl-gym-a-city-a", extracted_at: "2026-12-20T08:00:00Z" }]);
test("G6", "a newer stored list of another gym does not block the import", () => {
  if (!parse(fixture, [{ gym: "nl-other-gym", extracted_at: "2030-01-01T00:00:00Z" }]).ok) throw new Error("refused");
});
test("G6", "an import with the same date as the stored list, or a newer one, passes", () => {
  if (!parse(fixture, [{ gym: "nl-gym-a-city-a", extracted_at: "2026-12-19T17:50:11Z" }]).ok) throw new Error("same date refused");
  if (!parse(fixture, [{ gym: "nl-gym-a-city-a", extracted_at: "2026-11-01T00:00:00Z" }]).ok) throw new Error("newer refused");
});

// G6, F1: a wrong clock must not lock a gym. An import date more than one day after now is refused.
refuse("G6", "an import date more than one day in the future", (d) => { d.extracted_at = "2026-12-21T12:00:01Z"; }, "clock");
refuse("G6", "an import date far in the future", (d) => { d.extracted_at = "2099-01-01T00:00:00Z"; }, "clock");
test("G6", "an import date exactly one day after now passes", () => {
  const d = clone();
  d.extracted_at = "2026-12-21T12:00:00Z";
  if (!parse(d).ok) throw new Error("refused");
});
test("G6", "the clock is the argument, not the real time", () => {
  const d = clone(); // 2026-12-19
  if (parse(d, [], new Date("2026-12-10T00:00:00Z")).ok) throw new Error("accepted with a clock before the date");
  if (!parse(d, [], new Date("2026-12-19T18:00:00Z")).ok) throw new Error("refused with a clock after the date");
});

// G6, F2: a list that would pass the parser but not Firestore (1 MiB per document) has its own reason.
const big = (n, len) => (d) => { d.routes = Array.from({ length: n }, (_, i) => ({ ...d.routes[0], id: i + 1, name: "N".repeat(len) + i })); };
refuse("G6", "a list whose stored size is above the limit (400 gym routes of 2500 characters)", big(400, 2500), "too large");
test("G6", "the size reason does not blame the connection, and the limit is below 1 MiB", () => {
  const d = clone(); big(400, 2500)(d);
  const r = parse(d);
  if (r.ok || /connection/i.test(r.reason)) throw new Error(r.ok ? "accepted" : r.reason);
  if (!(P.MAX_LIST_BYTES < 1048576 * 0.9)) throw new Error(`limit ${P.MAX_LIST_BYTES}`);
});
test("G6", "400 gym routes of 1000 characters (about 0.4 MB) pass", () => {
  const d = clone(); big(400, 1000)(d);
  if (!parse(d).ok) throw new Error("refused");
});

// G6, F2: one fixed form of extracted_at, so that a string compare (the rules) and a time compare agree.
test("G16", "extracted_at is stored with whole seconds and Z, also when the text has fractions", () => {
  for (const [given, stored] of [["2026-12-19T17:50:11Z", "2026-12-19T17:50:11Z"], ["2026-12-19T17:50:11.5Z", "2026-12-19T17:50:11Z"], ["2026-12-19T17:50:11.999999Z", "2026-12-19T17:50:11Z"]]) {
    const d = clone(); d.extracted_at = given;
    const r = parse(d);
    if (!r.ok) throw new Error(r.reason);
    eq(r.list.extracted_at, stored, `stored form of ${given}`);
  }
});
test("G6", "an import with fractions of a second and the same second as the stored list passes", () => {
  const d = clone(); d.extracted_at = "2026-12-19T17:50:11.5Z";
  if (!parse(d, [{ gym: "nl-gym-a-city-a", extracted_at: "2026-12-19T17:50:11Z" }]).ok) throw new Error("refused");
  d.extracted_at = "2026-12-19T17:50:10.9Z";
  if (parse(d, [{ gym: "nl-gym-a-city-a", extracted_at: "2026-12-19T17:50:11Z" }]).ok) throw new Error("an older second passed");
});

// G6, F5: a date that does not exist is refused.
refuse("G6", "an import date that does not exist (30 Feb)", (d) => { d.extracted_at = "2026-02-30T00:00:00Z"; }, "not a gym route list");
refuse("G6", "an import date of 29 Feb in a year without it", (d) => { d.extracted_at = "2027-02-29T00:00:00Z"; }, "not a gym route list");
refuse("G6", "an import date with hour 24", (d) => { d.extracted_at = "2026-12-19T24:00:00Z"; }, "not a gym route list");
refuse("G6", "a set date that does not exist (31 Apr)", (d) => { d.routes[0].set_at = "2026-04-31T00:00:00Z"; }, "Row 1");
refuse("G6", "an end date that does not exist (30 Feb)", (d) => { d.routes[0].expires_at = "2026-02-30T00:00:00Z"; }, "Row 1");
test("G6", "29 Feb of a leap year passes", () => {
  const d = clone(); d.routes[0].set_at = "2028-02-29T00:00:00Z";
  if (!parse(d).ok) throw new Error("refused");
});

// G8, F2: the message of a failed write names its cause.
test("G8", "the message of a failed save: connection, a newer stored list, or no cause", () => {
  const msg = (e) => P.describeSaveError(e);
  if (!msg({ code: "unavailable" }).includes("Check the connection and try again.")) throw new Error(msg({ code: "unavailable" }));
  if (!msg({ code: "deadline-exceeded" }).includes("Check the connection and try again.")) throw new Error("deadline");
  if (!/newer list/.test(msg({ code: P.STORED_NEWER }))) throw new Error(msg({ code: P.STORED_NEWER }));
  for (const e of [{ code: "permission-denied" }, { code: "invalid-argument" }, new Error("x"), "x", null]) {
    const m = msg(e);
    if (/connection|newer/i.test(m) || !m.startsWith("The list was not saved.")) throw new Error(`${JSON.stringify(e)}: ${m}`);
  }
  if (/connection/.test(msg({ code: P.STORED_NEWER }))) throw new Error("newer blames the connection");
});

for (const bad of ["red", "#FFF", "#GGGGGG", "FFFFFF", "#FFFFFFF", "rgb(0,0,0)", "url(x)", "#FFFFFF; x", "javascript:1"]) {
  refuse("G7", `a colour that is not #RRGGBB: ${bad}`, (d) => { d.routes[0].colour = bad; }, "Row 1");
  refuse("G7", `a second colour that is not #RRGGBB: ${bad}`, (d) => { d.routes[0].colour2 = bad; }, "Row 1");
}

test("G10", "a gym route shows through its end date and hides from the next day; no end date shows", () => {
  const g = parse(fixture).list.gym_routes;
  const shown = (i, today) => P.isShown(g[i], today);
  eq([shown(4, "2026-12-19"), shown(4, "2026-12-20")], [true, false], "ended 19 Dec");
  eq([shown(5, "2026-12-20"), shown(5, "2026-12-21")], [true, false], "ends 20 Dec");
  eq([shown(6, "2031-01-01")], [true], "no end date");
  eq([shown(10, "2026-11-06"), shown(10, "2026-11-07")], [true, false], "ended 6 Nov");
});

test("G10", "shownRoutes keeps the gym routes that show on the day, in the order of the list", () => {
  const g = parse(fixture).list.gym_routes;
  eq(P.shownRoutes(g, "2026-12-19").length, 11, "19 Dec: all but the one ended 6 Nov");
  eq(P.shownRoutes(g, "2026-12-20").map((r) => r.name).includes("Test Echo"), false, "20 Dec: Echo (ended 19 Dec) is hidden");
  eq(P.shownRoutes(g, "2026-12-20").map((r) => r.name).includes("Test Foxtrot"), true, "20 Dec: Foxtrot (ends 20 Dec) shows");
  eq(P.shownRoutes(g, "2026-12-21").map((r) => r.id), g.filter((r) => r.id !== 900005 && r.id !== 900006 && r.id !== 900011).map((r) => r.id), "21 Dec");
  eq(g.length, 12, "the stored list is not changed");
});
test("G10", "defaultKind: rope when any shown gym route is a rope, else boulder", () => {
  const g = parse(fixture).list.gym_routes;
  eq(P.defaultKind(g, "2026-12-20"), "rope", "ropes show");
  const boulders = g.filter((r) => r.kind === "boulder");
  eq(P.defaultKind(boulders, "2026-12-20"), "boulder", "boulders only");
  eq(P.defaultKind([], "2026-12-20"), "boulder", "empty list");
  const endedRopes = [...boulders, ...g.filter((r) => r.kind === "rope" && r.expires_at && r.expires_at < "2026-12-20")];
  eq(P.defaultKind(endedRopes, "2026-12-20"), "boulder", "the ropes have ended");
  eq(P.defaultKind(endedRopes, "2026-12-19"), "rope", "a rope shows through its end date");
});
test("G11", "routeListView counts the shown ropes and boulders, lists the walls of the kind in order of first appearance and the known grades lowest first", () => {
  const g = parse(fixture).list.gym_routes;
  const v = P.routeListView(g, "2026-12-20", "rope", null, null);
  eq([v.ropes, v.boulders], [6, 4], "counts");
  eq(v.walls, ["Wall 1", "Wall 2", "Wall 3"], "rope walls");
  eq(v.grades, ["3", "4c", "5a", "5a+", "6a", "6b+"], "rope grades");
  eq(v.visible.map((r) => r.name), ["Test Alpha", "Test Bravo", "Test Charlie", "Test Delta", "Test Foxtrot", "Test Golf"], "rows in import order");
  const b = P.routeListView(g, "2026-12-20", "boulder", null, null);
  eq(b.grades, ["5", "5+", "6A", "6B"], "boulder grades");
  eq(b.walls, ["Boulder Wall 1"], "boulder walls");
  eq(b.visible.length, 4, "boulder rows");
  eq(P.routeListView(g, "2026-12-19", "rope", null, null).visible.length, 7, "a gym route shows through its end date");
});
test("G10", "importCounts: the shown ropes, the shown boulders and the gym routes hidden after their end date", () => {
  const g = parse(fixture).list.gym_routes;
  eq(P.importCounts(g, "2026-12-20"), { ropes: 6, boulders: 4, hidden: 2 }, "counts on 2026-12-20");
  eq(P.importCounts(g, "2026-12-19"), { ropes: 7, boulders: 4, hidden: 1 }, "a gym route shows through its end date");
  eq(P.importCounts([], "2026-12-20"), { ropes: 0, boulders: 0, hidden: 0 }, "no gym routes");
});
test("G11", "routeListView filters by wall and by max grade; no wall and no grade means all; a gym route with an unknown grade fails a max grade", () => {
  const g = parse(fixture).list.gym_routes;
  const names = (wall, max, kind = "rope") => P.routeListView(g, "2026-12-20", kind, wall, max).visible.map((r) => r.name);
  eq(names("Wall 2", null), ["Test Charlie", "Test Delta"], "wall");
  eq(names("Wall 2", "5a"), ["Test Delta"], "wall and grade");
  eq(names(null, "5a"), ["Test Alpha", "Test Delta", "Test Golf"], "grade only, up to 5a");
  eq(names(null, "5+", "boulder").length, 2, "boulders up to 5+");
  eq(names("Nowhere", null), [], "no match");
  const odd = [{ ...g[0], id: 1, grade: "x" }, { ...g[0], id: 2, grade: "4a" }];
  eq(P.routeListView(odd, "2026-12-20", "rope", null, "6a").visible.map((r) => r.id), [2], "unknown grade fails a max grade");
  eq(P.routeListView(odd, "2026-12-20", "rope", null, null).visible.map((r) => r.id), [1, 2], "unknown grade passes without a max grade");
  eq(P.routeListView(odd, "2026-12-20", "rope", null, null).grades, ["4a"], "unknown grade is no option");
});

test("G18", "the grade order: 4a < 4b < 4c < 5a < 5a+ < 6a and 5 < 5+ < 6A < 6A+ < 6B", () => {
  const order = ["2", "3", "4a", "4b", "4c", "5a", "5a+", "6a", "6a+", "6b", "6b+", "7a", "8a"];
  eq([...order].reverse().sort((a, b) => P.gradeKey(a) - P.gradeKey(b)), order, "rope order");
  const font = ["3", "4", "5", "5+", "6A", "6A+", "6B", "6B+", "6C", "7A"];
  eq([...font].reverse().sort((a, b) => P.gradeKey(a) - P.gradeKey(b)), font, "font order");
  eq([P.gradeKey("x"), P.gradeKey(""), P.gradeKey(null)], [null, null, null], "unknown grades");
});

test("G12", "a colour name for the text alternative", () => {
  eq([P.colourName("#FFFFFF"), P.colourName("#000000"), P.colourName("#FF0000"), P.colourName("#FFFF00"), P.colourName("#0000FF"), P.colourName("#008000"), P.colourName("#FF69B4"), P.colourName("#FFA500"), P.colourName("#9400D3"), P.colourName("#808080"), P.colourName("#32CD32"), P.colourName("#76D2B6")],
    ["white", "black", "red", "yellow", "blue", "green", "pink", "orange", "purple", "grey", "light green", "turquoise"], "names");
});

if (process.env.GYM_ROUTES_REAL) {
  test("G17", `the real snapshot parses (local only: ${process.env.GYM_ROUTES_REAL})`, () => {
    const text = readFileSync(process.env.GYM_ROUTES_REAL, "utf8");
    const r = parse(text);
    if (!r.ok) throw new Error(r.reason);
    const count = (k) => r.list.gym_routes.filter((g) => g.kind === k).length;
    const today = process.env.GYM_ROUTES_TODAY ?? "2026-12-20";
    const hidden = r.list.gym_routes.filter((g) => !P.isShown(g, today)).length;
    if (JSON.stringify(r.list).includes('"setter"')) throw new Error("setter stored");
    console.log(`     real snapshot: ${count("rope")} ropes, ${count("boulder")} boulders, ${hidden} hidden on ${today}, stored size ${JSON.stringify(r.list).length} bytes`);
  });
}

// G14, G28, G29: the logs of the climber and the best result of each gym route.
const stored = (id, over = {}, extra = {}) => ({ id: `2026-12-1${id % 10}-app-${id}`, data: { kind: "route", rope: "top_rope", result: "flash", extra: { project: false, zlaggable_id: null, ...extra }, ...over } });
const RAW = [
  stored(1, { result: "flash" }, { zlaggable_id: 900001 }),
  stored(2, { result: "go" }, { zlaggable_id: 900001 }),
  stored(3, { rope: "lead", result: "go" }, { zlaggable_id: 900001 }),
  stored(4, { result: "go", name: "Test Alpha", grade: "4c" }, { zlaggable_id: 900002 }),
  stored(5, { rope: "lead", result: "redpoint" }, { zlaggable_id: 900003 }),
  stored(6, { rope: "lead", result: "onsight" }, { zlaggable_id: 900003 }),
  stored(7, { result: null }, { zlaggable_id: 900004 }),
  stored(8, { kind: "boulder", rope: null, result: "redpoint" }, { zlaggable_id: 900008 }),
  stored(9, { kind: "boulder", rope: null, result: "flash" }, { zlaggable_id: 900008 }),
  stored(10, { kind: "boulder", rope: null, result: "go" }, { zlaggable_id: 900009 }),
  stored(11, { result: "onsight", name: "Test Bravo", grade: "6a" }, {}),
  stored(12, { result: "onsight" }, { zlaggable_id: "900002" }),
  { id: "x", data: "no route" },
];
test("G14", "a log belongs to a gym route only by its 8a.nu id; a log without that id, or with a text id, belongs to none", () => {
  const logs = P.gymLogs(RAW);
  eq(logs.map((l) => l.gymRouteId), [900001, 900001, 900001, 900002, 900003, 900003, 900004, 900008, 900008, 900009], "ids");
  const g = (id, kind = "rope") => ({ id, kind });
  eq([P.routeResult(g(900001), logs).logs, P.routeResult(g(900002), logs).logs, P.routeResult(g(900004), logs).logs, P.routeResult(g(900005), logs).logs], [3, 1, 1, 0], "counts");
});
test("G28", "best result of each rope: OS > FL > RP > Att.; top-rope first; pill texts (the result label alone)", () => {
  const logs = P.gymLogs(RAW);
  const pills = (id, kind = "rope") => P.routeResult({ id, kind }, logs).pills.map((p) => p.text);
  eq(pills(900001), ["FL", "Go"], "two ropes");
  eq(pills(900002), ["Go"], "attempt only");
  eq(pills(900003), ["OS"], "onsight beats redpoint");
  eq(pills(900004), [], "a log without a result gives no pill");
  eq(pills(900005), [], "no logs");
  eq(pills(900008, "boulder"), ["FL"], "a boulder has one pill with the result alone");
  eq(P.routeResult({ id: 900001, kind: "rope" }, logs).pills.map((p) => p.words), ["top-rope flash", "lead go"], "words");
  const order = ["go", "redpoint", "flash", "onsight"];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const l = [{ gymRouteId: 1, rope: "lead", result: order[i] }, { gymRouteId: 1, rope: "lead", result: order[j] }];
    eq(P.routeResult({ id: 1, kind: "rope" }, l).pills[0].result, order[Math.max(i, j)], `best of ${order[i]} and ${order[j]}`);
  }
});
test("G32", "a stored log with the result \"go\" shows the pill Go; a stored result \"attempt\" is no result", () => {
  const raw = [stored(1, { result: "go" }, { zlaggable_id: 900001 }), stored(2, { rope: "lead", result: "go" }, { zlaggable_id: 900001 })];
  eq(P.routeResult({ id: 900001, kind: "rope" }, P.gymLogs(raw)).pills.map((p) => [p.text, p.words]), [["Go", "top-rope go"], ["Go", "lead go"]], "pills");
  const old = [stored(1, { result: "attempt" }, { zlaggable_id: 900001 })];
  eq(P.routeResult({ id: 900001, kind: "rope" }, P.gymLogs(old)).pills, [], "attempt gives no pill");
});
test("G29", "Not sent only hides each gym route with OS, FL or RP on any rope; attempts only and no logs stay; it works with the other filters", () => {
  const logs = P.gymLogs(RAW);
  const list = P.parseImport(JSON.stringify(fixture), gyms, [], NOW).list.gym_routes;
  const ids = (kind, wall, max, notSent) => P.routeListView(list, "2026-12-20", kind, wall, max, logs, notSent).visible.map((g) => g.id);
  eq(ids("rope", null, null, false).slice(0, 4), [900001, 900002, 900003, 900004], "all without the chip");
  eq(ids("rope", null, null, true).slice(0, 2), [900002, 900004], "sent hidden: 900001 FL, 900003 OS");
  eq(ids("rope", "Wall 1", null, true), [900002], "with a wall");
  eq(ids("rope", null, "4c", true).includes(900001), false, "with a max grade");
  eq(ids("boulder", null, null, true).includes(900008), false, "boulder sent hidden");
  eq(ids("boulder", null, null, true).includes(900009), true, "boulder with attempts only stays");
  eq(P.routeListView(list, "2026-12-20", "rope", null, null, null, true).visible.length, ids("rope", null, null, false).length, "no logs list: no filter effect");
});

test("H7", "startWall: the wall chosen last applies only when the shown gym routes of the kind have it", () => {
  eq(P.startWall(["Wall 1", "Wall 2"], "Wall 2"), "Wall 2", "a wall of the list");
  eq(P.startWall(["Wall 1", "Wall 2"], "Wall 3"), null, "a wall that the list lacks");
  eq(P.startWall(["Wall 1"], null), null, "no choice yet");
  eq(P.startWall([], "Wall 1"), null, "no walls");
});

// G27 (P1): the Track specs and scenarios (Today has T50) name no item of the real content data. The names are read from the data.
test("G27", "the Track specs and scenarios name no gym, location, skill, drill, exercise, wall or route of the data", () => {
  const hits = findHits(SPEC_FILES.track, trackNames());
  if (hits.length) throw new Error(`${hits.length} hits: ${hits.join("; ")}`);
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
