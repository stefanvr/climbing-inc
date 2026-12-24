// The logged routes of one date (scenarios/track/routes.md, R6 to R8, R12, R13, R19): the form, the limits, the stored shape
// (concept/04-track/routes.md, Route record), the change of a stored record, the reading of a stored record that may be
// malformed, and the order of saves and reads. Pure functions, no DOM and no Firebase: the view (route-log-view.ts) and the
// store (route-log-store.ts) use them.
import { orderedRuns } from "./ordered-store";

export const KINDS = ["route", "boulder"];
export const NUMBERS = ["2", "3", "4", "5", "6", "7"];
export const LETTERS = ["a", "a+", "b", "b+", "c", "c+"];
export const ROPES: [string, string][] = [["top_rope", "top-rope"], ["lead", "lead"]];
export const RESULTS: [string, string][] = [["onsight", "Onsight"], ["flash", "Flash"], ["redpoint", "Redpoint"], ["go", "Go"]];
// PROVISIONAL: a stored result "attempt" (the former name of "go") reads as "go" until the live migration (scripts/migrate-go.mjs) ran. Every
// reader of a stored result calls this; a later item removes it.
export const readResult = (v: unknown): unknown => (v === "attempt" ? "go" : v);
// The hold colours: a fixed list, not the colours of the logged routes. The four after "More" show when the climber presses it.
export const COLOURS = ["yellow", "blue", "green", "pink", "white", "purple", "red", "black", "orange", "grey"];
export const MORE_COLOURS = ["mint", "pink/white", "white/yellow", "black/white"];
export const NAME_LIMIT = 200;
export const WALL_LIMIT = 200;
export const COMMENT_LIMIT = 1000;
export const TRIES_MAX = 999;
export const GRADE = /^([2-7])([abc]\+?)?$/;
export const NO_GYM = "Routes belong to a gym. Pick a gym location.";
export const READ_FAILED = "The routes of this day did not load. Try again later.";

// What the form holds. The texts are as typed; `tries` is the text of the field. `editing` is the id of the stored route that
// the form changes, or null for a new route.
export interface RouteForm {
  kind: string; num: string | null; letter: string | null; rope: string | null; result: string | null; repeat: boolean;
  tries: string; name: string; wall: string; colour: string | null; comment: string; editing: string | null;
}
// The unsaved input of a date: the form, and the row that a change started from (null for a new route).
export interface RouteDraft { form: RouteForm; base: RouteRow | null }
export const emptyRouteForm = (): RouteForm => ({
  kind: "route", num: null, letter: null, rope: null, result: null, repeat: false, tries: "1", name: "", wall: "", colour: null, comment: "", editing: null,
});
export const sameRouteForm = (a: RouteForm, b: RouteForm): boolean => JSON.stringify(a) === JSON.stringify(b);
export const isStartForm = (f: RouteForm): boolean => sameRouteForm(f, emptyRouteForm());
// A letter alone is no grade.
export const gradeOf = (f: Pick<RouteForm, "num" | "letter">): string | null => (f.num ? f.num + (f.letter ?? "") : null);
// A boulder has no rope.
export const ropeOf = (f: Pick<RouteForm, "kind" | "rope">): string | null => (f.kind === "boulder" ? null : f.rope);

// The record: climbers/{uid}/routes/{id}. The keys are listed in concept/04-track/routes.md, Route record.
export interface StoredRoute {
  id: string; date: string; source: string; source_id: string | null; kind: string; grade: string; rope: string | null; result: string | null;
  repeat: boolean; tries: number; name: string | null; wall: string | null; colour: string | null; colour2: string | null; comment: string | null;
  gym: string | null; gym_slug: string | null; extra: Record<string, unknown>; wall_chip: string | null; colour_chip: string | null;
  colour2_chip: string | null; drills: unknown[]; tags: Record<string, unknown>;
}
export const ROUTE_KEYS = [
  "id", "date", "source", "source_id", "kind", "grade", "rope", "result", "repeat", "tries", "name", "wall", "colour", "colour2", "comment",
  "gym", "gym_slug", "extra", "wall_chip", "colour_chip", "colour2_chip", "drills", "tags",
] as const;
const EMPTY: Record<(typeof ROUTE_KEYS)[number], () => unknown> = {
  id: () => null, date: () => null, source: () => "app", source_id: () => null, kind: () => "route", grade: () => null, rope: () => null, result: () => null,
  repeat: () => false, tries: () => 1, name: () => null, wall: () => null, colour: () => null, colour2: () => null, comment: () => null,
  gym: () => null, gym_slug: () => null, extra: () => ({ project: false, zlaggable_id: null }), wall_chip: () => null, colour_chip: () => null,
  colour2_chip: () => null, drills: () => [], tags: () => ({}),
};

