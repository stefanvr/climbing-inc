// The measure of one date (scenarios/track/measure.md, M1 to M14, M18, M26, M27): the rows of the form from Program and the Catalog, the form,
// the refusals, the merge into the measure of the date, the stored shape (concept/04-track/measure.md, Measure record), the order of
// the history, the reading of a stored record that may be malformed, and the order of saves and reads. Pure functions, no DOM and no
// Firebase: the view (measure-view.ts) and the store (measure-store.ts) use them.
import { setExercises } from "./catalog";
import type { Exercise, FitnessCatalog } from "./catalog";
import type { Plan, Program } from "./plan";
import { testLabel } from "./plan-logic";
import { orderedRuns } from "./ordered-store";

export const LATER = "A measure can be logged on its date or later.";
export const READ_FAILED = "The measures did not load. Try again later.";
export const NO_MEASURES = "No measures yet.";
export const NO_MEASURE_LOGGED = "(no measure logged)"; // the summary of a closed card on a date without a stored measure
export const SAVED = "Saved.";
export const NOTHING_TO_SAVE = "Nothing to save."; // a save with every field empty and no note
export const UNSAVED = "Not saved yet."; // as in Session: the form holds input that differs from the stored measure
export const NUMBER_PROBLEM = "Enter numbers only, such as 12 or 91.6.";
export const STEP_PROBLEM = "Pick a step.";
// PROVISIONAL: the limits set by the builder. The rules of firestore.rules keep the same limits (concept/04-track/measure.md).
export const NOTE_LIMIT = 2000;
export const VALUE_LIMIT = 100000;
export const UNITS = ["reps", "seconds", "kg"];

export type Side = "left" | "right";
export interface MeasureResult { id: string; side: Side | null; value: number; step: string | null; unit: string }
// The measure record: climbers/{uid}/measures/{date}.
export interface StoredMeasure { date: string; note: string; results: MeasureResult[] }
// Where the view reads and writes the measures. `read` and `list` give the stored records as they are, unchecked. `save` applies a
// change to the record that the transaction reads and stores the result; it rejects without a server and writes nothing later.
export interface MeasureStore {
  read(date: string): Promise<unknown>;
  list(): Promise<unknown[]>;
  save(date: string, apply: (old: unknown) => StoredMeasure): Promise<StoredMeasure>;
  // A save whose view is gone reports its failure here (as the day store does); a view that is on the page listens.
  reportFailure?(date: string, error: unknown): void;
  onFailure?(listener: (date: string, error: unknown) => boolean): () => void;
}

// The saves of one date run one after the other, and a read of a date waits until the saves of that date have ended.
export function orderedMeasureStore(inner: MeasureStore): MeasureStore {
  const runs = orderedRuns();
  return {
    read: (date) => (runs.busy(date) ? runs.after(date, () => inner.read(date)) : inner.read(date)),
    list: () => inner.list(),
    save: (date, apply) => runs.after(date, () => inner.save(date, apply)),
    reportFailure: runs.reportFailure,
    onFailure: runs.onFailure,
  };
}

// M1: one row for each test value of Program, in plan order. A ladder row offers the steps of the set of its side quest (M2).
export interface TestRow {
  id: string; label: string; kind: "ladder" | "own";
  steps: { id: string; title: string }[]; // a ladder row: the steps of the set, in set order
  unit: string | null; perSide: boolean; // an own row: its unit, and whether it has a field for each hand
}
export function testRows(program: Program | null | undefined, cat: FitnessCatalog): TestRow[] {
  const exercise = (id: string): Exercise | undefined => cat.exercises.find((e) => e.id === id);
  return (program?.test_values ?? []).map((t) => {
    const set = cat.side_quest_sets.find((s) => s.id === program!.side_quests.find((q) => q.side_quest === t.side_quest)?.set);
    return {
      id: t.id, label: testLabel(t.id), kind: t.kind,
      steps: t.kind === "ladder" ? setExercises(set).map((id) => ({ id, title: exercise(id)?.title ?? id })) : [],
      unit: t.kind === "own" ? t.unit ?? null : null, perSide: t.kind === "own" && !!t.per_side,
    };
  });
}

// What the shell shows for the plan record. Nothing while it loads or after a failed read; the line of Program for a plan record that is
// missing or has no Program; the form otherwise.
export type MeasureGate = { show: "nothing" } | { show: "no-program" } | { show: "form"; program: Program };
export const measureGate = (p: Plan | null | "failed" | undefined): MeasureGate => (p === undefined || p === "failed" ? { show: "nothing" } : p === null || !p.program ? { show: "no-program" } : { show: "form", program: p.program });
// M2: a stored step that the set of the row lacks (the set changed) shows as one extra option with its id. Gives the id, or null.
export const extraStep = (row: TestRow, step: string | null): string | null => (step !== null && !row.steps.some((s) => s.id === step) ? step : null);

