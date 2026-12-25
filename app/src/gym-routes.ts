// Gym route lists (scenarios/track/, G4 to G7, G10, G14, G16 to G18, G28, G29). Pure functions, no DOM: the text of the
// bookmarklet comes in, a list for the climber's data goes out. The text is untrusted: every value is checked,
// only the stored keys are copied, and nothing else (a setter, a flag) is kept.
export type Kind = "rope" | "boulder";
export interface GymRoute {
  id: number; kind: Kind; name: string; grade: string;
  sector: string | null; wall: string | null; colour: string | null; colour2: string | null; card_label: string | null;
  set_at: string | null; expires_at: string | null; height: number | null;
}
export interface GymRouteList { source: "8a.nu"; gym: string; extracted_at: string; gym_routes: GymRoute[] }
export type ImportResult = { ok: true; list: GymRouteList } | { ok: false; reason: string };

// The security rules hold the same bound (app/firestore.rules). 176 gym routes are about 43 kB; 400 stay far below 1 MiB.
export const MAX_GYM_ROUTES = 400;
// A document holds at most 1 MiB in Firestore. The stored list (as JSON) stays below this limit, so that 400 long
// rows are refused with their own reason and not as a failed write. The margin covers the way Firestore counts a field.
export const MAX_LIST_BYTES = 800_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
// A date and a time that exist: 30 Feb and 24:00 are refused, because the date does not roll over (as isDate in plan-rules.mjs).
const isDateTime = (v: unknown): v is string => {
  if (typeof v !== "string" || !DATE_TIME.test(v)) return false;
  const t = Date.parse(v);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 19) === v.slice(0, 19);
};
// The stored form of the import date: whole seconds and Z. The rules compare it as a text, the app compares it as a
// text too, so the order is the order of time.
const wholeSeconds = (v: string): string => new Date(Date.parse(v)).toISOString().slice(0, 19) + "Z";
const COLOUR = /^#[0-9A-Fa-f]{6}$/;

const NOT_A_LIST = "This text is not a gym route list from the bookmarklet.";

// One row of the text. Returns the stored gym route, or the reason that names the problem.
function parseRow(v: unknown): GymRoute | string {
  if (!isObject(v)) return "it is not an object";
  if (!(typeof v.id === "number" && Number.isInteger(v.id) && v.id > 0)) return "the id is not a whole number above 0";
  if (v.discipline !== "rope" && v.discipline !== "boulder") return "the discipline is not rope or boulder";
  if (!isText(v.name)) return "the name is not a text";
  if (!isText(v.grade)) return "the grade is not a text";
  const text = (k: string): string | null | undefined => {
    const x = v[k];
    if (x === undefined || x === null) return null;
    return typeof x === "string" ? x : undefined;
  };
  const sector = text("sector"), wall = text("wall"), card = text("card_label");
  if (sector === undefined) return "the sector is not a text";
  if (wall === undefined) return "the wall is not a text";
  if (card === undefined) return "the card label is not a text";
  const colour = (k: string): string | null | undefined => {
    const x = v[k];
    if (x === undefined || x === null) return null;
    return typeof x === "string" && COLOUR.test(x) ? x.toUpperCase() : undefined;
  };
  const c1 = colour("colour"), c2 = colour("colour2");
  if (c1 === undefined) return "the colour is not #RRGGBB";
  if (c2 === undefined) return "the second colour is not #RRGGBB";
  const date = (k: string): string | null | undefined => {
    const x = v[k];
    if (x === undefined || x === null) return null;
    return isDateTime(x) ? x : undefined;
  };
  const setAt = date("set_at"), endAt = date("expires_at");
  if (setAt === undefined) return "the set date is not a date";
  if (endAt === undefined) return "the end date is not a date";
  const h = v.height;
  if (!(h === undefined || h === null || (typeof h === "number" && Number.isFinite(h) && h >= 0))) return "the height is not a number";
  return {
    id: v.id, kind: v.discipline, name: v.name.trim(), grade: v.grade.trim(), sector, wall, colour: c1, colour2: c2, card_label: card,
    set_at: setAt, expires_at: endAt, height: typeof h === "number" ? h : null,
  };
}

