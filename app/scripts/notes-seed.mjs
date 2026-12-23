// The notes of the seed (concept/05-import.md, scenario I50): one automatic note for each date of routes.json, built from the seeded routes of that
// date with the rule of the app (app/src/training-notes.ts: the note id `<date>-auto`, origin "auto", routes, tags and approaches). The text of the note is
// the text of the historic notes of that date (notes-source.json); several texts join with a blank line, in the order of `created`. A historic note
// keeps its text only: its own record, tags and routes are not written. A date of routes-history.json gets no note.
// Pure apart from reading the files: no Firebase, no clock.
import { readFileSync } from "node:fs";
import { loadDomain } from "./domain.mjs";

const data = new URL("../../data/", import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
export const SEPARATOR = "\n\n";

// `dir` holds routes.json and notes-source.json (data/seed/track, or a fixture folder).
export async function buildNotes(dir) {
  const N = await loadDomain("training-notes.ts");
  const maps = {
    m8a: json(`${data}import/mapping/8a.json`), mtl: json(`${data}import/mapping/toplogger.json`),
    exercises: json(`${data}import/mapping/exercises.json`), commentTags: json(`${data}import/mapping/comment-tags.json`),
  };
  const catalog = json(`${data}catalog/training-catalog.json`);
  const order = [...catalog.skills, ...catalog.drills].map((x) => x.id);
  const skills = catalog.skills.map((s) => ({ id: s.id, drills: s.drills }));
  const routes = json(`${dir}/routes.json`).sort((a, b) => (a.id < b.id ? -1 : 1));
  const source = json(`${dir}/notes-source.json`);
  const dates = [...new Set(routes.map((r) => r.date))].sort();
  const lost = [...new Set(source.filter((n) => n.text.trim() !== "" && !dates.includes(n.date)).map((n) => n.date))];
  if (lost.length) throw new Error(`notes-source.json holds a text for a date without routes in routes.json: ${lost.join(", ")}`);
  return dates.map((date) => {
    const step = N.rebuildPlan(date, routes.filter((r) => r.date === date), [], maps, skills, order).notes[0];
    const rec = N.rebuildAuto(null, step, date, `${date}T12:00:00.000Z`, order);
    const texts = source.filter((n) => n.date === date && n.text.trim() !== "").sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1 : a.id < b.id ? -1 : 1)).map((n) => n.text);
    rec.text = texts.join(SEPARATOR);
    return rec;
  });
}
