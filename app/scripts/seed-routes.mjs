// Writes the routes of data/seed/track/routes.json (the import of the v1 history, scripts/import-history.mjs) as the route records of
// one climber, climbers/{uid}/routes/{id} (concept/05-import.md, scenario I9). Usage: node scripts/seed-routes.mjs <email> [--overwrite]
// Details and the rules of the run against the real project: scripts/seed-records.mjs.
import { loadSeed } from "./seed-records.mjs";

await loadSeed({ script: "seed-routes", collection: "routes", file: "routes.json", keyOf: (r) => r.id, label: "routes" });
