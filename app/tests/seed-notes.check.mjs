// I34 (scenarios/import.md): the seed load of the notes stores the records of data/seed/track/notes.json on the emulator, and a second load
// changes nothing. Runs against the Auth and Firestore emulators.
import { checkSeedLoad } from "./lib/seed-load-check.mjs";

await checkSeedLoad({ id: "I34", script: "seed-notes", collection: "notes", file: "notes.json", keyOf: (n) => n.id, change: (n) => ({ ...n, text: "my own text" }) });