const KIND_WORDS: Record<string, string> = { rope: "ropes", boulder: "boulders" };

// G4 to G7: the text of the bookmarklet becomes a list of the Catalog gym, or a reason in plain words.
// `gyms` is the Catalog gym list (the link is `slug8a`). `stored` holds the stored lists; the one of the same gym counts.
// `now` is the clock: an import date more than one day after it is refused, so that a wrong clock cannot lock a gym.
export function parseImport(text: string, gyms: { slug: string; slug8a?: string }[], stored: { gym: string; extracted_at: string }[], now: Date): ImportResult {
  const no = (reason: string): ImportResult => ({ ok: false, reason });
  let data: unknown;
  try { data = JSON.parse(text); } catch { return no("The text is not JSON. Run the bookmarklet on 8a.nu and paste its text here."); }
  if (!isObject(data) || data.source !== "8a.nu" || !isText(data.gym) || !isDateTime(data.extracted_at) || !Array.isArray(data.missing) || !Array.isArray(data.routes)) return no(NOT_A_LIST);
  const extractedAt = wholeSeconds(data.extracted_at);
  if (Date.parse(extractedAt) > now.getTime() + DAY_MS) return no(`The date of this list (${extractedAt.slice(0, 10)}) is more than a day ahead. Check the clock of the device that ran the bookmarklet.`);
  const gym = gyms.find((g) => g.slug8a === data.gym);
  if (!gym) return no(`The gym "${data.gym}" on 8a.nu is not linked to a gym of the Catalog.`);
  if (data.missing.length) {
    const words = data.missing.map((m) => (typeof m === "string" ? KIND_WORDS[m] ?? m : "gym routes"));
    return no(`8a.nu did not give the ${words.join(" and ")} of this gym. Run the bookmarklet again.`);
  }
  if (!data.routes.length) return no("The list has no gym routes.");
  if (data.routes.length > MAX_GYM_ROUTES) return no(`The list has more than ${MAX_GYM_ROUTES} gym routes.`);
  const rows: GymRoute[] = [];
  const ids = new Set<number>();
  for (let i = 0; i < data.routes.length; i++) {
    const row = parseRow(data.routes[i]);
    if (typeof row === "string") return no(`Row ${i + 1} is not valid: ${row}.`);
    if (ids.has(row.id)) return no(`Row ${i + 1} is not valid: the id ${row.id} repeats.`);
    ids.add(row.id);
    rows.push(row);
  }
  const list: GymRouteList = { source: "8a.nu", gym: gym.slug, extracted_at: extractedAt, gym_routes: rows };
  if (new TextEncoder().encode(JSON.stringify(list)).length > MAX_LIST_BYTES) return no(`This list is too large to store: it holds more than ${MAX_LIST_BYTES / 1000} kB of text. Run the bookmarklet again, or look for very long texts.`);
  const old = stored.find((l) => l.gym === gym.slug);
  if (old && extractedAt < old.extracted_at) return no(`This list is older than the stored list of this gym (${old.extracted_at.slice(0, 10)}).`);
  return { ok: true, list };
}

// G8: the code of a failed save that means "a newer list is stored". The transaction in main.ts throws it.
export const STORED_NEWER = "stored-newer";

// G8: the message of a failed save names the cause that it knows: the connection, or a newer stored list.
// Any other failure gets no cause.
export function describeSaveError(e: unknown): string {
  const code = typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "";
  if (code === STORED_NEWER) return "The list was not saved. A newer list of this gym is stored.";
  if (code === "unavailable" || code === "deadline-exceeded") return "The list was not saved. Check the connection and try again.";
  return "The list was not saved. Try again later.";
}

