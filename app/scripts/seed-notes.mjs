// Writes the notes of the seed as the note records of one climber, climbers/{uid}/notes/{id} (concept/05-import.md, scenario I50): one automatic
// note for each date of data/seed/track/routes.json, with the text of the historic notes of that date (data/seed/track/notes-source.json).
// The rule is in scripts/notes-seed.mjs. Usage: node scripts/seed-notes.mjs <email> [--overwrite]
// Details and the rules of the run against the real project: scripts/seed-records.mjs.
import { loadSeed } from "./seed-records.mjs";
import { buildNotes } from "./notes-seed.mjs";

await loadSeed({ script: "seed-notes", collection: "notes", records: buildNotes, keyOf: (n) => n.id, label: "notes" });
