// The day import of Session > Routes (concept/05-import.md, Day import; scenarios/import.md, I54 to I67): day data of 8a.nu or TopLogger
// becomes route records. Domain module: no DOM, no Firebase. It also holds the mapping rules of the seed import (comment, drills, tags, gym,
// wall and colour chips): app/scripts/import-history.mjs imports them from here, so the two imports share one copy. Node runs this file
// as it is (type stripping), so it holds only types that erase: no enum, no namespace, and no import of another module except `import type`.
import type { RouteRow, StoredRoute } from "./route-log";

// ---- The mapping files (data/import/mapping/) ----
export interface ImportMaps {
  m8a: { walls: Record<string, { chip: string | null }>; colours: Record<string, { chip: string }>; gyms: Record<string, { name: string; slug: string }>; crag_slugs: Record<string, { name: string; slug: string }> };
  mtl: { colours: Record<string, { chip: string }>; gyms: Record<string, { name: string; slug: string }> };
  exercises: Record<string, { drills: string[] }>;
  commentTags: Record<string, { field: string; min: number; max: number }>;
}
// The seed reports a mapping that lacks an entry; the app does not.
export type Report = (kind: "wall" | "colour" | "exercise" | "comment tag", what: string) => void;

// The comment without its tags, and the tags {field: value}. An unknown code, a value outside the range or a value that is no whole number
// adds no tag and a report. The last value of a code counts. "Ex:", "Warmup:" and "Note:" are text prefixes, not tags. The lines of the comment that
// start with "Note:" are not in `text`: `notes` holds their parts, and `parts` the text and the notes in comment order (see noteOf).
const NOTE_LINE = /^\s*note\s*:(.*)$/i; // PROVISIONAL: "Note:" matches case-insensitive, with optional spaces before the colon
export function parseComment(maps: ImportMaps, comment: string | null | undefined, report?: Report): { text: string; tags: Record<string, number>; notes: string[]; parts: string[] } {
  const known = Object.fromEntries(Object.entries(maps.commentTags).map(([k, v]) => [k.toUpperCase(), v]));
  const tags: Record<string, number> = {};
  const stripped = (comment ?? "").replace(/(?<![\w-])([A-Za-z]+):([^\s,;]+)/g, (whole, code: string, value: string) => {
    if (code.toLowerCase() === "note") return whole;
    const entry = known[code.toUpperCase()];
    if (!/^[0-9]+$/.test(value)) {
      if (["ex", "warmup"].includes(code.toLowerCase())) return whole;
      report?.("comment tag", `${code}:${value} (not a whole number)`);
    } else if (!entry) report?.("comment tag", `${code}:${value} (unknown code)`);
    else if (!(entry.min <= Number(value) && Number(value) <= entry.max)) report?.("comment tag", `${code}:${value} (outside ${entry.min} to ${entry.max})`);
    else tags[entry.field] = Number(value);
    return " ";
  }).replace(/^[\s,;]+/, "");
  const rest: string[] = [], notes: string[] = [], parts: string[] = [];
  let run: string[] = [];
  const flush = () => { const t = run.join("\n").trim(); if (t) parts.push(t); run = []; };
  for (const line of stripped.split("\n")) {
    const m = NOTE_LINE.exec(line);
    if (!m) { rest.push(line); run.push(line); continue; }
    flush();
    const n = m[1].trim();
    if (n) { notes.push(n); parts.push(n); }
  }
  flush();
  return { text: rest.join("\n").trim(), tags, notes, parts };
}

// The drill comment starts with Warmup:, Warm-up: or Ex:; its parts map alone, and the drills join in first-seen order.
export function drillsOf(maps: ImportMaps, comment: string | null | undefined, report?: Report): string[] {
  const m = /^(?:warm-?up|ex)\s*:\s*(.*)$/is.exec(parseComment(maps, comment, report).text);
  if (!m) return [];
  const out: string[] = [];
  for (const part of m[1].split(",")) {
    const text = part.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
    if (!text) continue;
    const entry = maps.exercises[text];
    if (!entry) { report?.("exercise", text); continue; }
    for (const d of entry.drills) if (!out.includes(d)) out.push(d);
  }
  return out;
}
// The drill chip of a route comment: "warmup" for the prefix Warmup: or Warm-up:, "ex" for Ex:, else null (the comment tags go first).
export function drillChipOf(maps: ImportMaps, comment: string | null | undefined): "warmup" | "ex" | null {
  const m = /^(warm-?up|ex)\s*:/i.exec(parseComment(maps, comment).text);
  return m ? (m[1].toLowerCase() === "ex" ? "ex" : "warmup") : null;
}
// The note of a route: the text of its comment with the tags stripped, when that text is no drill comment (Warmup:, Warm-up: or Ex:), and the
// text after "Note:" of each line that starts with it, all joined with a single space in comment order. A drill comment gives its "Note:" lines only.
// Null when nothing is left. Import, the route list and the training note use this one rule. The tag strip needs no mapping: every `code:number`
// leaves the text, known or not. PROVISIONAL: several parts join with a space; an empty "Note:" line gives no note; a "Note:" line is no drill text.
const DRILL_COMMENT = /^(?:warm-?up|ex)\s*:/i;
export function noteOf(comment: string | null | undefined): string | null {
  const { text, notes, parts } = parseComment({ commentTags: {} } as unknown as ImportMaps, comment);
  const joined = (DRILL_COMMENT.test(text) ? notes : parts).join(" ");
  return joined === "" ? null : joined;
}
export const tagsOf = (maps: ImportMaps, comment: string | null | undefined, report?: Report) => parseComment(maps, comment, report).tags;