// G10: a gym route shows through its end date (YYYY-MM-DD) and hides from the next day. No end date: it shows.
export function isShown(r: Pick<GymRoute, "expires_at">, today: string): boolean {
  return r.expires_at === null || r.expires_at.slice(0, 10) >= today;
}

// G10: the gym routes of a list that show today.
export const shownRoutes = (routes: GymRoute[], today: string): GymRoute[] => routes.filter((r) => isShown(r, today));

// G10: the counts of the import status: the shown ropes, the shown boulders and the gym routes hidden after their end date.
export function importCounts(routes: GymRoute[], today: string): { ropes: number; boulders: number; hidden: number } {
  const shown = shownRoutes(routes, today);
  const ropes = shown.filter((g) => g.kind === "rope").length;
  return { ropes, boulders: shown.length - ropes, hidden: routes.length - shown.length };
}

// G10: the kind that shows first: rope when any shown gym route is a rope, else boulder.
export const defaultKind = (routes: GymRoute[], today: string): Kind => (shownRoutes(routes, today).some((r) => r.kind === "rope") ? "rope" : "boulder");

// H7: the wall that the list starts with: the wall chosen last, when the shown gym routes of the kind have it, else none (all walls).
export const startWall = (walls: string[], last: string | null): string | null => (last !== null && walls.includes(last) ? last : null);

// H7: the key under which the device keeps the wall chosen last (the browser storage, no database).
export const LAST_WALL_KEY = "climbing-inc.lastWall";

// G18: a sort key for a French or Font grade: 4a < 4b < 4c < 5a < 5a+; 5 < 5+ < 6A < 6A+. null when unknown.
export function gradeKey(grade: string | null | undefined): number | null {
  const m = /^(\d)([a-cA-C]?)(\+?)$/.exec(grade ?? "");
  if (!m) return null;
  return Number(m[1]) * 100 + (m[2] ? " abc".indexOf(m[2].toLowerCase()) * 10 : 0) + (m[3] ? 1 : 0);
}

// G12: the name of a hold colour, for the text alternative of a swatch. The nearest of a short palette.
const PALETTE: [string, number, number, number][] = [
  ["white", 255, 255, 255], ["black", 0, 0, 0], ["grey", 128, 128, 128], ["red", 255, 0, 0], ["orange", 255, 165, 0],
  ["yellow", 255, 255, 0], ["green", 0, 128, 0], ["light green", 50, 205, 50], ["turquoise", 118, 210, 182],
  ["blue", 0, 0, 255], ["purple", 148, 0, 211], ["pink", 255, 105, 180], ["brown", 139, 69, 19],
];
export function colourName(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  let best = PALETTE[0], bestD = Infinity;
  for (const p of PALETTE) {
    const d = (p[1] - r) ** 2 + (p[2] - g) ** 2 + (p[3] - b) ** 2;
    if (d < bestD) { best = p; bestD = d; }
  }
  return best[0];
}

// G14: a log of the climber that names a gym route. `gymRouteId` is the 8a.nu id (extra.zlaggable_id). `rope` is null for a boulder
// and for a route without a rope. `result` is null when the log has none.
export type Rope = "top_rope" | "lead";
export type Result = "onsight" | "flash" | "redpoint" | "go";
export interface GymLog { gymRouteId: number; rope: Rope | null; result: Result | null }

const RESULT_ORDER: Result[] = ["go", "redpoint", "flash", "onsight"]; // the lowest first: OS > FL > RP > Go
const RESULT_LABEL: Record<Result, string> = { onsight: "OS", flash: "FL", redpoint: "RP", go: "Go" };
// PROVISIONAL (concept/04-track/helpers.md): the rope order is top-rope first. The rope shows in the fill of the pill, not in its text.
const ROPE_WORDS: Record<Rope, string> = { top_rope: "top-rope", lead: "lead" };

