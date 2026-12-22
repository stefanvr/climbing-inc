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

export async function realToday() {
  const { build } = await import("vite");
  const out = mkdtempSync(join(tmpdir(), "real-today-"));
  await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "today.ts", formats: ["es"], fileName: "t" } } });
  const T = await import(pathToFileURL(join(out, "t.js")).href);
  const plan = json("data/maintained/plan.json"), cat = json("data/catalog/fitness-catalog.json");
  const work = (d) => T.plannedWork(plan, cat, d);
  const exercise = (id) => cat.exercises.find((e) => e.id === id);
  const units = (id) => [].concat(exercise(id)?.unit ?? []);
  // The days of the log checks: a day with no activity that plans a habit without a unit, a habit with one unit and a micro exercise with several units,
  // and the day before it plans the two habits too. Only the first week is searched: a logged date must not be later than tomorrow (the rules use the clock).
  let found = null;
  for (let d = "2026-12-14"; d <= "2026-12-21" && !found; d = addDays(d, 1)) {
    const w = work(d), p = work(addDays(d, -1));
    const none = w.habits.find((h) => units(h.exercise).length === 0), one = w.habits.find((h) => units(h.exercise).length === 1);
    // The log checks type into "seconds, rep 2, right" and "kg": the exercise has seconds first, kg, a side and two reps or more.
    const multi = w.micro.find((m) => { const u = units(m.exercise); return u[0] === "seconds" && u.includes("kg") && exercise(m.exercise).per_side && (m.doseRaw?.reps ?? 1) >= 2; });
    if (w.activity.label === "No activity" && none && one && multi && [none, one].every((h) => p.habits.some((x) => x.key === h.key))) found = { day: d, prev: addDays(d, -1), none, one, multi };
  }
  if (!found) throw new Error("the real plan has no day with a habit without a unit, a habit with a unit and a micro exercise with several units");
  const reps = found.multi.doseRaw?.reps ?? 1;
  return { T, plan, cat, work, exercise, units, ...found, reps, multiFields: reps * (exercise(found.multi.exercise).per_side ? 2 : 1) + units(found.multi.exercise).length - 1 /* the first unit for each rep and side, then one field for each further unit */, dateText, addDays };
}
