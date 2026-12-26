// The log of Today (scenarios/track/, T17 to T28): item keys, the fields of an exercise, number parsing, the
// merge of the planned work and the stored day, and the error text of a failed save. Pure functions, no DOM and no
// Firebase: the view (today-view.ts) and the store (today-store.ts) use them.
import type { Exercise, FitnessCatalog } from "./catalog";
import type { Dose } from "./plan";
import type { TodayModel, TodayRow } from "./today";
import { orderedRuns } from "./ordered-store";

export type Unit = "seconds" | "reps" | "kg" | "mm-edge";
export type Side = "left" | "right";
// One value: `rep` is from 1, or null for a value of the whole exercise; `side` is null for an exercise without sides.
export interface StoredValue { unit: Unit; rep: number | null; side: Side | null; value: number }
// `added` is the time of adding in milliseconds since 1970: only an added item holds it, and it sets the order of the added rows.
export interface StoredItem { done: boolean; exercise: string | null; values: StoredValue[]; added?: number }
export interface StoredDay { date: string; items: Record<string, StoredItem> }
// A change of one item (a tick, or one value). The store applies it to the item that the server holds, so that two
// devices that change different parts of one item do not overwrite each other. It is pure: a transaction may run it again.
export type ItemChange = (current: StoredItem | null) => StoredItem;
// Where the view reads and writes the day record. A save changes one item and resolves with the item as stored; it
// rejects without a server.
export interface DayStore {
  read(date: string): Promise<StoredDay | null>;
  save(date: string, key: string, change: ItemChange): Promise<StoredItem>;
  // The add of an item that the climber adds: it creates the item when the server holds none, and keeps the stored item otherwise. It is the
  // only way to create an `added:` key: a save of an added key that the server does not hold rejects with the code "not-found".
  add(date: string, key: string, item: StoredItem): Promise<StoredItem>;
  // The remove of an added item: the key leaves `items`. It rejects without a server, as a save does.
  remove(date: string, key: string): Promise<void>;
  // T67: the days of the climber from one date up to and including another, in date order, read from the server. The exercise log only reads.
  readRange?(from: string, to: string): Promise<StoredDay[]>;
  // T34: a save whose view is gone reports its failure here. A view that is on the page listens: its function returns
  // true when it showed the failure. A failure that no view showed waits for the next view.
  reportFailure?(date: string, error: unknown): void;
  onFailure?(listener: (date: string, error: unknown) => boolean): () => void;
}

// T32: the saves of one date run one after the other, and a read of a date waits until the saves of that date have
// ended (good or failed). A read that overtook a slow save would show a day without the last value, and the next
// save would then lose it. The wrapper belongs to the store of the signed-in user, so it outlives the Today view.
export function orderedStore(inner: DayStore): DayStore {
  const runs = orderedRuns();
  return {
    read: (date) => (runs.busy(date) ? runs.after(date, () => inner.read(date)) : inner.read(date)),
    save: (date, key, change) => runs.after(date, () => inner.save(date, key, change)),
    add: (date, key, item) => runs.after(date, () => inner.add(date, key, item)),
    remove: (date, key) => runs.after(date, () => inner.remove(date, key)),
    ...(inner.readRange ? { readRange: (from: string, to: string) => inner.readRange!(from, to) } : {}),
    reportFailure: runs.reportFailure,
    onFailure: runs.onFailure,
  };
}

export type ActivityKind = "climbing" | "fitness" | "test";
export const activityKey = (kind: ActivityKind): string => `activity:${kind}`;
// An item that the climber adds has the key of its planned kind with the prefix "added:" (concept/04-track/today.md, Day record).
export const ADDED_PREFIX = "added:";
export const addedKey = (key: string): string => `${ADDED_PREFIX}${key}`;
// S19: the row of a climbing activity, planned or added, links to Session. No other row does.
export const showsSessionLink = (key: string | null | undefined): boolean => key === activityKey("climbing") || key === addedKey(activityKey("climbing"));
// The part of Today that an added item belongs to, by its key.
export type TodayPart = "activity" | "habits" | "micro";
export const partOfKey = (key: string): TodayPart => (key.startsWith("added:activity:") ? "activity" : key.startsWith("added:habit:") ? "habits" : "micro");
const ACTIVITY_LABEL: Record<string, string> = { climbing: "Climbing", fitness: "Fitness", test: "Test" };

