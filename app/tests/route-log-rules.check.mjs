// R20 (scenarios/track/routes.md): the Firestore security rules for the logged routes, climbers/{uid}/routes/{id}. Runs against
// the Firestore emulator (emulators:exec sets FIRESTORE_EMULATOR_HOST). The rules use the real clock for the future-date rule,
// so every date that must pass is in the past, and every date that must fail is far in the future. No assertion reads the clock.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const route = (date, n = 1, over = {}) => ({
  id: `${date}-app-${n}`, date, source: "app", source_id: null, kind: "route", grade: "6a+", rope: "top_rope", result: "flash", repeat: false,
  name: "Route A", wall: "Wall C", colour: null, colour2: null, comment: null, gym: "Gym A", gym_slug: "nl-gym-a-city-a",
  extra: { project: false, zlaggable_id: null }, wall_chip: null, colour_chip: "green", colour2_chip: null, drills: [], tags: {}, ...over,
});
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "climbers/alice/routes/2026-12-10-app-1"), route("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/bob/routes/2026-12-10-app-1"), route("2026-12-10"));
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();
const mine = (id) => doc(alice, `climbers/alice/routes/${id}`);

await test("R20", "an account reads and queries its own routes", async () => {
  const snap = await assertSucceeds(getDoc(mine("2026-12-10-app-1")));
  if (snap.data().date !== "2026-12-10") throw new Error("wrong data");
  const list = await assertSucceeds(getDocs(query(collection(alice, "climbers/alice/routes"), where("date", "==", "2026-12-10"))));
  if (list.size !== 1) throw new Error(`${list.size} routes`);
});
await test("R20", "an account creates, replaces and deletes a route of the past", async () => {
  await assertSucceeds(setDoc(mine("2026-12-11-app-1"), route("2026-12-11")));
  await assertSucceeds(setDoc(mine("2026-12-11-app-1"), route("2026-12-11", 1, { result: "go", name: null })));
  await assertSucceeds(updateDoc(mine("2026-12-11-app-1"), { tries: 3 }));
  await assertSucceeds(setDoc(mine("2020-02-29-app-12"), route("2020-02-29", 12)));
  await assertSucceeds(deleteDoc(mine("2026-12-11-app-1")));
  if ((await getDoc(mine("2026-12-11-app-1"))).exists()) throw new Error("not deleted");
});
await test("R20", "the rules accept the results onsight, flash, redpoint, go and none, and refuse attempt", async () => {
  for (const result of ["onsight", "flash", "redpoint", "go", null]) await assertSucceeds(setDoc(mine("2026-12-11-app-2"), route("2026-12-11", 2, { result })));
  await assertFails(setDoc(mine("2026-12-11-app-2"), route("2026-12-11", 2, { result: "attempt" })));
  await assertFails(setDoc(mine("2026-12-11-app-2"), route("2026-12-11", 2, { result: "tried" })));
});
await test("R20", "an account cannot read, query, write or delete the route of another account", async () => {
  await assertFails(getDoc(doc(alice, "climbers/bob/routes/2026-12-10-app-1")));
  await assertFails(getDocs(collection(alice, "climbers/bob/routes")));
  await assertFails(setDoc(doc(alice, "climbers/bob/routes/2026-12-12-app-1"), route("2026-12-12")));
  await assertFails(deleteDoc(doc(alice, "climbers/bob/routes/2026-12-10-app-1")));
});
await test("R20", "a signed-out visitor cannot read, write or delete a route", async () => {
  await assertFails(getDoc(doc(out, "climbers/alice/routes/2026-12-10-app-1")));
  await assertFails(setDoc(doc(out, "climbers/alice/routes/2026-12-13-app-1"), route("2026-12-13")));
  await assertFails(deleteDoc(doc(out, "climbers/alice/routes/2026-12-10-app-1")));
});

