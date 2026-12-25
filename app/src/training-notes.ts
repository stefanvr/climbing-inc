// The training notes of one date (scenarios/track/training.md, N1 to N17, N20 to N26): the form, the limits, the stored shape
// (concept/04-track/training.md, Note record), the change of a stored record, the unlink of a deleted route, the reading of a stored
// record that may be malformed, and the order of saves and reads. Pure functions, no DOM and no Firebase: the view
// (training-view.ts) and the stores (training-store.ts, route-log-store.ts) use them.
import { orderedRuns } from "./ordered-store";
import { drillChipOf, drillsOf, tagsOf, type ImportMaps } from "./route-import";

export const CHIPS = ["warmup", "ex"] as const; // the approaches (glossary: Approach), in the order that a note stores them in `chips`
export const CHIP_TEXT: Record<string, string> = { warmup: "Warmup", ex: "Ex" };
export const TEXT_LIMIT = 5000;
export const TAGS_MAX = 16;
export const ROUTES_MAX = 50;
export const TAG_ID_MAX = 20;
export const READ_FAILED = "The training notes of this day did not load. Try again later.";
export const LATER = "Training notes can be logged on the current date or an earlier date."; // PROVISIONAL: the wording of this line
export const NOTE_EMPTY = "Add text first."; // PROVISIONAL: the wording of this line

// What the form holds: the text, the tags (ids of skills and drills), the approaches (`chips`), and the id of the stored note that the form
// changes (null for a new note). The form holds no route (backlog #113). The order of `tags` and `chips` does not count.
export interface NoteForm { text: string; tags: string[]; chips: string[]; editing: string | null }
export const emptyNoteForm = (): NoteForm => ({ text: "", tags: [], chips: [], editing: null });
export const sameNoteForm = (a: NoteForm, b: NoteForm): boolean => {
  const key = (f: NoteForm) => JSON.stringify({ text: f.text, editing: f.editing, tags: [...f.tags].sort(), chips: [...f.chips].sort() });
  return key(a) === key(b);
};
export const isStartForm = (f: NoteForm): boolean => sameNoteForm(f, emptyNoteForm());