const text = (s: string): string | null => { const t = s.trim(); return t === "" ? null : t; };
export const triesOf = (s: string): number | null => { const t = s.trim(); const n = /^\d{1,4}$/.test(t) ? Number(t) : NaN; return n >= 1 && n <= TRIES_MAX ? n : null; };

// R7: the limits of the rules, with a message in plain words for each field. The texts are the texts that a save stores (trimmed).
export interface RouteProblems { tries?: string; name?: string; wall?: string; comment?: string }
export function routeProblems(f: RouteForm): RouteProblems {
  const p: RouteProblems = {};
  if (triesOf(f.tries) === null) p.tries = `Tries must be a whole number from 1 to ${TRIES_MAX}.`;
  const long = (label: string, s: string, max: number) => (s.trim().length > max ? `The ${label} is too long: ${s.trim().length} of ${max} characters.` : undefined);
  const n = long("name", f.name, NAME_LIMIT), w = long("wall", f.wall, WALL_LIMIT), c = long("comment", f.comment, COMMENT_LIMIT);
  if (n) p.name = n;
  if (w) p.wall = w;
  if (c) p.comment = c;
  return p;
}
export const firstProblem = (p: RouteProblems): string | null => p.tries ?? p.name ?? p.wall ?? p.comment ?? null;

// R6: a new record. `gym` is the gym of the session form: its slug and its name. The form must have a grade number.
export function newRoute(f: RouteForm, date: string, id: string, gym: { slug: string; name: string }): StoredRoute {
  return {
    id, date, source: "app", source_id: null, kind: f.kind, grade: gradeOf(f) as string, rope: ropeOf(f), result: f.result, repeat: f.repeat,
    tries: triesOf(f.tries) as number, name: text(f.name), wall: text(f.wall), colour: null, colour2: null, comment: text(f.comment),
    gym: gym.name, gym_slug: gym.slug, extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: f.colour, colour2_chip: null,
    drills: [], tags: {},
  };
}

