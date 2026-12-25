// The signed-in Today checks run on the real plan record, because the app bundles the real Catalog (P1, architecture.md).
// They name no item: this helper works out the dates and the items from the data, with the pure function plannedWork of src/today.ts
// (bundled with vite; its rules are checked with literal rows on the fixture in today-data.check.mjs).
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../../src/", import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8"));
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dateText = (d) => { const t = new Date(`${d}T00:00:00Z`); return `${WEEKDAYS[t.getUTCDay()]} ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}`; };
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Bundle the pure function plannedWork of src/today.ts.
export async function bundleToday() {
  const { build } = await import("vite");
  const out = mkdtempSync(join(tmpdir(), "real-today-"));
  await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "today.ts", formats: ["es"], fileName: "t" } } });
  return import(pathToFileURL(join(out, "t.js")).href);
}

// The first date of a plan: the earliest activation date, entry start date or drills week.
export const firstPlanDate = (plan) => [...plan.planning.activations.map((a) => a.date), ...plan.planning.entries.map((e) => e.from ?? e.week)].filter(Boolean).sort()[0];

// The days of the log checks: a day with no activity that plans a habit without a unit, a habit with one unit and a micro exercise with several units,
// and the day before it plans the two habits too. The window runs from the first date of the plan to tomorrow of `today` (a date text, UTC):
// a logged date must not be later than tomorrow (the rules use the clock). The first fitting day wins.
export function findDay(T, plan, cat, today) {
  const work = (d) => T.plannedWork(plan, cat, d);
  const exercise = (id) => cat.exercises.find((e) => e.id === id);
  const units = (id) => [].concat(exercise(id)?.unit ?? []);
  const first = firstPlanDate(plan), last = addDays(today, 1);
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const w = work(d), p = work(addDays(d, -1));
    const none = w.habits.find((h) => units(h.exercise).length === 0), one = w.habits.find((h) => units(h.exercise).length === 1);
    // The log checks type into "seconds, rep 2, right" and "kg": the exercise has seconds first, kg, a side and two reps or more.
    const multi = w.micro.find((m) => { const u = units(m.exercise); return u[0] === "seconds" && u.includes("kg") && exercise(m.exercise).per_side && (m.doseRaw?.reps ?? 1) >= 2; });
    if (w.activity.label === "No activity" && none && one && multi && [none, one].every((h) => p.habits.some((x) => x.key === h.key))) return { work, exercise, units, day: d, prev: addDays(d, -1), none, one, multi };
  }
  const window = last < first ? `none: the plan starts ${first}, later than tomorrow ${last}` : `${first} to ${last}`;
  throw new Error(`no day of the plan has no activity, a habit without a unit, a habit with one unit, a micro exercise with several units (seconds first, kg, a side, two reps or more) and both habits on the day before; searched ${window}`);
}

export async function realToday() {
  const T = await bundleToday();
  const plan = json("data/maintained/plan.json"), cat = json("data/catalog/fitness-catalog.json");
  const found = findDay(T, plan, cat, new Date().toISOString().slice(0, 10));
  const { work, exercise, units } = found;
  const reps = found.multi.doseRaw?.reps ?? 1;
  return { T, plan, cat, work, exercise, units, day: found.day, prev: found.prev, none: found.none, one: found.one, multi: found.multi, reps, multiFields: reps * (exercise(found.multi.exercise).per_side ? 2 : 1) + units(found.multi.exercise).length - 1 /* the first unit for each rep and side, then one field for each further unit */, dateText, addDays };
}