// The record: climbers/{uid}/notes/{id}. The keys are listed in concept/04-track/training.md, Note record.
export interface StoredNote {
  id: string; date: string; text: string; tags: string[]; routes: string[]; created: string; skill: string | null; origin: string; chips: string[];
}
export const NOTE_KEYS = ["id", "date", "text", "tags", "routes", "created", "skill", "origin", "chips"] as const;
const EMPTY: Record<(typeof NOTE_KEYS)[number], () => unknown> = {
  id: () => null, date: () => null, text: () => "", tags: () => [], routes: () => [], created: () => new Date().toISOString(), skill: () => null,
  origin: () => "app", chips: () => [],
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const absent = (v: unknown) => v === null || v === undefined;
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

// N3: skills first, then drills, each in catalog order (`order` lists the ids of the catalog); a tag that the catalog lacks comes last.
export function sortTags(tags: string[], order: string[]): string[] {
  const at = (t: string) => { const i = order.indexOf(t); return i < 0 ? order.length : i; };
  return tags.slice().sort((a, b) => at(a) - at(b));
}
// N33: a list with one id on or off, in record order (`order` lists the ids in that order; an id that it lacks comes last).
export function toggleIn(list: string[], id: string, on: boolean, order: readonly string[]): string[] {
  const rest = list.filter((x) => x !== id);
  return sortTags(on ? [...rest, id] : rest, order as string[]);
}
// N8: the limit of the text, with a message in plain words. The text is the text that a save stores (trimmed).
export interface NoteProblems { text?: string }
export function noteProblems(f: NoteForm): NoteProblems {
  const p: NoteProblems = {};
  const n = f.text.trim().length;
  if (n > TEXT_LIMIT) p.text = `The text is too long: ${n} of ${TEXT_LIMIT} characters.`;
  return p;
}
// N37: a note holds at most 16 tags (the rules); the form counts the pressed chips and the stored tags that the catalog lacks.
export const TAGS_LIMIT_MESSAGE = "A note holds at most 16 skills and drills. Release one first."; // PROVISIONAL: the wording of the line
export const tagsProblem = (f: NoteForm): string | null => (f.tags.length > TAGS_MAX ? TAGS_LIMIT_MESSAGE : null);
export const firstProblem = (p: NoteProblems): string | null => p.text ?? null;
// N8: a note with no text is not saved, unless the form holds a tag or the stored note that the form changes holds a route. An approach alone
// is no content. PROVISIONAL: an approach alone is no content.
export const emptyProblem = (f: NoteForm, base?: NoteRow): string | null =>
  f.text.trim() === "" && !(f.tags.length > 0 || (base && base.routes.length > 0)) ? NOTE_EMPTY : null;

// N3, N33: a new record of a manual note: the text, the tags in record order and the approaches in the order warmup, ex; no route.
export function newNote(f: NoteForm, date: string, id: string, created: string, order: readonly string[] = []): StoredNote {
  return { id, date, text: f.text.trim(), tags: sortTags(f.tags, order as string[]), routes: [], created, skill: null, origin: "app", chips: CHIPS.filter((c) => f.chips.includes(c)) };
}

// The number at the end of the id of a manual note, or null.
export const noteNumber = (id: string): number | null => { const m = /^\d{4}-\d{2}-\d{2}-app-(\d+)$/.exec(id); return m ? Number(m[1]) : null; };
// N15: the number of the next note is one more than the highest number that the list shows.
export const nextNumber = (ids: string[]): number => ids.reduce((top, id) => Math.max(top, noteNumber(id) ?? 0), 0) + 1;

// What the cards and the form read from a stored note. A value that the app cannot read is empty here, and its key is in `bad`.
export interface NoteRow { id: string; text: string; tags: string[]; routes: string[]; created: string; skill: string | null; origin: string; chips: string[]; bad: string[] }
// The unsaved input of a date: the add form, and each open card with the row that its change started from.
export interface NoteDraft { form: NoteForm; base: NoteRow }
export interface DateDraft { add: NoteForm | null; cards: Map<string, NoteDraft> }

// N14: a stored note may hold what the app never writes. The row shows what it can read; the console shows one error for the note.
export function readNote(id: string, raw: unknown): NoteRow | null {
  if (!isObject(raw)) { console.error(`Training: the stored note ${id} is no note.`); return null; }
  const bad: string[] = [];
  const pick = <T>(key: string, v: unknown, ok: (x: unknown) => boolean, empty: T): T => {
    if (absent(v)) return empty;
    if (ok(v)) return v as T;
    bad.push(key);
    return empty;
  };
  const list = (key: string, v: unknown, keep: (x: string) => boolean): string[] => {
    if (absent(v)) return [];
    if (!Array.isArray(v)) { bad.push(key); return []; }
    const kept = v.filter((x): x is string => typeof x === "string" && keep(x));
    if (kept.length !== v.length) bad.push(key);
    return kept;
  };
  const row: NoteRow = {
    id, text: pick<string>("text", raw.text, (x) => typeof x === "string", ""), tags: list("tags", raw.tags, () => true), routes: list("routes", raw.routes, () => true),
    created: pick<string>("created", raw.created, (x) => typeof x === "string", ""), skill: pick<string | null>("skill", raw.skill, (x) => typeof x === "string", null),
    origin: pick<string>("origin", raw.origin, (x) => x === "app" || x === "auto", ""), chips: list("chips", raw.chips, (x) => (CHIPS as readonly string[]).includes(x)), bad,
  };
  row.chips = CHIPS.filter((c) => row.chips.includes(c));
  if (bad.length) console.error(`Training: the stored note ${id} holds data that the app does not read (${bad.join(", ")}).`);
  return row;
}
// N4: the order of the cards: the order of creation, then the number of the id.
export function byCreation(a: NoteRow, b: NoteRow): number {
  if (a.created !== b.created) return a.created < b.created ? -1 : 1;
  const x = noteNumber(a.id) ?? Infinity, y = noteNumber(b.id) ?? Infinity;
  return x !== y ? x - y : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
// N4: the rows after a save: the saved row replaces the row of its id, or joins, and the order of creation holds.
export const withNote = (rows: NoteRow[], row: NoteRow): NoteRow[] => [...rows.filter((r) => r.id !== row.id), row].sort(byCreation);
// N4: the cards of the date: the notes of origin "app" and "auto"; a note with another origin does not show.
export function readNotes(items: { id: string; data: unknown }[]): NoteRow[] {
  return items.map((i) => readNote(i.id, i.data)).filter((r): r is NoteRow => r !== null && (r.origin === "app" || r.origin === "auto")).sort(byCreation);
}

// N20: the automatic note of a saved day import (concept/04-track/training.md, Automatic notes). A saved route as the note reads it: its id,
// the approach of its comment (route-import.ts, drillChipOf) and its drills. `skills` is the skills of the training catalog with the drills that
// each lists; `order` is the ids of the catalog.
export interface AutoRoute { id: string; chip: string | null; drills: string[] }
export interface AutoSkill { id: string; drills: string[] }
// What one saved import adds to the note of the date.
export interface AutoAdd { tags: string[]; routes: string[]; chips: string[] }
// Where a saved import writes its automatic note: the note store and the catalog (`order`: the ids of its skills, then its drills).
export interface AutoTarget { notes: NoteStore; skills: AutoSkill[]; order: string[] }
export const autoId = (date: string): string => `${date}-auto`;
// N26: the skills and the drills of the drills of one route, each once, in catalog order. A drill that no skill lists has no skill.
export function routeChips(drills: string[], skills: AutoSkill[], order: string[]): { skills: string[]; drills: string[] } {
  const ds = sortTags([...new Set(drills)], order);
  return { skills: sortTags(skills.filter((s) => ds.some((d) => s.drills.includes(d))).map((s) => s.id), order), drills: ds };
}
export function autoNote(routes: AutoRoute[], skills: AutoSkill[], order: string[]): AutoAdd | null {
  if (routes.length === 0) return null;
  const tags = routes.map((r) => routeChips(r.drills, skills, order)).flatMap((c) => [...c.skills, ...c.drills]);
  return { tags: sortTags([...new Set(tags)], order).slice(0, TAGS_MAX), routes: routes.map((r) => r.id), chips: CHIPS.filter((c) => routes.some((r) => r.chip === c)) };
}
// N23: the rebuild of the automatic note of a date from the raw comments of its routes (concept/04-track/training.md, Rebuild notes).
// A route as stored: its comment, `drills` and `tags`. A note as stored: its id, origin and text. `routes` is in the order of the route list.
export interface RebuildRoute { id: string; comment: string | null; drills: unknown; tags: unknown }
export interface RebuildNote { id: string; origin: string; text: string }
export type NoteStep = { kind: "write"; id: string; add: AutoAdd | null } | { kind: "delete"; id: string };
export interface RoutePatch { id: string; drills: string[]; tags: Record<string, number> }
export function rebuildPlan(date: string, routes: RebuildRoute[], notes: RebuildNote[], maps: ImportMaps, skills: AutoSkill[], order: string[]): { notes: NoteStep[]; routes: RoutePatch[] } {
  const parsed = routes.map((r) => ({ r, drills: drillsOf(maps, r.comment), tags: tagsOf(maps, r.comment), chip: drillChipOf(maps, r.comment) }));
  const patches: RoutePatch[] = parsed.filter((p) => JSON.stringify(p.r.drills) !== JSON.stringify(p.drills) || JSON.stringify(p.r.tags) !== JSON.stringify(p.tags))
    .map((p) => ({ id: p.r.id, drills: p.drills, tags: p.tags }));
  const add = autoNote(parsed.map((p) => ({ id: p.r.id, chip: p.chip, drills: p.drills })), skills, order);
  const id = autoId(date);
  const mine = notes.find((n) => n.origin === "auto" && n.id === id);
  const steps: NoteStep[] = [];
  if (add) steps.push({ kind: "write", id, add });
  else if (mine) steps.push(mine.text === "" ? { kind: "delete", id } : { kind: "write", id, add: null });
  // An automatic note with another id (for example a note for one skill): it goes when it has no text, and stays with text.
  for (const n of notes) if (n.origin === "auto" && n.id !== id && n.text === "") steps.push({ kind: "delete", id: n.id });
  return { notes: steps, routes: patches };
}
// N23: the record of a write step: the stored note with its routes, tags and chips replaced by the new parse (no route: none), or a new note.
// The text, `created`, `skill` and `origin` of a stored note stay.
export function rebuildAuto(stored: unknown, step: { add: AutoAdd | null }, date: string, created: string, order: string[]): StoredNote {
  const fresh = !isObject(stored);
  const rec = normalised(stored, autoId(date), date);
  if (fresh) { rec.created = created; rec.skill = null; rec.origin = "auto"; }
  rec.tags = step.add ? sortTags(step.add.tags, order).slice(0, TAGS_MAX) : [];
  rec.routes = step.add ? step.add.routes.slice(0, ROUTES_MAX) : [];
  rec.chips = step.add ? step.add.chips.slice() : [];
  return rec as unknown as StoredNote;
}
// N24: the text of a failed rebuild.
export function describeRebuildError(e: unknown): string {
  const code = typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "";
  return code === "unavailable" || code === "deadline-exceeded" ? "Not rebuilt. Check the connection and try again." : "Not rebuilt. Try again later."; // PROVISIONAL: the wording
}

// N20: the record after a merge: a new record, or the stored note with the routes, tags and chips of the import added. The text, `created`,
// `skill` and `origin` of a stored note stay. A note keeps at most 16 tags (the rules).
export function mergeAuto(stored: unknown, add: AutoAdd, date: string, created: string, order: string[]): StoredNote {
  const fresh = !isObject(stored);
  const rec = normalised(stored, autoId(date), date);
  if (fresh) { rec.created = created; rec.skill = null; rec.origin = "auto"; }
  const had = (v: unknown): string[] => (isTexts(v) ? v : []);
  const join = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))];
  rec.tags = sortTags(join(had(rec.tags), add.tags), order).slice(0, TAGS_MAX);
  rec.routes = join(had(rec.routes), add.routes).slice(0, ROUTES_MAX);
  rec.chips = CHIPS.filter((c) => had(rec.chips).includes(c) || add.chips.includes(c));
  return rec as unknown as StoredNote;
}