// The number at the end of the id of an app route, or null.
export const routeNumber = (id: string): number | null => { const m = /^\d{4}-\d{2}-\d{2}-app-(\d+)$/.exec(id); return m ? Number(m[1]) : null; };
// R8: the number of the next route is one more than the highest number that the list shows.
export const nextNumber = (ids: string[]): number => ids.reduce((top, id) => Math.max(top, routeNumber(id) ?? 0), 0) + 1;
// R8: the order of adding is the number of the id, as a number; a route without one comes after them, in id order.
export function byNumber(a: string, b: string): number {
  const x = routeNumber(a), y = routeNumber(b);
  if (x !== null && y !== null) return x - y;
  if (x !== null) return -1;
  if (y !== null) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

// R8: the rows after a save: the saved row replaces the one of its id, and the list stays in the order of adding.
export const withRow = (rows: RouteRow[], row: RouteRow): RouteRow[] => [...rows.filter((r) => r.id !== row.id), row].sort((a, b) => byNumber(a.id, b.id));

// What the list and the form read from a stored route. A value that the app cannot read is empty here, and its key is in `bad`.
export interface RouteRow {
  id: string; kind: string; grade: string | null; num: string | null; letter: string | null; rope: string | null; result: string | null;
  repeat: boolean; tries: number; name: string; wall: string; colour: string | null; comment: string; gym: string | null; gym_slug: string | null; bad: string[];
  hex: string | null; // the hex colours "#FF0000" or "#FF0000/#FFFFFF" of a route with no colour chip, else null (R29)
  cl: number | null; ffl: number | null; // the tags lead_confidence (CL) and fall_fear (FFL): a whole number 1 to 5, else null (R26)
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const absent = (v: unknown) => v === null || v === undefined;

// R19: a stored route may hold what the app never writes. The row shows what it can read; the console shows one error for the
// route. A value that is no object is no route.
const score = (tags: unknown, key: string): number | null => {
  const v = isObject(tags) ? tags[key] : null;
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
};
export function readRoute(id: string, raw: unknown): RouteRow | null {
  if (!isObject(raw)) { console.error(`Routes: the stored route ${id} is no route.`); return null; }
  const bad: string[] = [];
  const pick = <T>(key: string, v: unknown, ok: (x: unknown) => boolean, empty: T): T => {
    if (absent(v)) return empty;
    if (ok(v)) return v as T;
    bad.push(key);
    return empty;
  };
  const str = (key: string, v: unknown): string => pick<string>(key, v, (x) => typeof x === "string", "");
  const grade = pick<string | null>("grade", raw.grade, (x) => typeof x === "string" && GRADE.test(x), null);
  const m = grade ? GRADE.exec(grade) : null;
  const row: RouteRow = {
    id, kind: pick("kind", raw.kind, (x) => KINDS.includes(x as string), "route"), grade, num: m ? m[1] : null, letter: m?.[2] ?? null,
    rope: pick("rope", raw.rope, (x) => ROPES.some((r) => r[0] === x), null), result: pick("result", readResult(raw.result), (x) => RESULTS.some((r) => r[0] === x), null),
    repeat: pick("repeat", raw.repeat, (x) => typeof x === "boolean", false),
    tries: pick("tries", raw.tries, (x) => typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= TRIES_MAX, 1),
    name: str("name", raw.name), wall: str("wall", raw.wall_chip ?? raw.wall), comment: str("comment", raw.comment),
    colour: pick<string | null>("colour_chip", raw.colour_chip, (x) => typeof x === "string", null),
    gym: pick<string | null>("gym", raw.gym, (x) => typeof x === "string", null), gym_slug: pick<string | null>("gym_slug", raw.gym_slug, (x) => typeof x === "string", null),
    hex: null, bad, cl: score(raw.tags, "lead_confidence"), ffl: score(raw.tags, "fall_fear"),
  };
  if (row.kind === "boulder") row.rope = null;
  if (!row.colour) { // R29: no chip, so the hex colours are the colour of the line
    const hexes = [raw.colour, raw.colour2].filter((x): x is string => typeof x === "string" && x.trim() !== "");
    if (hexes.length) row.hex = hexes.map((x) => x.trim()).join("/");
  }
  if (bad.length) console.error(`Routes: the stored route ${id} holds data that the app does not read (${bad.join(", ")}).`);
  return row;
}
export function readRoutes(items: { id: string; data: unknown }[]): RouteRow[] {
  return items.slice().sort((a, b) => byNumber(a.id, b.id)).map((i) => readRoute(i.id, i.data)).filter((r): r is RouteRow => r !== null);
}

// R12: the form that a stored route fills.
export const formOf = (r: RouteRow): RouteForm => ({
  kind: r.kind, num: r.num, letter: r.letter, rope: r.rope, result: r.result, repeat: r.repeat, tries: String(r.tries), name: r.name, wall: r.wall,
  colour: r.colour, comment: r.comment, editing: r.id,
});

// R12: the fields that the climber changed, against the row that the form started from. A field that the climber did not change
// is not in it, so a stored value stays: also a name with a trailing space, a value that the form cannot show, and a value that
// another device changed meanwhile. The form must have no problem and a grade number.
export interface RouteChanges {
  kind?: string; grade?: string | null; rope?: string | null; result?: string | null; repeat?: boolean; tries?: number;
  name?: string | null; wall?: string | null; colour?: string | null; comment?: string | null;
}
export function changesOf(f: RouteForm, row: RouteRow): RouteChanges {
  const c: RouteChanges = {};
  if (f.kind !== row.kind) c.kind = f.kind;
  if (gradeOf(f) !== row.grade) c.grade = gradeOf(f);
  if (ropeOf(f) !== row.rope) c.rope = ropeOf(f);
  if (f.result !== row.result) c.result = f.result;
  if (f.repeat !== row.repeat) c.repeat = f.repeat;
  if (triesOf(f.tries) !== row.tries) c.tries = triesOf(f.tries) as number;
  if (f.name !== row.name) c.name = text(f.name);
  if (f.wall !== row.wall) c.wall = text(f.wall);
  if (f.colour !== row.colour) c.colour = f.colour;
  if (f.comment !== row.comment) c.comment = text(f.comment);
  return c;
}
// R12: the record after a change. It starts from the stored document (with every key of the record, a missing one empty, an
// unknown one dropped, because the rules allow exactly the known keys) and takes the changed fields only. The gym, the date and
// the source stay.
export function applyChanges(stored: unknown, c: RouteChanges, id: string, date: string): StoredRoute {
  const old = isObject(stored) ? stored : {};
  const rec: Record<string, unknown> = {};
  for (const k of ROUTE_KEYS) rec[k] = absent(old[k]) ? EMPTY[k]() : old[k];
  rec.id = id;
  if (typeof rec.date !== "string") rec.date = date;
  if (c.kind !== undefined) rec.kind = c.kind;
  if (c.grade !== undefined) rec.grade = c.grade;
  if (c.rope !== undefined) rec.rope = c.rope;
  if (c.result !== undefined) rec.result = c.result;
  if (c.repeat !== undefined) rec.repeat = c.repeat;
  if (c.tries !== undefined) rec.tries = c.tries;
  if (c.name !== undefined) rec.name = c.name;
  if (c.comment !== undefined) rec.comment = c.comment;
  if (c.wall !== undefined) { rec.wall = c.wall; rec.wall_chip = null; }
  if (c.colour !== undefined) { rec.colour_chip = c.colour; rec.colour = null; rec.colour2 = null; rec.colour2_chip = null; }
  if (rec.kind === "boulder") rec.rope = null;
  return rec as unknown as StoredRoute;
}

// Where the view reads and writes the routes. `add` takes the next free number from `hint` on and builds the record for the id
// that it took (R8). `change` applies a change to the stored document that its transaction reads, and rejects with the code
// "route-gone" when there is none. A save rejects without a server. `walls` gives the walls of the gym route list of a gym (empty
// without a list). `gyms` gives the gym slugs of the stored routes.
export interface RouteStore {
  read(date: string): Promise<{ id: string; data: unknown }[]>;
  add(date: string, hint: number, build: (id: string) => StoredRoute): Promise<StoredRoute>;
  change(date: string, id: string, apply: (stored: unknown) => StoredRoute): Promise<StoredRoute>;
  remove(date: string, id: string): Promise<void>;
  // The day import writes a record with a given id; a second write of the same id replaces it (an import writes the same docs again).
  put(date: string, rec: StoredRoute): Promise<void>;
  walls(slug: string): Promise<string[]>;
  gyms(): Promise<string[]>;
  // A save whose view is gone reports its failure here; a view that is on the page listens (as the session store does).
  reportFailure?(date: string, failure: RouteFailure): void;
  onFailure?(listener: (date: string, failure: RouteFailure) => boolean): () => void;
}
export interface RouteFailure { what: "save" | "delete"; error: unknown }

// The order of the saves and reads of one date (concept/04-track/index.md, Common log rules): the saves and deletes of one date
// run one after the other, and a read of a date waits until they have ended, good or failed.
export function orderedRouteStore(inner: RouteStore): RouteStore {
  const runs = orderedRuns();
  return {
    read: (date) => (runs.busy(date) ? runs.after(date, () => inner.read(date)) : inner.read(date)),
    add: (date, hint, build) => runs.after(date, () => inner.add(date, hint, build)),
    change: (date, id, apply) => runs.after(date, () => inner.change(date, id, apply)),
    remove: (date, id) => runs.after(date, () => inner.remove(date, id)),
    put: (date, rec) => runs.after(date, () => inner.put(date, rec)),
    walls: (slug) => inner.walls(slug),
    gyms: () => inner.gyms(),
    reportFailure: (date, failure) => runs.reportFailure(date, failure),
    onFailure: (listener) => runs.onFailure((date, failure) => listener(date, failure as RouteFailure)),
  };
}

// R11, R14, R15, R18: the text of a failed save or delete. The two causes that the app knows are a lost connection and a route
// that is gone; any other cause gets none.
export function describeRouteError(what: "save" | "delete", e: unknown): string {
  const code = typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "";
  if (what === "save" && code === "route-gone") return "Not saved. This route no longer exists."; // PROVISIONAL: the wording of this line
  const lost = code === "unavailable" || code === "deadline-exceeded";
  if (what === "delete") return lost ? "Not deleted. Check the connection and try again." : "Not deleted. Try again later."; // PROVISIONAL: the wording of the delete messages
  return lost ? "Not saved. Check the connection and try again." : "Not saved. Try again later.";
}
