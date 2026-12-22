// The fixture routes of the Stats checks (scenarios/analyse.md, AN1 to AN14): stored route records and the numbers that Stats works out from
// them. Dates are fixed and in the past of any later day. No check reads the clock. The expected values are written out here, not
// computed with the code under test.
const base = { source: "app", source_id: null, kind: "route", tries: 1, name: null, wall: null, colour: null, colour2: null, comment: null, gym: "Gym A", gym_slug: "nl-gym-a-city-a",
  extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: null, colour2_chip: null, drills: [], tags: {} };
export const stored = (id, over) => ({ ...base, id, date: id.slice(0, 10), repeat: false, ...over });
const r = (id, grade, rope, result, repeat = false, over = {}) => stored(id, { grade, rope, result, repeat, ...over });

// Seven routes of a route and a rope (two attempts, one route without a result: it sets Start and is no send), a boulder and a route without a rope, which Stats leaves out.
export const ROUTES = [
  r("2026-03-02-app-1", "5a", "top_rope", "onsight"),
  r("2026-03-02-app-2", "5a", "top_rope", "redpoint", true),
  r("2026-03-09-app-1", "5b", "lead", "flash"),
  r("2026-03-09-app-2", "5b", "lead", "attempt"),
  r("2026-03-09-app-3", "6a+", "top_rope", "attempt"),
  r("2026-02-15-app-1", "4", "top_rope", null), // no result: not a send, in no number but Start
  r("2026-04-01-app-2", "6a", "lead", "redpoint"),
  r("2026-02-01-app-1", "7a", null, "redpoint", false, { kind: "boulder" }), // a boulder: no rope, never counted (earlier than every route, so Start shows that it is left out)
  r("2026-02-02-app-1", "6c", null, "flash"), // a route without a rope: never counted
];
export const items = (routes = ROUTES) => routes.map((x) => ({ id: x.id, data: x }));

export const TILES = [
  ["Feb 2026", "Start"], ["5a", "Highest: top-rope"], ["6a", "Highest: lead"],
  ["4", "Ascents logged"], ["75%", "First sends (3 of 4)"], ["50%", "Lead share (2 of 4)"],
];
// Rows of the table, easiest grade first, top-rope before lead: grade, rope, OS, FL, RP, Att., Sends, First. The route without a result has no row.
export const ROWS = [
  ["5a", "TR", 1, 0, 1, 0, 2, 1],
  ["5b", "Lead", 0, 1, 0, 1, 1, 1],
  ["6a", "Lead", 0, 0, 1, 0, 1, 1],
  ["6a+", "TR", 0, 0, 0, 1, 0, 0],
];
// The same with the repeats hidden: the repeat of 5a is out of the table.
export const ROWS_NO_REPEATS = ROWS.map((x) => (x[0] === "5a" ? ["5a", "TR", 1, 0, 0, 0, 1, 1] : x));
export const ONLY_REPEATS = [r("2026-03-02-app-2", "5a", "top_rope", "redpoint", true)];
