// N16 (scenarios/track/training.md): the Firestore security rules for the training notes, climbers/{uid}/notes/{id}. Runs against
// the Firestore emulator (emulators:exec sets FIRESTORE_EMULATOR_HOST). The rules use the real clock for the future-date rule,
// so every date that must pass is in the past, and every date that must fail is far in the future. No assertion reads the clock.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const note = (date, n = 1, over = {}) => ({
  id: `${date}-app-${n}`, date, text: "Heel hook", tags: ["FOOT-001", "DRILL-004"], routes: [`${date}-app-1`], created: "2026-12-10T10:00:00.000Z",
  skill: null, origin: "app", chips: ["ex"], ...over,
});
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "climbers/alice/notes/2026-12-10-app-1"), note("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/alice/notes/2026-12-10-auto-FOOT-001"), note("2026-12-10", 1, { id: "2026-12-10-auto-FOOT-001", origin: "auto", skill: "FOOT-001", chips: ["warmup"] }));
  await setDoc(doc(ctx.firestore(), "climbers/bob/notes/2026-12-10-app-1"), note("2026-12-10"));
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();
const mine = (id) => doc(alice, `climbers/alice/notes/${id}`);

await test("N16", "an account reads and queries its own notes", async () => {
  const snap = await assertSucceeds(getDoc(mine("2026-12-10-app-1")));
  if (snap.data().date !== "2026-12-10") throw new Error("wrong data");
  const list = await assertSucceeds(getDocs(query(collection(alice, "climbers/alice/notes"), where("date", "==", "2026-12-10"))));
  if (list.size !== 2) throw new Error(`${list.size} notes`);
});
await test("N16", "an account creates, replaces and deletes a note of the past", async () => {
  await assertSucceeds(setDoc(mine("2026-12-11-app-1"), note("2026-12-11")));
  await assertSucceeds(setDoc(mine("2026-12-11-app-1"), note("2026-12-11", 1, { text: "", tags: [], routes: [], chips: [] })));
  await assertSucceeds(updateDoc(mine("2026-12-11-app-1"), { text: "Changed" }));
  await assertSucceeds(setDoc(mine("2020-02-29-app-12"), note("2020-02-29", 12)));
  await assertSucceeds(deleteDoc(mine("2026-12-11-app-1")));
  if ((await getDoc(mine("2026-12-11-app-1"))).exists()) throw new Error("not deleted");
});
await test("N16", "an account cannot read, query, write or delete the note of another account", async () => {
  await assertFails(getDoc(doc(alice, "climbers/bob/notes/2026-12-10-app-1")));
  await assertFails(getDocs(collection(alice, "climbers/bob/notes")));
  await assertFails(setDoc(doc(alice, "climbers/bob/notes/2026-12-12-app-1"), note("2026-12-12")));
  await assertFails(deleteDoc(doc(alice, "climbers/bob/notes/2026-12-10-app-1")));
});
await test("N16", "a signed-out visitor cannot read, write or delete a note", async () => {
  await assertFails(getDoc(doc(out, "climbers/alice/notes/2026-12-10-app-1")));
  await assertFails(setDoc(doc(out, "climbers/alice/notes/2026-12-13-app-1"), note("2026-12-13")));
  await assertFails(deleteDoc(doc(out, "climbers/alice/notes/2026-12-10-app-1")));
});