// N5, N34: the form that a stored note fills: its text, tags and approaches.
export const formOf = (r: NoteRow): NoteForm => ({ text: r.text, tags: r.tags.slice(), chips: r.chips.slice(), editing: r.id });

// N5, N34: the fields that the climber changed, against the row that the form started from: the text, the tags and the approaches. A field that
// the climber did not change is not in it, so a stored value stays: also a text with a trailing space, the routes, a tag that the catalog lacks
// (the form keeps it), and a value that another device changed meanwhile. A changed list is in record order.
export interface NoteChanges { text?: string; tags?: string[]; chips?: string[] }
export function changesOf(f: NoteForm, base: NoteRow, order: readonly string[] = []): NoteChanges {
  const c: NoteChanges = {};
  if (f.text !== base.text) c.text = f.text.trim();
  const same = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  if (!same(f.tags, base.tags)) c.tags = sortTags(f.tags, order as string[]);
  if (!same(f.chips, base.chips)) c.chips = CHIPS.filter((x) => f.chips.includes(x));
  return c;
}
// The record with every key of the note, a missing one empty, an unknown one dropped, because the rules allow exactly the known keys.
function normalised(stored: unknown, id: string, date: string): Record<string, unknown> {
  const old = isObject(stored) ? stored : {};
  const rec: Record<string, unknown> = {};
  for (const k of NOTE_KEYS) rec[k] = absent(old[k]) ? EMPTY[k]() : old[k];
  rec.id = id;
  if (typeof rec.date !== "string") rec.date = date;
  return rec;
}
// N5, N34: the record after a change. It starts from the stored document and takes the changed text, tags and chips only. The id, the date, the origin, the
// skill and `created` stay.
export function applyChanges(stored: unknown, c: NoteChanges, id: string, date: string): StoredNote {
  const rec = normalised(stored, id, date);
  if (c.text !== undefined) rec.text = c.text;
  if (c.tags !== undefined) rec.tags = c.tags;
  if (c.chips !== undefined) rec.chips = c.chips;
  return rec as unknown as StoredNote;
}

