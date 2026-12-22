// Writes the notes of data/seed/track/notes.json (a fixed snapshot file) as the note records of
// one climber, climbers/{uid}/notes/{id} (concept/05-import.md, scenario I34). Usage: node scripts/seed-notes.mjs <email> [--overwrite]
// Details and the rules of the run against the real project: scripts/seed-records.mjs.
import { loadSeed } from "./seed-records.mjs";

await loadSeed({ script: "seed-notes", collection: "notes", file: "notes.json", keyOf: (n) => n.id, label: "notes" });
