// Writes the days of data/seed/track/days.json (a fixed snapshot file, the day records of the app) as the day records of one climber,
// climbers/{uid}/days/{date} (scenario T48). The records are written as they are; there is no mapping.
// Usage: node scripts/seed-days.mjs <email> [--overwrite]
// Details and the rules of the run against the real project: scripts/seed-records.mjs.
import { loadSeed } from "./seed-records.mjs";

await loadSeed({ script: "seed-days", collection: "days", file: "days.json", keyOf: (d) => d.date, label: "days" });