// Whether the rules accept the record (the checks that a rule can make; the ids of the catalog are the app's).
export function storable(rec: Record<string, unknown>): boolean {
  return typeof rec.id === "string" && typeof rec.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.date) && rec.id.startsWith(`${rec.date}-`)
    && typeof rec.text === "string" && rec.text.length <= TEXT_LIMIT
    && isTexts(rec.tags) && rec.tags.length <= TAGS_MAX && rec.tags.every((t) => t.length >= 1 && t.length <= TAG_ID_MAX)
    && isTexts(rec.routes) && rec.routes.length <= ROUTES_MAX && isTexts(rec.chips) && rec.chips.length <= 2 && rec.chips.every((c) => (CHIPS as readonly string[]).includes(c))
    && typeof rec.created === "string" && /^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$/.test(rec.created) && rec.created.length <= 40
    && (rec.skill === null || (typeof rec.skill === "string" && rec.skill.length <= 100)) && (rec.origin === "app" || rec.origin === "auto");
}
// N17: what a deleted route does to a note of its date: the note keeps its place, loses the route, or goes (no route and no text).
// A note that the app cannot write back stays as it is, with the dead route id.
export type Unlink = { kind: "keep" } | { kind: "delete" } | { kind: "set"; rec: StoredNote };
export function unlinkRoute(stored: unknown, routeId: string, id: string): Unlink {
  if (!isObject(stored) || !Array.isArray(stored.routes) || !stored.routes.includes(routeId)) return { kind: "keep" };
  const routes = stored.routes.filter((x) => x !== routeId);
  if (routes.length === 0 && (absent(stored.text) || stored.text === "")) return { kind: "delete" };
  // The rules keep date, origin, skill and created of the stored document: a document that lacks one of them cannot be written back.
  if (NOTE_KEYS.some((k) => stored[k] === undefined || (k !== "skill" && stored[k] === null))) return { kind: "keep" };
  const rec = normalised(stored, id, typeof stored.date === "string" ? stored.date : "");
  rec.routes = routes;
  return storable(rec) ? { kind: "set", rec: rec as unknown as StoredNote } : { kind: "keep" };
}

