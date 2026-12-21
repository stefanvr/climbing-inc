// Writes the sessions of data/seed/track/sessions.json (the 4 old-app sessions, scripts/import-history.mjs) as the session records of
// one climber, climbers/{uid}/sessions/{date} (concept/05-import.md, scenario I16). Usage: node scripts/seed-sessions.mjs <email> [--overwrite]
// Details and the rules of the run against the real project: scripts/seed-records.mjs.
import { loadSeed } from "./seed-records.mjs";

await loadSeed({ script: "seed-sessions", collection: "sessions", file: "sessions.json", keyOf: (s) => s.date, label: "sessions" });
