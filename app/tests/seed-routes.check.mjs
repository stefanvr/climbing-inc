// I9 (scenarios/import.md): the seed load of the routes stores the records of data/seed/track/routes.json on the emulator, and a second load
// changes nothing. Runs against the Auth and Firestore emulators.
import { checkSeedLoad } from "./lib/seed-load-check.mjs";

await checkSeedLoad({ id: "I9", script: "seed-routes", collection: "routes", file: "routes.json", keyOf: (r) => r.id, change: (r) => ({ ...r, comment: "my own comment" }) });
