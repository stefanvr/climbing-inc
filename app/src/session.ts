// The climbing session of one date (scenarios/track/session.md, S4, S13 to S16): the form, its defaults, the stored shape
// (concept/04-track/session.md, Session record), the reading of a stored record that may be malformed, the groups of the gym
// select, and the order of saves and reads. Pure functions, no DOM and no Firebase: the view (session-view.ts) and the store
// (session-store.ts) use them.
import type { Basecamp, Location } from "./basecamp";
import type { Gym } from "./gym";
import type { Plan } from "./plan";
import { plannedClimbingFocus, type DayActivity } from "./today";
import { orderedRuns } from "./ordered-store";

export const FOCI = ["endurance", "projecting", "strength", "technique"];
export const INTENSITIES = ["easy", "moderate", "hard"];
export const ADDITIONS = ["lead", "bouldering"]; // PROVISIONAL: a fixed list, because the plan holds no additions now
export const SYMPTOMS = ["fingers", "ankle", "knee", "fatigue"] as const;
export const LEVELS = ["none", "mild", "strong"] as const;
export const NOTE_LIMIT = 5000;
export type Symptom = (typeof SYMPTOMS)[number];
export type Level = (typeof LEVELS)[number];

// What the form holds. `location` is the id of a Basecamp location, or null; `gym` is the slug of the gym. The two are a pair as
// stored: a save keeps both until the climber changes Location or the gym select. `note` is the text as typed.
export interface SessionForm {
  location: string | null; gym: string | null; focus: string | null; intensity: string | null; additions: string[];
  feel: number | null; lead: number | null; symptoms: Record<Symptom, Level>; note: string;
}
// The session record: climbers/{uid}/sessions/{date}. The ids are stored, not the names.
export interface StoredSession {
  date: string; location: string | null; gym_slug: string | null; focus: string | null; intensity: string | null; additions: string[];
  feel: number | null; lead_confidence: number | null; symptoms: Record<Symptom, Level>; note: string | null;
}
// Where the view reads and writes the session record. A save replaces the session of its date as a whole and rejects without
// a server. `read` gives the stored record as it is, unchecked. `visited` gives the gym slugs of the stored sessions.
export interface SessionStore {
  read(date: string): Promise<unknown>;
  save(date: string, session: StoredSession): Promise<void>;
  visited(): Promise<string[]>;
  // A save whose view is gone reports its failure here (as the day store does); a view that is on the page listens.
  reportFailure?(date: string, error: unknown): void;
  onFailure?(listener: (date: string, error: unknown) => boolean): () => void;
}

// S11: the saves of one date run one after the other, and a read of a date waits until the saves of that date have ended.
export function orderedSessionStore(inner: SessionStore): SessionStore {
  const runs = orderedRuns();
  return {
    read: (date) => (runs.busy(date) ? runs.after(date, () => inner.read(date)) : inner.read(date)),
    save: (date, session) => runs.after(date, () => inner.save(date, session)),
    visited: () => inner.visited(),
    reportFailure: runs.reportFailure,
    onFailure: runs.onFailure,
  };
}

export const climbingLocations = (b: Basecamp | null | undefined): Location[] => (b?.setup.locations ?? []).filter((l) => l.activities.includes("climbing"));
// A gym that a Basecamp location has (its field `gym`) is that location.
export const locationOfGym = (b: Basecamp | null | undefined, slug: string): string | null => climbingLocations(b).find((l) => l.gym === slug)?.id ?? null;

// The records that the shell gives the Session view: nothing (null) while the plan record or the Basecamp record loads. A failed record
// gives no default focus, or no Location chip: the form still works.
export const sessionRecords = (p: Plan | null | "failed" | undefined, b: Basecamp | null | "failed" | undefined): { plan: Plan | null; basecamp: Basecamp | null } | null =>
  (p === undefined || b === undefined ? null : { plan: p === "failed" ? null : p, basecamp: b === "failed" ? null : b });
