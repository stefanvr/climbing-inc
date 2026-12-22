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

// The periods (AN21 to AN28): nine routes on fixed dates, and the plan record of the same climber with test entries. "Today" is
// given to the code, so no check reads the clock. The expected labels and bounds are written out in the checks.
export const PERIOD_NOW = "2026-12-22";
export const PERIOD_ROUTES = [
  r("2025-11-03-app-1", "5c", "lead", "redpoint"),
  r("2026-01-10-app-1", "5a", "top_rope", "onsight"),
  r("2026-04-19-app-1", "6a", "lead", "flash"), // the day before the test of 20 Apr: the first cycle
  r("2026-04-20-app-1", "6a+", "lead", "redpoint"), // on the day of the test: the second cycle
  r("2026-09-06-app-1", "6b", "top_rope", "flash"),
  r("2026-09-07-app-1", "6b+", "lead", "flash"), // on the day of the test of 7 Sep
  r("2026-12-14-app-1", "5c+", "top_rope", "onsight"), // on the day of the latest test: the current cycle
  r("2026-12-20-app-1", "6c", "lead", "onsight"),
  r("2026-12-21-app-1", "6b", "lead", "redpoint", true),
];
// The plan record: three tests, a skip, a note and a test in the future of PERIOD_NOW. Only a test is a test date.
export const PERIOD_PLAN = { strategy: {}, planning: { activations: [], entries: [
  { id: "t-1", kind: "test", from: "2026-09-07" },
  { id: "t-0", kind: "test", from: "2026-04-20", text: "First test" },
  { id: "s-1", kind: "skip", from: "2026-10-05", text: "Away" },
  { id: "t-2", kind: "test", from: "2026-12-14" },
  { id: "n-1", kind: "note", from: "2026-11-02", text: "A note" },
  { id: "t-3", kind: "test", from: "2027-01-04" },
] } };
export const PERIOD_TESTS = ["2026-04-20", "2026-09-07", "2026-12-14"]; // the test dates that count at PERIOD_NOW, in order