// The slug of a gym by the gym id of the day data: the crag slug of 8a.nu or the gym id of TopLogger (the seed uses the same tables). Null when
// the mapping lacks it.
export function gymSlugById(maps: ImportMaps, source: string, id: unknown): string | null {
  const table = source === "8a.nu" ? maps.m8a.crag_slugs : maps.mtl.gyms;
  return typeof id === "string" && id ? table[id]?.slug ?? null : null;
}
export function wallChipOf(maps: ImportMaps, wallId: unknown, rawWall: unknown, report?: Report): string | null {
  const entry = maps.m8a.walls[String(wallId)];
  if (!entry) { report?.("wall", `${wallId} (${rawWall})`); return null; }
  return entry.chip;
}
// A two-colour key `HEX1+HEX2` wins; else each colour has its own chip. An unmapped hex gives null.
export function colourChipsOf(maps: ImportMaps, source: string, colour: string | null, colour2: string | null, report?: Report): [string | null, string | null] {
  const table = source === "8a.nu" ? maps.m8a.colours : maps.mtl.colours;
  const chip = (hex: string | null) => {
    if (!hex) return null;
    const entry = table[hex];
    if (!entry) { report?.("colour", `${source}:${hex}`); return null; }
    return entry.chip;
  };
  if (colour && colour2) { const both = table[`${colour}+${colour2}`]; if (both) return [both.chip, null]; }
  return [chip(colour), chip(colour2)];
}