const UNITS: Unit[] = ["seconds", "reps", "kg", "mm-edge"];
const isUnit = (u: string): u is Unit => (UNITS as string[]).includes(u);
export const UNIT_NAME: Record<Unit, string> = { seconds: "seconds", reps: "reps", kg: "kg", "mm-edge": "mm edge" };
export const UNIT_SHORT: Record<Unit, string> = { seconds: "s", reps: "reps", kg: "kg", "mm-edge": "mm" };
// The limits of a value, for each unit (the rules cannot check them: concept/04-track/today.md, Day record).
export const LIMIT: Record<Unit, number> = { seconds: 3600, reps: 1000, kg: 500, "mm-edge": 100 };

export interface FieldSpec {
  id: string; unit: Unit; rep: number | null; side: Side | null;
  name: string; // the accessible name: "<title>, <side>, rep <n> (<unit>)" without the parts that do not apply
  short: string; // the name without the title and the unit, for a message: "Left, rep 2", "Edge", "Weight", "Seconds"
  group: "left" | "right" | "reps" | "whole"; // the line of the field: one hand, or the reps, or the whole exercise
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const fieldId = (f: { unit: string; rep: number | null; side: string | null }): string => `${f.unit}:${f.rep ?? "-"}:${f.side ?? "-"}`;

// The fields of an exercise for a date. The first unit of the exercise is logged for each rep (and each side); each
// further unit once for the whole exercise. The number of reps comes from the dose, and without a dose it is one.
// A stored value that no field of the dose covers keeps its field, so that a changed plan never hides a logged value.
export function fieldsFor(title: string, ex: Exercise | undefined, dose: Dose | undefined, stored: StoredValue[]): FieldSpec[] {
  const units = ([] as string[]).concat(ex?.unit ?? []).filter(isUnit);
  const specs = new Map<string, { unit: Unit; rep: number | null; side: Side | null }>();
  const add = (unit: Unit, rep: number | null, side: Side | null) => specs.set(fieldId({ unit, rep, side }), { unit, rep, side });
  if (units.length) {
    const first = units[0];
    const reps = Math.max(dose?.reps ?? 1, 1);
    for (const side of (ex?.per_side ? ["left", "right"] : [null]) as (Side | null)[]) for (let r = 1; r <= reps; r++) add(first, r, side);
    for (const u of units.slice(1)) add(u, null, null);
  }
  for (const v of stored) if (isUnit(v.unit)) add(v.unit, v.rep, v.side); // an unknown unit stays stored and has no field
  const rank = (u: Unit) => { const i = units.indexOf(u); return i < 0 ? UNITS.length + UNITS.indexOf(u) : i; }; // the unit order of the Catalog
  const order = (s: { unit: Unit; rep: number | null; side: Side | null }) => [s.rep === null ? 1 : 0, s.side === "right" ? 1 : 0, s.rep ?? 0, rank(s.unit)];
  const list = [...specs.values()].sort((a, b) => { const x = order(a), y = order(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
  const reps = Math.max(0, ...list.map((s) => s.rep ?? 0));
  return list.map((s) => ({
    ...s, id: fieldId(s),
    name: `${title}${s.side ? `, ${s.side}` : ""}${s.rep !== null && reps > 1 ? `, rep ${s.rep}` : ""} (${UNIT_NAME[s.unit]})`,
    group: s.rep === null ? "whole" : s.side ?? "reps",
    short: s.side || s.rep !== null && reps > 1
      ? [s.side ? cap(s.side) : "", s.rep !== null && reps > 1 ? `rep ${s.rep}` : ""].filter(Boolean).join(", ")
      : s.unit === "mm-edge" ? "Edge" : s.unit === "kg" ? "Weight" : cap(UNIT_NAME[s.unit]),
  }));
}

// The edge and the weight that the plan fills in the dose start in their field. Seconds and reps are never planned.
export function plannedValue(dose: Dose | undefined, f: { unit: Unit }): number | null {
  if (f.unit === "mm-edge") return dose?.edge_mm ?? null;
  if (f.unit === "kg") return dose?.kg ?? null;
  return null;
}

// T20, T22: the value of a field in a stored item, and the text that a field shows for it.
export const storedValue = (it: StoredItem, f: { unit: Unit; rep: number | null; side: Side | null }): number | undefined => it.values.find((v) => v.unit === f.unit && v.rep === f.rep && v.side === f.side)?.value;
export const valueText = (v: number | undefined): string => (v === undefined ? "" : String(v));
// T22, F6: the problem of a field whose save failed. It clears when the server confirms the text of the field, and a retry of that
// field (Enter) saves again even when the text did not change.
export const NOT_SAVED = "Not saved";
export const clearsNotSaved = (why: string | undefined, text: string, confirmed: StoredItem, f: { unit: Unit; rep: number | null; side: Side | null }): boolean => why === NOT_SAVED && text === valueText(storedValue(confirmed, f));
export const needsCommit = (text: string, committed: string | undefined, retry: boolean, why: string | undefined): boolean => text !== committed || (retry && why === NOT_SAVED);
// T22, T24: after a failed save, the fields that hold a valid text that the server does not hold show "Not saved". A field that still
// starts with the value of the dose (`prefilled`) is not a change of the climber, and an invalid text has its own message.
export function notSavedFields(specs: FieldSpec[], texts: Record<string, string>, confirmed: StoredItem, prefilled: ReadonlySet<string>): string[] {
  return specs.filter((f) => {
    const t = parseValue(texts[f.id] ?? "", f.unit);
    return t.ok && (t.value ?? undefined) !== storedValue(confirmed, f) && !prefilled.has(f.id);
  }).map((f) => f.id);
}

// T22: "12", "12.5" and "12,5" are numbers; an empty text clears the value. Anything else is refused with a reason.
export type Parsed = { ok: true; value: number | null } | { ok: false; reason: string };
export function parseValue(text: string, unit: Unit): Parsed {
  const t = text.trim();
  if (t === "") return { ok: true, value: null };
  const reason = `Enter a number from 0 to ${LIMIT[unit]}.`;
  if (!/^\d+([.,]\d+)?$/.test(t)) return { ok: false, reason };
  const n = Number(t.replace(",", "."));
  return n <= LIMIT[unit] ? { ok: true, value: n } : { ok: false, reason };
}

// T18: the item changes without a change of its input. A value never changes the tick: only the climber's press does.
export const emptyItem = (exercise: string | null): StoredItem => ({ done: false, exercise, values: [] });
// An added activity starts ticked; an added habit and an added micro exercise start unticked. `now` is the time of adding.
export const newAddedItem = (kind: "activity" | "habit" | "exercise", exercise: string | null, now: number): StoredItem => ({ done: kind === "activity", exercise, values: [], added: now });
// T35: a stored item may hold what the app never writes (the rules do not check items). `values` that is no list, or an
// entry that is no value, is not read; a value with a unit that the app does not know is kept, and has no field.
const wellFormed = (v: unknown): v is StoredValue => {
  const x = v as Partial<StoredValue> | null;
  return typeof x === "object" && x !== null && typeof x.unit === "string" && typeof x.value === "number" && Number.isFinite(x.value)
    && (x.rep === null || (typeof x.rep === "number" && Number.isFinite(x.rep))) && (x.side === null || x.side === "left" || x.side === "right");
};
const valuesOf = (item: { values?: unknown }): StoredValue[] => (Array.isArray(item.values) ? item.values.filter(wellFormed).map((v) => ({ ...v })) : []);
export function sanitizeItem(key: string, raw: unknown): StoredItem | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) { console.error(`Today: the stored item "${key}" is no item.`); return null; }
  const r = raw as { done?: unknown; exercise?: unknown; values?: unknown };
  const values = valuesOf(r);
  if (!Array.isArray(r.values) || values.length !== r.values.length || typeof r.done !== "boolean") console.error(`Today: the stored item "${key}" holds data that the app does not read.`);
  const added = (raw as { added?: unknown }).added;
  return { done: r.done === true, exercise: typeof r.exercise === "string" ? r.exercise : null, values, ...(typeof added === "number" && Number.isFinite(added) ? { added } : {}) };
}
export const setTick = (item: StoredItem, done: boolean): StoredItem => ({ ...item, done, values: valuesOf(item) });
export function setValue(item: StoredItem, f: { unit: Unit; rep: number | null; side: Side | null }, value: number | null): StoredItem {
  const same = (v: StoredValue) => v.unit === f.unit && v.rep === f.rep && v.side === f.side;
  const values = valuesOf(item);
  const at = values.findIndex(same);
  if (value === null) { if (at >= 0) values.splice(at, 1); }
  else if (at >= 0) values[at].value = value;
  else values.push({ unit: f.unit, rep: f.rep, side: f.side, value });
  return { ...item, values };
}
// T58: a row with value fields folds. A tick closes it, an untick opens it, and a ticked row starts closed on every show.
export const rowFolds = (specs: FieldSpec[]): boolean => specs.length > 0;
export const startsClosed = (done: boolean, specs: FieldSpec[]): boolean => done && rowFolds(specs);
// T62: on an earlier date a row with value fields that holds a stored value starts closed too, also when it is not ticked, and shows its values as the summary.
// A row with no stored value stays open. PROVISIONAL: a row of an earlier date with no stored value starts open.
export const isEarlierDate = (date: string, now: string): boolean => date < now;
export const startsClosedOnDate = (done: boolean, specs: FieldSpec[], earlier: boolean, values: StoredValue[]): boolean =>
  rowFolds(specs) && (done || (earlier && values.length > 0));
// The fold arrow shows for a ticked row, and for a row of an earlier date that holds a stored value.
export const showsFoldArrow = (done: boolean, earlier: boolean, values: StoredValue[]): boolean => done || (earlier && values.length > 0);
// T59: the summary of the values of a closed ticked row, for example "Left 30, 30, 28 s · Right 30, 29, 27 s · 20 mm · 10 kg".
// A line of fields gives its values in field order; an empty field is left out; a line without a value is left out.
// PROVISIONAL: the exact wording and the separators of the summary.
export function valueSummary(specs: FieldSpec[], values: StoredValue[]): string {
  const parts: string[] = [];
  for (const g of ["left", "right", "reps", "whole"] as const) {
    const fs = specs.filter((f) => f.group === g);
    if (g === "whole") {
      for (const f of fs) { const v = storedValue({ done: false, exercise: null, values }, f); if (v !== undefined) parts.push(`${v} ${UNIT_SHORT[f.unit]}`); }
      continue;
    }
    const vs = fs.map((f) => storedValue({ done: false, exercise: null, values }, f)).filter((v): v is number => v !== undefined);
    if (vs.length) parts.push(`${g === "reps" ? "" : `${cap(g)} `}${vs.join(", ")} ${UNIT_SHORT[fs[0].unit]}`);
  }
  return parts.join(" \u00b7 ");
}
export const hasLog = (item: StoredItem | null | undefined): boolean => !!item && (item.done || item.values.length > 0);

// T28: a row of the log: the planned row (or an item with a log that the plan does not ask) with its stored item.
export interface LogRow {
  key: string | null; title: string; note: string | null; dose: string | null; exercise: string | null; doseRaw: Dose | null;
  planned: boolean; item: StoredItem | null;
  added: boolean; // an item that the climber added: it has the mark and the remove button
}
export interface LogParts { activity: LogRow[]; habits: LogRow[]; micro: LogRow[] }

// The row of an added item, with the part that shows it. An added key of an unknown kind has no row.
export function addedRow(model: TodayModel, cat: FitnessCatalog, key: string, item: StoredItem): { part: keyof LogParts; row: LogRow } | null {
  const exTitle = (id: string) => cat.exercises.find((e) => e.id === id)?.title ?? id;
  const setTitle = (id: string) => cat.side_quest_sets.find((s) => s.id === id)?.title ?? id;
  const [, kind, first, second] = key.split(":");
  const base = { key, doseRaw: null, planned: false, added: true, item };
  // The dose is the dose that the plan gives to the planned item of the same key on the date.
  const planDose = model.doses[key.slice(ADDED_PREFIX.length)];
  const dose = { dose: planDose?.dose ?? null, doseRaw: planDose?.doseRaw ?? null };
  if (kind === "activity" && (first === "climbing" || first === "fitness")) return { part: "activity", row: { ...base, title: ACTIVITY_LABEL[first], note: null, dose: null, exercise: null } };
  if (kind === "habit" && first) { const id = item.exercise ?? first; return { part: "habits", row: { ...base, ...dose, title: exTitle(id), note: null, exercise: id } }; }
  if (kind === "exercise" && first && second) { const id = item.exercise ?? second; return { part: "micro", row: { ...base, ...dose, title: exTitle(id), note: setTitle(first), exercise: id } }; }
  return null;
}

export function mergeLog(model: TodayModel, day: StoredDay | null, cat: FitnessCatalog): LogParts {
  const raw = day?.items && typeof day.items === "object" && !Array.isArray(day.items) ? day.items : {};
  const items: Record<string, StoredItem> = {};
  for (const [k, v] of Object.entries(raw)) { const it = sanitizeItem(k, v); if (it) items[k] = it; }
  const planned = (r: TodayRow): LogRow => ({ key: r.key, title: r.title, note: r.sideQuest, dose: r.dose, exercise: r.exercise, doseRaw: r.doseRaw, planned: true, added: false, item: items[r.key] ?? null });
  const a = model.activity;
  const parts: LogParts = {
    activity: [{ key: a.key, title: a.label, note: a.focus, dose: null, exercise: null, doseRaw: null, planned: true, added: false, item: a.key ? items[a.key] ?? null : null }],
    habits: model.habits.map(planned),
    micro: model.micro.map(planned),
  };
  const known = new Set([...parts.activity, ...parts.habits, ...parts.micro].map((r) => r.key));
  const exTitle = (id: string) => cat.exercises.find((e) => e.id === id)?.title ?? id;
  const setTitle = (id: string) => cat.side_quest_sets.find((s) => s.id === id)?.title ?? id;
  // An added item shows after the planned rows of its part, in the order of adding, also without a tick and without a value.
  const addedRows: { part: LogRow[]; row: LogRow; at: number }[] = [];
  for (const key of Object.keys(items).sort()) {
    const item = items[key];
    if (key.startsWith(ADDED_PREFIX)) {
      const made = addedRow(model, cat, key, item);
      if (made) addedRows.push({ part: parts[made.part], row: made.row, at: item.added ?? 0 });
      continue;
    }
    if (known.has(key) || !hasLog(item)) continue;
    const [kind, first, second] = key.split(":");
    const base = { key, dose: null, doseRaw: null, planned: false, added: false, item };
    if (kind === "activity") parts.activity.push({ ...base, title: ACTIVITY_LABEL[first] ?? first, note: null, exercise: null });
    else if (kind === "habit") { const id = item.exercise ?? first; parts.habits.push({ ...base, title: exTitle(id), note: null, exercise: id }); }
    else if (kind === "exercise") { const id = item.exercise ?? second; parts.micro.push({ ...base, title: exTitle(id), note: setTitle(first), exercise: id }); }
  }
  addedRows.sort((a, b) => a.at - b.at); // the sort is stable: items of one time keep the order of their keys
  for (const x of addedRows) x.part.push(x.row);
  return parts;
}

// T25: the text of a failed save names the cause that the app knows: a lost connection. Any other cause gets no cause.
export function describeSaveError(e: unknown): string {
  const code = typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "";
  if (code === "unavailable" || code === "deadline-exceeded") return "Not saved. Check the connection and try again.";
  return "Not saved. Try again later.";
}

// T66: the exercise log (concept/04-track/today.md, Exercise log). The window runs from the same day 3 calendar months before the
// current date; a month that lacks the day gives its last day. PROVISIONAL: the window of 3 months.
export const LOG_MONTHS = 3;
export function logWindowStart(now: string): string {
  const y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)) - 1, d = Number(now.slice(8, 10));
  const first = new Date(Date.UTC(y, m - LOG_MONTHS, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}
export interface LogEntry { date: string; done: boolean; summary: string }
// One entry for each date of the window with an item of the exercise that is ticked or holds a value, newest first. A planned and an
// added item of one exercise make one entry: done when either is ticked, the values of the first item (planned before added) that holds any.
// PROVISIONAL: one entry for each date.
export function exerciseLog(days: StoredDay[], exercise: string, cat: FitnessCatalog, now: string): LogEntry[] {
  const from = logWindowStart(now);
  const ex = cat.exercises.find((e) => e.id === exercise);
  const entries: LogEntry[] = [];
  for (const day of days) {
    if (day.date < from || day.date > now || typeof day.items !== "object" || day.items === null) continue;
    const keys = Object.keys(day.items).sort((a, b) => Number(a.startsWith(ADDED_PREFIX)) - Number(b.startsWith(ADDED_PREFIX)));
    const items = keys.map((k) => sanitizeItem(k, day.items[k])).filter((it): it is StoredItem => it !== null && it.exercise === exercise && hasLog(it));
    if (!items.length) continue;
    const withValues = items.find((it) => it.values.length > 0);
    const summary = withValues ? valueSummary(fieldsFor(ex?.title ?? exercise, ex, undefined, withValues.values), withValues.values) : "";
    entries.push({ date: day.date, done: items.some((it) => it.done), summary });
  }
  return entries.sort((a, b) => (a.date < b.date ? 1 : -1));
}