// S4: the base location of Basecamp, when it is a location with climbing.
export const baseLocation = (b: Basecamp | null | undefined): Location | null => climbingLocations(b).find((l) => l.id === b?.setup.base_location_id) ?? null;
// S15: a Location chip pressed gives its location and its gym (the field `gym`, or none).
export const pressLocation = (b: Basecamp | null | undefined, id: string): { location: string; gym: string | null } => ({ location: id, gym: climbingLocations(b).find((l) => l.id === id)?.gym ?? null });
// S15: a Location chip is pressed when the form holds a location with climbing.
export const onLocationChip = (b: Basecamp | null | undefined, location: string | null): boolean => climbingLocations(b).some((l) => l.id === location);
// S15: a choice in the gym select. An empty choice, with no chip pressed, selects the base location and its gym; with a chip pressed it
// changes nothing. A gym that a Basecamp location has selects that location too.
export function chooseGym(b: Basecamp | null | undefined, cur: { location: string | null; gym: string | null }, slug: string): { location: string | null; gym: string | null } {
  if (slug !== "") return { location: locationOfGym(b, slug), gym: slug };
  if (onLocationChip(b, cur.location)) return { location: cur.location, gym: cur.gym };
  const base = baseLocation(b);
  return { location: base?.id ?? null, gym: base?.gym ?? null };
}
// S15: the select shows the gym when no chip is pressed, and nothing otherwise.
export const gymSelectValue = (b: Basecamp | null | undefined, cur: { location: string | null; gym: string | null }): string => (onLocationChip(b, cur.location) ? "" : cur.gym ?? "");
// S15: a stored gym that the gym list lacks shows as one extra option, with the slug as its text. Gives the slug, or null.
export const unknownGym = (gyms: Gym[], gym: string | null): string | null => (gym !== null && !gyms.some((g) => g.slug === gym) ? gym : null);

const noSymptoms = (): Record<Symptom, Level> => ({ fingers: "none", ankle: "none", knee: "none", fatigue: "none" });
const emptyForm = (): SessionForm => ({ location: null, gym: null, focus: null, intensity: null, additions: [], feel: null, lead: null, symptoms: noSymptoms(), note: "" });

// S4: the base location is pressed, and the focus of the plan is the only other default.
export function defaultForm(date: string, plan: Plan | null | undefined, basecamp: Basecamp | null | undefined): SessionForm {
  const base = baseLocation(basecamp);
  const focus = plannedClimbingFocus(plan, date);
  return { ...emptyForm(), location: base?.id ?? null, gym: base?.gym ?? null, focus: focus && FOCI.includes(focus) ? focus : null };
}

const sortedAdditions = (a: string[]): string[] => ADDITIONS.filter((x) => a.includes(x));

// S15: the record of a form. The gym is the gym of the pair that the form holds: the field `gym` of the Basecamp location that the
// climber pressed, the slug that the climber chose, or what was stored.
export function toStored(form: SessionForm, date: string, _basecamp?: Basecamp | null): StoredSession {
  const note = form.note.trim();
  return {
    date, location: form.location, gym_slug: form.gym,
    focus: form.focus, intensity: form.intensity, additions: sortedAdditions(form.additions), feel: form.feel, lead_confidence: form.lead,
    symptoms: { fingers: form.symptoms.fingers, ankle: form.symptoms.ankle, knee: form.symptoms.knee, fatigue: form.symptoms.fatigue },
    note: note === "" ? null : note,
  };
}

// S16: a stored record may hold what the app never writes (the rules check the values they can, a client may be older or
// newer). The form shows what it can read and the rest as empty, and the console shows one error. A value that is no
// object is read as no session. The next save replaces the record.
const isText = (v: unknown, max = 100): v is string => typeof v === "string" && v.length <= max;
const isScale = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5;
export function readSession(raw: unknown, date: string): SessionForm | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) { console.error(`Session: the stored session of ${date} is no session.`); return null; }
  const r = raw as Record<string, unknown>;
  let bad = false;
  const pick = <T>(v: unknown, ok: (x: unknown) => boolean, empty: T): T => { if (v === null || v === undefined) return empty; if (ok(v)) return v as T; bad = true; return empty; };
  const form = emptyForm();
  const location = pick<string | null>(r.location, (x) => isText(x), null);
  const gym = pick<string | null>(r.gym_slug, (x) => isText(x), null);
  form.location = location;
  form.gym = gym;
  form.focus = pick<string | null>(r.focus, (x) => typeof x === "string" && FOCI.includes(x), null);
  form.intensity = pick<string | null>(r.intensity, (x) => typeof x === "string" && INTENSITIES.includes(x), null);
  form.feel = pick<number | null>(r.feel, isScale, null);
  form.lead = pick<number | null>(r.lead_confidence, isScale, null);
  form.note = pick<string>(r.note, (x) => typeof x === "string", "");
  if (Array.isArray(r.additions)) {
    form.additions = sortedAdditions(r.additions.filter((x): x is string => typeof x === "string"));
    if (form.additions.length !== r.additions.length) bad = true;
  } else if (r.additions !== null && r.additions !== undefined) bad = true;
  if (typeof r.symptoms === "object" && r.symptoms !== null && !Array.isArray(r.symptoms)) {
    const s = r.symptoms as Record<string, unknown>;
    for (const k of SYMPTOMS) { const v = s[k]; if ((LEVELS as readonly unknown[]).includes(v)) form.symptoms[k] = v as Level; else bad = true; }
  } else if (r.symptoms !== null && r.symptoms !== undefined) bad = true;
  if (bad) console.error(`Session: the stored session of ${date} holds data that the app does not read.`);
  return form;
}