// ---- Reading day data ----
// Day data is what the bookmarklets of tools/ copy: {source, date, rows: [...]}. A row holds the fields of tools/8a-day.md and
// tools/toplogger-day.md.
export type Raw = Record<string, unknown>;
export interface Day { source: "8a.nu" | "toplogger"; date: string; rows: Raw[] }
export const NOT_DAY = "This is not day data of 8a.nu or TopLogger. Copy it again with the bookmarklet."; // PROVISIONAL: the wording
// A route has no tries: a climb with more than 1 try in the day data refuses the whole file (nothing is saved). PROVISIONAL: the wording
export const manyTries = (r: Raw) => `${str(r.name) ?? `${typeof r.grade === "string" ? r.grade : "Unknown grade"} (${String(r.source_id)})`} has ${r.tries} tries. Log each go as its own route. Nothing is imported.`;
// A source_id twice in one file would give two rows one id: the whole file is refused. PROVISIONAL: the wording
export const duplicateId = (source: Day["source"], id: unknown) => `${source === "8a.nu" ? "Ascent" : "Climb"} ${String(id)} is in the file twice. Nothing is imported.`;
export const noRoutes = (date: string) => `No routes for ${date}.`;
const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const validDate = (d: unknown): d is string => {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const validRow = (r: unknown, source: string): r is Raw =>
  isObject(r) && ((typeof r.source_id === "string" && r.source_id !== "") || typeof r.source_id === "number") && (r.kind === "route" || (r.kind === "boulder" && source === "toplogger"));
export function readDay(text: string): { day: Day } | { error: string } {
  let v: unknown;
  try { v = JSON.parse(text); } catch { return { error: NOT_DAY }; }
  if (!isObject(v) || (v.source !== "8a.nu" && v.source !== "toplogger") || !validDate(v.date) || !Array.isArray(v.rows)) return { error: NOT_DAY };
  const source = v.source, rows = v.rows as unknown[];
  if (!rows.every((r) => validRow(r, source))) return { error: NOT_DAY };
  if (rows.length === 0) return { error: noRoutes(v.date) };
  const seen = new Set<string>();
  for (const r of rows as Raw[]) {
    const id = String(r.source_id);
    if (seen.has(id)) return { error: duplicateId(source, r.source_id) };
    seen.add(id);
  }
  const many = (rows as Raw[]).find((r) => typeof r.tries === "number" && r.tries > 1);
  if (many) return { error: manyTries(many) };
  return { day: { source, date: v.date, rows: rows as Raw[] } };
}

// ---- The rows of the preview ----
export const GRADE = /^[2-7]([abc]\+?)?$/;
const RESULTS = ["onsight", "flash", "redpoint", "go"];
export const RESULT_CHOICES: [string, string][] = [["onsight", "Onsight"], ["flash", "Flash"], ["redpoint", "Redpoint"], ["go", "Go"]];
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const upper = (v: unknown): string | null => (typeof v === "string" && v ? v.toUpperCase() : null);

export interface ImportRow {
  id: string;
  source: "8a.nu" | "toplogger";
  kind: "route" | "boulder";
  record: StoredRoute; // the record before the picks: `rope` and `result` come from the picks
  ropeChoice: boolean; // a TopLogger route: the climber can change the rope
  rope: string | null; // the rope that the row starts with
  result: string | null; // the result that the row starts with (null: the climber picks one)
  needsResult: boolean; // the day data gives no result: four result buttons
  tag: string | null; // "warm-up: <text>" or "exercise: <text>"
  note: string | null; // "note: <text>": the comment of a route that is no drill comment
  noDrillLink: boolean;
  saved: boolean; // the routes of the date already hold this id
  problem: string | null; // the row is not imported
}
// What a stored route of the date gives to a re-import: its id, its rope and its result.
export interface StoredPick { id: string; rope: string | null; result: string | null }

const TAG_LABEL: Record<string, string> = { warmup: "warm-up", ex: "exercise" };
// The tag of a drill comment (its tags stripped), as the drills read it: "warm-up: <text>" or "exercise: <text>".
function tagOf(maps: ImportMaps, comment: string | null): { tag: string; hasText: boolean } | null {
  const m = /^(warm-?up|ex)\s*:\s*([\s\S]*)$/i.exec(parseComment(maps, comment).text);
  if (!m) return null;
  const label = TAG_LABEL[m[1].toLowerCase() === "ex" ? "ex" : "warmup"], t = m[2].trim();
  return { tag: t ? `${label}: ${t}` : label, hasText: t !== "" };
}
export const unknownGym = (name: unknown) => `Gym ${typeof name === "string" && name ? name : "(none)"} is not known.`; // PROVISIONAL: the wording
export const notAppGrade = (g: string) => `${g} is not a grade of the app. Not imported.`; // PROVISIONAL: the wording
export const UNKNOWN_GRADE = "Unknown grade. Not imported."; // PROVISIONAL: the wording
export const TOO_LONG = "A text is too long. Not imported."; // PROVISIONAL: the wording

// The ids of the routes of a date by source: `<date>-8a<id>` and `<date>-tl<id>`.
const idsOf = (ids: string[], date: string, prefix: "8a" | "tl") => ids.filter((id) => id.startsWith(`${date}-${prefix}`));

// The rows of a day, in climbing order: the oldest ascent id of 8a.nu first; TopLogger routes first, then boulders, each as the bookmarklet
// gives them. An 8a.nu day on a date that holds TopLogger routes gives no rows (leftOut). A re-import starts from the rope and the result
// that the stored route holds.
export function importRows(day: Day, maps: ImportMaps, stored: StoredPick[]): ImportRow[] {
  if (leftOut(day, stored.map((s) => s.id)) > 0) return [];
  const byId = new Map(stored.map((s) => [s.id, s]));
  const tl = day.source === "toplogger";
  const items = tl ? [...day.rows.filter((r) => r.kind !== "boulder"), ...day.rows.filter((r) => r.kind === "boulder")] : [...day.rows].sort((a, b) => Number(a.source_id) - Number(b.source_id));
  return items.map((r) => {
    const kind: "route" | "boulder" = r.kind === "boulder" ? "boulder" : "route";
    const sourceId = String(r.source_id);
    const id = `${day.date}-${tl ? "tl" : "8a"}${sourceId}`;
    const extra: Raw = isObject(r.extra) ? r.extra : {};
    const gym = typeof r.gym === "string" ? r.gym : null;
    const slug = gymSlugById(maps, day.source, r.gym_id);
    const rawGrade = typeof r.grade === "string" ? r.grade.toLowerCase() : null;
    const [colourChip, colour2Chip] = colourChipsOf(maps, day.source, upper(r.colour), upper(r.colour2));
    const comment = str(r.comment);
    const drills = drillsOf(maps, comment);
    const tagged = tagOf(maps, comment);
    const old = byId.get(id);
    // The day data of the bookmarklets (a source format) says "attempt" for a go; the record says "go".
    const given = r.result === "attempt" ? "go" : r.result;
    let result: string | null = RESULTS.includes(String(given)) ? (given as string) : null;
    const needsResult = result === null;
    if (needsResult && old?.result) result = old.result; // a re-import keeps the result that the climber picked
    let rope: string | null;
    if (kind === "boulder") rope = null;
    else if (tl) rope = old?.rope ?? (r.rope === "lead" ? "lead" : "top_rope"); // a re-import keeps the rope that the climber picked
    else rope = r.rope === "top_rope" ? "top_rope" : "lead";
    const record: StoredRoute = {
      id, date: day.date, source: day.source, source_id: sourceId, kind, grade: rawGrade as string, rope, result, repeat: r.repeat === true,
      name: typeof r.name === "string" ? r.name : null, wall: typeof r.wall === "string" ? r.wall : null, colour: upper(r.colour), colour2: upper(r.colour2), comment, gym, gym_slug: slug as string,
      extra: { project: extra.project === true, zlaggable_id: !tl && Number.isInteger(extra.zlaggable_id) ? (extra.zlaggable_id as number) : null },
      wall_chip: tl ? null : wallChipOf(maps, extra.wall_id, r.wall), colour_chip: colourChip, colour2_chip: colour2Chip,
      drills, tags: tagsOf(maps, comment),
    };
    let problem: string | null = null;
    if (!slug) problem = unknownGym(r.gym);
    else if (!rawGrade) problem = UNKNOWN_GRADE;
    else if (!GRADE.test(rawGrade)) problem = notAppGrade(rawGrade);
    else if ((record.name ?? "").length > 200 || (record.wall ?? "").length > 200 || (record.comment ?? "").length > 1000) problem = TOO_LONG;
    return {
      id, source: day.source, kind, record, ropeChoice: tl && kind === "route", rope, result, needsResult, tag: tagged?.tag ?? null, note: noteOf(comment) === null ? null : `note: ${noteOf(comment)}`, noDrillLink: tagged?.hasText === true && drills.length === 0,
      saved: byId.has(id), problem,
    };
  });
}

// The stored route as the view reads it: what a re-import keeps.
export const pickOf = (r: Pick<RouteRow, "id" | "rope" | "result">): StoredPick => ({ id: r.id, rope: r.rope, result: r.result });

// ---- The date, the other source, the save ----
export const otherDate = (day: Day, date: string): boolean => day.date !== date;
// An 8a.nu day on a date that holds TopLogger routes: the number of those routes (the 8a.nu routes are left out).
export const leftOut = (day: Day, ids: string[]): number => (day.source === "8a.nu" ? idsOf(ids, day.date, "tl").length : 0);
export const leftOutLine = (n: number) => `${n} TopLogger route${n === 1 ? "" : "s"} of this date. The 8a.nu routes are left out.`; // PROVISIONAL: the wording
// A TopLogger day that saves a route (a boulder never counts) replaces the 8a.nu routes of the date.
export const replacedIds = (day: Day, ids: string[], routesSaved: number): string[] => (day.source === "toplogger" && routesSaved > 0 ? idsOf(ids, day.date, "8a") : []);
export const replacesLine = (n: number) => `Replaces ${n} 8a.nu route${n === 1 ? "" : "s"} of this date.`; // PROVISIONAL: the wording of the singular

export interface RowPick { tick: boolean; rope: string | null; result: string | null }
// A row can be imported when it has no problem and, ticked, a result.
export const canTick = (r: ImportRow): boolean => r.problem === null;
export const ticked = (rows: ImportRow[], picks: RowPick[]): ImportRow[] => rows.filter((r, i) => canTick(r) && picks[i].tick);
export const missingResults = (rows: ImportRow[], picks: RowPick[]): number => rows.filter((r, i) => canTick(r) && picks[i].tick && !picks[i].result).length;
export const pickLine = (n: number) => `Pick a result for each route (${n} left).`; // PROVISIONAL: the wording
export const saveLabel = (routes: number) => `Save ${routes} route${routes === 1 ? "" : "s"}`;
// The record that a row saves with its picks.
export function recordOf(row: ImportRow, pick: RowPick): StoredRoute {
  return { ...row.record, rope: row.kind === "boulder" ? null : row.ropeChoice ? pick.rope : row.record.rope, result: row.needsResult ? pick.result : row.record.result };
}
export const savedLine = (saved: number, all: number) => (saved === all ? `Saved ${all} route${all === 1 ? "" : "s"}.` : `Saved ${saved} of ${all} routes. Save again to retry.`);
export const NOTES_FAILED = "The training notes are not all written. Rebuild notes in Training repairs them."; // PROVISIONAL: the wording
export const DELETE_FAILED = "The 8a.nu routes of this date are not all deleted. Save again to retry."; // PROVISIONAL: the wording