// Where the view reads and writes the notes. `add` takes the next free number from `hint` on and builds the record for the id that it took.
// `change` applies a change to the stored document that its transaction reads, and rejects with the code "note-gone" when there is none.
// A save rejects without a server.
export interface NoteStore {
  read(date: string): Promise<{ id: string; data: unknown }[]>;
  add(date: string, hint: number, build: (id: string) => StoredNote): Promise<StoredNote>;
  change(date: string, id: string, apply: (stored: unknown) => StoredNote): Promise<StoredNote>;
  remove(date: string, id: string): Promise<void>;
  // N22: the merge of an automatic note: `apply` gets the stored document that the transaction reads (null when there is none).
  merge(date: string, id: string, apply: (stored: unknown) => StoredNote): Promise<StoredNote>;
  // A save whose view is gone reports its failure here; a view that is on the page listens (as the route store does).
  reportFailure?(date: string, failure: NoteFailure): void;
  onFailure?(listener: (date: string, failure: NoteFailure) => boolean): () => void;
}
export interface NoteFailure { what: "save" | "delete"; error: unknown }

// N11: the saves and deletes of one date run one after the other, and a read of a date waits until they have ended, good or failed.
export function orderedNoteStore(inner: NoteStore): NoteStore {
  const runs = orderedRuns();
  return {
    read: (date) => (runs.busy(date) ? runs.after(date, () => inner.read(date)) : inner.read(date)),
    add: (date, hint, build) => runs.after(date, () => inner.add(date, hint, build)),
    change: (date, id, apply) => runs.after(date, () => inner.change(date, id, apply)),
    remove: (date, id) => runs.after(date, () => inner.remove(date, id)),
    merge: (date, id, apply) => runs.after(date, () => inner.merge(date, id, apply)),
    reportFailure: (date, failure) => runs.reportFailure(date, failure),
    onFailure: (listener) => runs.onFailure((date, failure) => listener(date, failure as NoteFailure)),
  };
}

// N7, N9, N12: the text of a failed save or delete. The two causes that the app knows are a lost connection and a note that is gone.
export function describeNoteError(what: "save" | "delete", e: unknown): string {
  const code = typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "";
  if (what === "save" && code === "note-gone") return "Not saved. This note no longer exists."; // PROVISIONAL: the wording of this line
  const lost = code === "unavailable" || code === "deadline-exceeded";
  if (what === "delete") return lost ? "Not deleted. Check the connection and try again." : "Not deleted. Try again later."; // PROVISIONAL: the wording of the delete messages
  return lost ? "Not saved. Check the connection and try again." : "Not saved. Try again later.";
}