// M3, M4: the unit and the sides of a ladder row come from the exercise of the chosen step; an own row has its own.
const unitOf = (ex: Exercise | undefined): string | null => {
  const u = ([] as string[]).concat(ex?.unit ?? [])[0];
  return UNITS.includes(u) ? u : null;
};
export function unitFor(row: TestRow, step: string | null, cat: FitnessCatalog): string | null {
  if (row.kind === "own") return row.unit;
  return step ? unitOf(cat.exercises.find((e) => e.id === step)) : null;
}
export function sidesFor(row: TestRow, step: string | null, cat: FitnessCatalog): (Side | null)[] {
  const sided = row.kind === "own" ? row.perSide : !!step && !!cat.exercises.find((e) => e.id === step)?.per_side;
  return sided ? ["left", "right"] : [null];
}

// What the form holds. The values are the texts as typed: `single` for a value without a side.
export interface RowForm { step: string | null; values: { single: string; left: string; right: string } }
export interface MeasureForm { rows: Record<string, RowForm>; note: string }
const emptyRow = (): RowForm => ({ step: null, values: { single: "", left: "", right: "" } });
export const emptyForm = (rows: TestRow[]): MeasureForm => ({ rows: Object.fromEntries(rows.map((r) => [r.id, emptyRow()])), note: "" });
export const sideKey = (s: Side | null): "single" | Side => s ?? "single";

// M11: the form of a date that holds a measure shows its stored steps and values.
export function formOf(stored: StoredMeasure | null, rows: TestRow[], _cat?: FitnessCatalog): MeasureForm {
  const f = emptyForm(rows);
  if (!stored) return f;
  for (const r of stored.results) {
    const row = f.rows[r.id];
    if (!row) continue;
    row.values[sideKey(r.side)] = String(r.value);
    if (r.step !== null && row.step === null) row.step = r.step;
  }
  f.note = stored.note;
  return f;
}

// M20: two forms are the same when their values are the same. White space around a value or the note is no difference.
export function sameForm(a: MeasureForm, b: MeasureForm): boolean {
  const n = (f: MeasureForm) => JSON.stringify({ note: f.note.trim(), rows: Object.fromEntries(Object.entries(f.rows).map(([id, r]) => [id, { step: r.step, values: { single: r.values.single.trim(), left: r.values.left.trim(), right: r.values.right.trim() } }])) });
  return n(a) === n(b);
}

// M5: "12", "12.5" and "12,5" are numbers. Anything else is refused. An empty text is no value.
const parse = (text: string): number | null | "bad" => {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d+([.,]\d+)?$/.test(t)) return "bad";
  const n = Number(t.replace(",", "."));
  return n <= VALUE_LIMIT ? n : "bad";
};
export const noteProblem = (note: string): string | null => {
  const n = note.trim().length;
  return n > NOTE_LIMIT ? `The note is too long: ${n} of ${NOTE_LIMIT} characters.` : null;
};

export interface Problems { steps: Record<string, string>; values: Record<string, string> } // values by `${row id}:${side or ""}`
export const valueKey = (id: string, side: Side | null) => `${id}:${side ?? ""}`;
// M5, M6, M10, M18: the entries that a save writes, or the problems that refuse it. An empty field is no entry. A ladder value
// without a step is refused. `empty` is true when there is no entry and no note: that save stores nothing.
export function prepareSave(form: MeasureForm, rows: TestRow[], cat: FitnessCatalog): { problems: Problems; entries: MeasureResult[]; note: string; empty: boolean } {
  const problems: Problems = { steps: {}, values: {} };
  const entries: MeasureResult[] = [];
  for (const row of rows) {
    const f = form.rows[row.id] ?? emptyRow();
    const step = row.kind === "ladder" ? f.step : null;
    for (const side of sidesFor(row, step, cat)) {
      const v = parse(f.values[sideKey(side)]);
      if (v === null) continue;
      if (v === "bad") { problems.values[valueKey(row.id, side)] = NUMBER_PROBLEM; continue; }
      if (row.kind === "ladder" && !step) { problems.steps[row.id] = STEP_PROBLEM; continue; }
      const unit = unitFor(row, step, cat);
      if (unit !== null) entries.push({ id: row.id, side, value: v, step, unit }); // a step of the Catalog has a unit that the app knows
    }
  }
  const note = form.note.trim();
  return { problems, entries, note, empty: entries.length === 0 && note === "" };
}

const sideRank = (s: Side | null) => (s === null ? 0 : s === "left" ? 1 : 2);
// The results in plan order, then side. A test value that Program lacks comes last.
const sortResults = (rs: MeasureResult[], order: string[]): MeasureResult[] => {
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return [...rs].sort((a, b) => rank(a.id) - rank(b.id) || sideRank(a.side) - sideRank(b.side));
};