const D = "2026-12-14";
const refuse = (what, id, data) => test("N16", `the rules refuse ${what}`, () => assertFails(setDoc(mine(id), data)));
await refuse("a date that is no date", "2026-12-3-app-1", note("2026-12-3"));
await refuse("a 30 February", "2026-02-30-app-1", note("2026-02-30"));
await refuse("a month 13", "2026-13-01-app-1", note("2026-13-01"));
await refuse("a date that is no text", `${D}-app-1`, note(D, 1, { date: 5 }));
await refuse("an id that does not start with the date", `${D}-app-1`, note(D, 1, { id: "2026-12-15-app-1" }));
await refuse("a document id that does not start with the date", "2026-12-15-app-1", note(D, 1, { id: "2026-12-15-app-1" }));
await refuse("a field id that is not the document id", `${D}-app-1`, note(D, 2));
await refuse("a document id that is the date only", D, note(D, 1, { id: D }));
await refuse("a date far in the future", "2999-01-01-app-1", note("2999-01-01"));
await refuse("an extra key", `${D}-app-1`, note(D, 1, { title: "x" }));
for (const k of ["id", "date", "text", "tags", "routes", "created", "skill", "origin", "chips"]) {
  const r = note(D); delete r[k];
  await refuse(`a note without ${k}`, `${D}-app-1`, r);
}
await refuse("an origin out of its list", `${D}-app-1`, note(D, 1, { origin: "import" }));
await refuse("a text of 5001 characters", `${D}-app-1`, note(D, 1, { text: "a".repeat(5001) }));
await refuse("a text that is no text", `${D}-app-1`, note(D, 1, { text: 5 }));
await refuse("a null text", `${D}-app-1`, note(D, 1, { text: null }));
await refuse("17 tags", `${D}-app-1`, note(D, 1, { tags: Array.from({ length: 17 }, (_, i) => `T-${i}`) }));
await refuse("a tag that is no text", `${D}-app-1`, note(D, 1, { tags: ["FOOT-001", 7] }));
await refuse("a tag of 21 characters", `${D}-app-1`, note(D, 1, { tags: ["a".repeat(21)] }));
await refuse("an empty tag", `${D}-app-1`, note(D, 1, { tags: [""] }));
await refuse("tags that is no list", `${D}-app-1`, note(D, 1, { tags: "FOOT-001" }));
await refuse("16 tags of 40 characters", `${D}-app-1`, note(D, 1, { tags: Array.from({ length: 16 }, (_, i) => `${"t".repeat(38)}${String(i).padStart(2, "0")}`) }));
await refuse("51 routes", `${D}-app-1`, note(D, 1, { routes: Array.from({ length: 51 }, (_, i) => `r${i}`) }));
await refuse("routes that is no list", `${D}-app-1`, note(D, 1, { routes: "r" }));
await refuse("a chip out of its list", `${D}-app-1`, note(D, 1, { chips: ["kayak"] }));
await refuse("three chips", `${D}-app-1`, note(D, 1, { chips: ["warmup", "ex", "ex"] }));
await refuse("chips that is no list", `${D}-app-1`, note(D, 1, { chips: "ex" }));
await refuse("a skill that is a number", `${D}-app-1`, note(D, 1, { skill: 3 }));
await refuse("a created that is no ISO time", `${D}-app-1`, note(D, 1, { created: "yesterday" }));
await refuse("a created that is a number", `${D}-app-1`, note(D, 1, { created: 1766000000000 }));

await test("N16", "the rules pass the limits: 5000 characters, 16 tags of 20 characters, 50 routes, both chips, an empty note, an automatic note", async () => {
  await assertSucceeds(setDoc(mine(`${D}-app-1`), note(D, 1, { text: "a".repeat(5000), routes: Array.from({ length: 50 }, (_, i) => `${D}-app-${i + 1}`), chips: ["warmup", "ex"] })));
  await assertSucceeds(setDoc(mine(`${D}-app-2`), note(D, 2, { tags: Array.from({ length: 16 }, (_, i) => `${"t".repeat(18)}${String(i).padStart(2, "0")}`) })));
  await assertSucceeds(setDoc(mine(`${D}-app-3`), note(D, 3, { text: "", tags: [], routes: [], chips: [] })));
  await assertSucceeds(setDoc(mine(`${D}-auto-FOOT-001`), note(D, 1, { id: `${D}-auto-FOOT-001`, origin: "auto", skill: "FOOT-001", text: "", chips: ["warmup"] })));
});
await test("N16", "the rules refuse an update that changes the date, the origin, the skill or created, or adds a key, or breaks a value", async () => {
  await assertFails(setDoc(mine(`${D}-app-1`), note(D, 1, { date: "2026-12-15" })));
  await assertFails(setDoc(mine(`${D}-app-1`), note(D, 1, { origin: "auto" })));
  await assertFails(setDoc(mine(`${D}-app-1`), note(D, 1, { skill: "FOOT-001" })));
  await assertFails(setDoc(mine(`${D}-app-1`), note(D, 1, { created: "2026-12-11T10:00:00.000Z" })));
  await assertFails(updateDoc(mine(`${D}-app-1`), { extra2: "x" }));
  await assertFails(updateDoc(mine(`${D}-app-1`), { chips: ["kayak"] }));
  await assertFails(updateDoc(mine(`${D}-app-1`), { created: "2026-12-11T10:00:00.000Z" }));
  await assertSucceeds(updateDoc(mine(`${D}-app-1`), { text: "Changed", routes: [] }));
});
await test("N16", "the records climbers/{uid}, the routes and another path under the climber stay as they were", async () => {
  await assertFails(setDoc(doc(alice, "climbers/alice"), { profile: { birth_date: "1991-01-01" } }));
  await assertFails(setDoc(doc(alice, "climbers/alice/other/x"), { a: 1 }));
});

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