// G14, G31: the logs of the stored routes of the climber (all dates) that carry a 8a.nu id. Only a whole number is an id; a stored
// route that the app cannot read, or without an id, is left out. A value of another type counts as absent.
export function gymLogs(items: { id: string; data: unknown }[]): GymLog[] {
  const out: GymLog[] = [];
  for (const { data } of items) {
    if (!isObject(data) || !isObject(data.extra)) continue;
    const id = data.extra.zlaggable_id;
    if (!(typeof id === "number" && Number.isInteger(id) && id > 0)) continue;
    const result = RESULT_ORDER.find((r) => r === data.result) ?? null;
    const rope = data.kind === "boulder" ? null : data.rope === "top_rope" || data.rope === "lead" ? data.rope : null;
    out.push({ gymRouteId: id, rope, result });
  }
  return out;
}

// G28: one pill of the column Best: the best result of one rope. `text` is the result label alone, `words` the text alternative.
export interface Pill { rope: Rope | null; result: Result; text: string; words: string }
export interface RouteResult { logs: number; pills: Pill[] }

// G14, G28: the number of logs of a gym route, and the best result of each rope that was climbed (top-rope, lead, then no rope). A
// pill reads the result label alone. A log without a result counts as a log and gives no pill.
export function routeResult(g: { id: number; kind: Kind }, logs: GymLog[]): RouteResult {
  const own = logs.filter((l) => l.gymRouteId === g.id);
  const best = new Map<Rope | null, Result>();
  for (const l of own) {
    if (l.result === null) continue;
    const key = g.kind === "boulder" ? null : l.rope;
    const old = best.get(key);
    if (old === undefined || RESULT_ORDER.indexOf(l.result) > RESULT_ORDER.indexOf(old)) best.set(key, l.result);
  }
  const pills: Pill[] = [];
  for (const rope of ["top_rope", "lead", null] as (Rope | null)[]) {
    const result = best.get(rope);
    if (result === undefined) continue;
    pills.push({ rope, result, text: RESULT_LABEL[result], words: rope ? `${ROPE_WORDS[rope]} ${result}` : result });
  }
  return { logs: own.length, pills };
}

// G29: a gym route is sent when any rope has the best result OS, FL or RP.
export const isSent = (r: RouteResult): boolean => r.pills.some((p) => p.result !== "go");

// G10, G13, G18, G29: what the list of one gym shows. `ropes` and `boulders` count the shown gym routes. `walls` are the walls of the
// chosen kind in the order of their first appearance. `grades` are the known grades of the chosen kind, lowest first. `visible` are
// the shown gym routes of the kind that match the wall (null: all walls) and stay at or below the max grade (null: any; a gym route
// with an unknown grade does not pass a max grade). With `notSent` and logs, the sent gym routes drop out; without logs (null) the
// flag has no effect.
export interface RouteListView { ropes: number; boulders: number; walls: string[]; grades: string[]; visible: GymRoute[] }
export function routeListView(routes: GymRoute[], today: string, kind: Kind, wall: string | null, maxGrade: string | null, logs: GymLog[] | null = null, notSent = false): RouteListView {
  const shown = shownRoutes(routes, today);
  const ofKind = shown.filter((g) => g.kind === kind);
  const ropes = shown.filter((g) => g.kind === "rope").length;
  const walls: string[] = [];
  for (const g of ofKind) if (g.wall && !walls.includes(g.wall)) walls.push(g.wall);
  const grades = [...new Set(ofKind.map((g) => g.grade))].filter((g) => gradeKey(g) !== null).sort((a, b) => gradeKey(a)! - gradeKey(b)!);
  const limit = maxGrade !== null ? gradeKey(maxGrade) : null;
  const visible = ofKind.filter((g) => (wall === null || g.wall === wall) && (limit === null || (gradeKey(g.grade) !== null && gradeKey(g.grade)! <= limit))
    && !(notSent && logs !== null && isSent(routeResult(g, logs))));
  return { ropes, boulders: shown.length - ropes, walls, grades, visible };
}