// M6 to M10, M21: the measure after a save. A result replaces the stored result of the same test value and side; every other result
// stays. When the entries of a test value have a kind of side that the stored results lack (a result without a side and a result with
// left or right), the save replaces every stored result of that test value. A note replaces the stored note; an empty note keeps it.
// `old` is the record that the transaction reads, as it is.
export function mergeMeasure(old: unknown, entries: MeasureResult[], note: string, date: string, order: string[]): StoredMeasure {
  const prev = readMeasure(old, date) ?? { date, note: "", results: [] };
  const sided = (rs: MeasureResult[]) => rs.map((r) => r.side !== null);
  const wholeTest = (id: string): boolean => {
    const was = sided(prev.results.filter((r) => r.id === id)), now = sided(entries.filter((e) => e.id === id));
    return (now.includes(true) && was.includes(false)) || (now.includes(false) && was.includes(true));
  };
  const replaced = (r: MeasureResult) => wholeTest(r.id) || entries.some((e) => e.id === r.id && e.side === r.side);
  const text = note.trim();
  return { date, note: text !== "" ? text : prev.note, results: sortResults([...prev.results.filter((r) => !replaced(r)), ...entries.map((e) => ({ ...e }))], order) };
}

// A stored record may hold what the app never writes (the rules check the values they can, a client may be older or newer). The
// reading keeps what it can read and writes one console error. A value that is no object is no measure. The next save replaces the
// record with what could be read.
const isResult = (r: unknown): r is MeasureResult => {
  const x = r as Partial<MeasureResult> | null;
  return typeof x === "object" && x !== null && !Array.isArray(x) && typeof x.id === "string" && x.id !== "" && (x.side === null || x.side === "left" || x.side === "right")
    && typeof x.value === "number" && Number.isFinite(x.value) && (x.step === null || typeof x.step === "string") && typeof x.unit === "string" && UNITS.includes(x.unit);
};
export function readMeasure(raw: unknown, date: string): StoredMeasure | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) { console.error(`Measure: the stored measure of ${date} is no measure.`); return null; }
  const r = raw as { note?: unknown; results?: unknown };
  const list = Array.isArray(r.results) ? r.results : [];
  const good = list.filter(isResult);
  const results: MeasureResult[] = [];
  for (const x of good) {
    const at = results.findIndex((y) => y.id === x.id && y.side === x.side);
    const rec = { id: x.id, side: x.side, value: x.value, step: x.step, unit: x.unit };
    if (at >= 0) results[at] = rec; else results.push(rec); // one result for each pair: the last one counts
  }
  if (!Array.isArray(r.results) || good.length !== list.length || results.length !== good.length || typeof r.note !== "string") {
    console.error(`Measure: the stored measure of ${date} holds data that the app does not read.`);
  }
  return { date, note: typeof r.note === "string" ? r.note : "", results };
}

// M13: the history, newest first by date.
export const newestFirst = <T extends { date: string }>(ms: T[]): T[] => [...ms].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
export function readMeasures(raws: unknown[], order: string[]): StoredMeasure[] {
  const out: StoredMeasure[] = [];
  for (const raw of raws) {
    const date = typeof raw === "object" && raw !== null ? (raw as { date?: unknown }).date : undefined;
    if (typeof date !== "string") continue;
    const m = readMeasure(raw, date);
    if (m) out.push({ ...m, results: sortResults(m.results, order) });
  }
  return newestFirst(out);
}

// M13: "Push-ups: 13 reps (Knee push-ups)", "Slackline stand, left: 5 seconds (Slackline — standing)". The value, the side, the step
// and the unit are the stored ones; an id that Program or the Catalog lacks shows as stored.
export function resultLine(r: MeasureResult, rows: TestRow[], cat: FitnessCatalog): string {
  const row = rows.find((x) => x.id === r.id);
  const title = r.step === null ? null : cat.exercises.find((e) => e.id === r.step)?.title ?? r.step;
  return `${row?.label ?? r.id}${r.side ? `, ${r.side}` : ""}: ${r.value} ${r.unit}${title ? ` (${title})` : ""}`;
}

// M26: only an earlier date starts closed; the current date starts open (a later date shows no card, M14).
export const sectionStartsOpen = (date: string, now: string): boolean => date >= now;
// M27: the summary of the closed card: each stored result as the history row shows it, then the note. PROVISIONAL: the separator " · " and the label
// "Note: " are those of the Climbing session summary (S24). A stored measure with nothing to show gives no text.
export function measureSummary(stored: StoredMeasure | null, rows: TestRow[], cat: FitnessCatalog): string {
  if (!stored) return NO_MEASURE_LOGGED;
  const parts = stored.results.map((r) => resultLine(r, rows, cat));
  if (stored.note.trim()) parts.push(`Note: ${stored.note.trim()}`);
  return parts.join(" \u00b7 ");
}