const D = "2026-12-14";
const refuse = (what, id, data) => test("R20", `the rules refuse ${what}`, () => assertFails(setDoc(mine(id), data)));
await refuse("a date that is no date", "2026-12-3-app-1", route("2026-12-3"));
await refuse("a 30 February", "2026-02-30-app-1", route("2026-02-30"));
await refuse("a month 13", "2026-13-01-app-1", route("2026-13-01"));
await refuse("a date that is no text", `${D}-app-1`, route(D, 1, { date: 5 }));
await refuse("an id that does not start with the date", `${D}-app-1`, route(D, 1, { id: "2026-12-15-app-1" }));
await refuse("a document id that does not start with the date", "2026-12-15-app-1", route(D, 1, { id: "2026-12-15-app-1" }));
await refuse("a field id that is not the document id", `${D}-app-1`, route(D, 2));
await refuse("a document id that is the date only", D, route(D, 1, { id: D }));
await refuse("a date far in the future", "2999-01-01-app-1", route("2999-01-01"));
await refuse("an extra key", `${D}-app-1`, route(D, 1, { note: "x" }));
for (const k of ["id", "date", "source", "source_id", "kind", "grade", "rope", "result", "repeat", "name", "wall", "colour", "colour2", "comment", "gym", "gym_slug", "extra", "wall_chip", "colour_chip", "colour2_chip", "drills", "tags"]) {
  const r = route(D); delete r[k];
  await refuse(`a route without ${k}`, `${D}-app-1`, r);
}
await refuse("a kind out of its list", `${D}-app-1`, route(D, 1, { kind: "slab" }));
await refuse("a null kind", `${D}-app-1`, route(D, 1, { kind: null }));
await refuse("a rope out of its list", `${D}-app-1`, route(D, 1, { rope: "kayak" }));
await refuse("a boulder with a rope", `${D}-app-1`, route(D, 1, { kind: "boulder", rope: "lead" }));
await refuse("a result out of its list", `${D}-app-1`, route(D, 1, { result: "send" }));
for (const g of ["1", "1a", "8", "8a", "6d", "6A", "6a++", "", "6a+x", "V3", null, 6, "6 a", "a6"]) await refuse(`the grade ${JSON.stringify(g)}`, `${D}-app-1`, route(D, 1, { grade: g }));
await refuse("a repeat that is no boolean", `${D}-app-1`, route(D, 1, { repeat: "yes" }));
for (const t of [0, 1000, 2.5, "3", -1, null, true]) await refuse(`tries ${JSON.stringify(t)}`, `${D}-app-1`, route(D, 1, { tries: t }));
await refuse("a name of 201 characters", `${D}-app-1`, route(D, 1, { name: "a".repeat(201) }));
await refuse("a name that is a number", `${D}-app-1`, route(D, 1, { name: 4 }));
await refuse("a wall of 201 characters", `${D}-app-1`, route(D, 1, { wall: "a".repeat(201) }));
await refuse("a comment of 1001 characters", `${D}-app-1`, route(D, 1, { comment: "a".repeat(1001) }));
await refuse("an empty gym slug", `${D}-app-1`, route(D, 1, { gym_slug: "" }));
await refuse("a null gym slug", `${D}-app-1`, route(D, 1, { gym_slug: null }));
await refuse("a gym slug of 101 characters", `${D}-app-1`, route(D, 1, { gym_slug: "a".repeat(101) }));
await refuse("a source out of its list", `${D}-app-1`, route(D, 1, { source: "other" }));
await refuse("an extra that is no map", `${D}-app-1`, route(D, 1, { extra: "x" }));
await refuse("drills that is no list", `${D}-app-1`, route(D, 1, { drills: {} }));
await refuse("tags that is no map", `${D}-app-1`, route(D, 1, { tags: [] }));

await test("R32", "the rules accept a route without tries and, until migrate-tries ran, a route with tries 1 to 999; they refuse a bad tries", async () => {
  await assertSucceeds(setDoc(mine(`${D}-app-1`), route(D, 1)));
  await assertSucceeds(setDoc(mine(`${D}-app-2`), route(D, 2, { tries: 1 })));
  await assertSucceeds(setDoc(mine(`${D}-app-3`), route(D, 3, { tries: 999 })));
  await assertFails(setDoc(mine(`${D}-app-4`), route(D, 4, { tries: 0 })));
});
await test("R20", "the rules pass the limits: 200, 200 and 1000 characters, tries 1 and 999, a boulder without a rope, a grade without a letter", async () => {
  await assertSucceeds(setDoc(mine(`${D}-app-1`), route(D, 1, { name: "a".repeat(200), wall: "a".repeat(200), comment: "a".repeat(1000), tries: 999 })));
  await assertSucceeds(setDoc(mine(`${D}-app-2`), route(D, 2, { kind: "boulder", rope: null, grade: "4", tries: 1, result: null, repeat: true })));
  await assertSucceeds(setDoc(mine(`${D}-app-3`), route(D, 3, { grade: "7c+", gym_slug: "a".repeat(100), name: null, wall: null, colour_chip: null })));
  await assertSucceeds(setDoc(mine(`${D}-tlabc`), route(D, 1, { id: `${D}-tlabc`, source: "toplogger", source_id: "abc" })));
});
await test("R20", "the rules refuse an update that changes the date or the source, or adds a key, or breaks a value", async () => {
  await assertFails(setDoc(mine(`${D}-app-1`), route(D, 1, { date: "2026-12-15" })));
  await assertFails(setDoc(mine(`${D}-app-1`), route(D, 1, { source: "8a.nu" })));
  await assertFails(updateDoc(mine(`${D}-app-1`), { extra2: "x" }));
  await assertFails(updateDoc(mine(`${D}-app-1`), { tries: 0 }));
  await assertFails(updateDoc(mine(`${D}-app-1`), { date: "2026-12-15" }));
  await assertFails(updateDoc(mine(`${D}-app-1`), { source: "8a.nu" }));
});
await test("R20", "the records climbers/{uid}, the sessions and another path under the climber stay as they were", async () => {
  await assertFails(setDoc(doc(alice, "climbers/alice"), { profile: { birth_date: "1991-01-01" } }));
  await assertFails(setDoc(doc(alice, "climbers/alice/other/x"), { a: 1 }));
});

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