// S13: two forms are the same when their values are the same. White space around the note is no difference.
export function sameForm(a: SessionForm, b: SessionForm): boolean {
  const n = (f: SessionForm) => JSON.stringify({ ...f, additions: sortedAdditions(f.additions), note: f.note.trim() });
  return n(a) === n(b);
}

// S14: the limit of the note is the limit of the rules. The text is the text that Save stores (trimmed).
export function noteProblem(note: string): string | null {
  const n = note.trim().length;
  return n > NOTE_LIMIT ? `The note is too long: ${n} of ${NOTE_LIMIT} characters.` : null;
}

// S3: the select "Other gym" has two groups, each in name order: the visited gyms, then the other gyms.
const collator = new Intl.Collator("en", { sensitivity: "base" });
export function gymGroups(gyms: Gym[], visited: string[]): { visited: Gym[]; more: Gym[] } {
  const byName = (a: Gym, b: Gym) => collator.compare(a.name, b.name);
  return { visited: gyms.filter((g) => visited.includes(g.slug)).sort(byName), more: gyms.filter((g) => !visited.includes(g.slug)).sort(byName) };
}

// S23, S24: the summary line of a closed form. The current date shows four fields; an earlier date shows every field that is not
// empty. An empty field is left out. The view shows the text and decides nothing. The labels, the order and the separator are decided by the user.
// S22: an earlier date starts closed. The current date and a later date start open when their activity is Climbing, and closed when it is
// Fitness, a test or none (the activity that Today shows). A plan that cannot tell the activity (null) keeps them open. A later date shows no form (S12).
// PROVISIONAL: without a Schedule the section starts open.
export const sectionStartsOpen = (date: string, now: string, activity: DayActivity | null = null): boolean => date >= now && (activity === null || activity === "climbing");
// An earlier date without a stored session has the kind "none": its summary does not follow the defaults of the plan.
export type SummaryKind = "today" | "past" | "none";
export const summaryKind = (date: string, now: string, stored: boolean): SummaryKind => (date < now ? (stored ? "past" : "none") : "today");
export interface SummaryNames { location(id: string): string | null; gym(slug: string): string | null }
export function sessionSummary(form: SessionForm, kind: SummaryKind, names: SummaryNames): string {
  if (kind === "none") return "(no session logged)";
  const parts: string[] = [];
  if (kind === "past") {
    const place = (form.location !== null ? names.location(form.location) : null) ?? (form.gym !== null ? names.gym(form.gym) ?? form.gym : null);
    if (place) parts.push(place);
  }
  if (form.focus) parts.push(`Focus ${form.focus}`);
  if (form.intensity) parts.push(`Intensity ${form.intensity}`);
  if (kind === "past" && form.additions.length) parts.push(`Additions ${sortedAdditions(form.additions).join(", ")}`);
  if (form.feel !== null) parts.push(`Feel ${form.feel}`);
  if (form.lead !== null) parts.push(`Lead confidence ${form.lead}`);
  if (kind === "past") {
    for (const k of SYMPTOMS) if (form.symptoms[k] !== "none") parts.push(`${k.charAt(0).toUpperCase()}${k.slice(1)} ${form.symptoms[k]}`);
    const note = form.note.trim();
    if (note) parts.push(`Note: ${note}`);
  }
  return parts.join(" \u00b7 ");
}
