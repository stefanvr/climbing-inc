// I9, I49 and I50 (scenarios/import.md): every record of the seed data in data/seed/track passes the Firestore security rules of routes (history and snapshot),
// sessions and notes. Runs against the Firestore emulator (emulators:exec sets FIRESTORE_EMULATOR_HOST).
import { readFileSync } from "node:fs";
import { assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
await env.clearFirestore();
const seed = (name) => JSON.parse(readFileSync(new URL(`../../data/seed/track/${name}`, import.meta.url), "utf8"));
const alice = env.authenticatedContext("alice").firestore();
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
await test("I9", "every seed route of the history and the snapshot passes the security rules of routes", async () => {
  const routes = [...seed("routes-history.json"), ...seed("routes.json")];
  if (!routes.length) throw new Error("no routes");
  for (const r of routes) {
    try { await assertSucceeds(setDoc(doc(alice, `climbers/alice/routes/${r.id}`), r)); } catch (e) { throw new Error(`${r.id}: ${e.message.split("\n")[0]}`); }
  }
});
await test("I49", "every seed session passes the security rules of sessions", async () => {
  const sessions = seed("sessions.json");
  if (sessions.length !== 5) throw new Error(`${sessions.length} sessions`);
  for (const s of sessions) {
    try { await assertSucceeds(setDoc(doc(alice, `climbers/alice/sessions/${s.date}`), s)); } catch (e) { throw new Error(`${s.date}: ${e.message.split("\n")[0]}`); }
  }
});
await test("I50", "every seed note passes the security rules of notes", async () => {
  const notes = await (await import("../scripts/notes-seed.mjs")).buildNotes(new URL("../../data/seed/track", import.meta.url).pathname);
  if (!notes.length) throw new Error("no notes");
  for (const n of notes) {
    try { await assertSucceeds(setDoc(doc(alice, `climbers/alice/notes/${n.id}`), n)); } catch (e) { throw new Error(`${n.id}: ${e.message.split("\n")[0]}`); }
  }
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
