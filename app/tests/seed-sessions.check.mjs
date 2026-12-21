// I16 (scenarios/import.md): the seed load of the sessions stores the records of data/seed/track/sessions.json on the emulator, and a
// second load changes nothing. Runs against the Auth and Firestore emulators.
import { checkSeedLoad } from "./lib/seed-load-check.mjs";

await checkSeedLoad({ id: "I16", script: "seed-sessions", collection: "sessions", file: "sessions.json", keyOf: (s) => s.date, change: (s) => ({ ...s, note: "my own note" }) });
