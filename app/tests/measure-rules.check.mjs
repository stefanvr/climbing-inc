// M16 (scenarios/track/measure.md): the Firestore security rules for the measures, climbers/{uid}/measures/{date}. Runs against the
// Firestore emulator (emulators:exec sets FIRESTORE_EMULATOR_HOST). The rules use the real clock for the future-date rule, so every
// date that must pass is in the past, and every date that must fail is far in the future. No assertion reads the clock.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const result = (over = {}) => ({ id: "push-ups", side: null, value: 13, step: "knee-push-ups", unit: "reps", ...over });
const measure = (date, over = {}) => ({ date, note: "", results: [result(), result({ id: "weight", value: 91.6, step: null, unit: "kg" })], ...over });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "climbers/alice/measures/2026-12-14"), measure("2026-12-14"));
  await setDoc(doc(ctx.firestore(), "climbers/alice/measures/2026-12-10"), measure("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/bob/measures/2026-12-14"), measure("2026-12-14"));
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();
const mine = (d) => doc(alice, `climbers/alice/measures/${d}`);

await test("M16", "an account reads its own measure and queries its measures newest first", async () => {
  const snap = await assertSucceeds(getDoc(mine("2026-12-14")));
  if (snap.data().results.length !== 2) throw new Error("wrong data");
  const list = await assertSucceeds(getDocs(query(collection(alice, "climbers/alice/measures"), orderBy("date", "desc"))));
  if (list.size !== 2 || list.docs[0].id !== "2026-12-14") throw new Error(`${list.size} measures`);
});
await test("M16", "an account creates, replaces and deletes a measure of the past", async () => {
  await assertSucceeds(setDoc(mine("2026-12-11"), measure("2026-12-11")));
  await assertSucceeds(setDoc(mine("2026-12-11"), measure("2026-12-11", { note: "later", results: [] })));
  await assertSucceeds(updateDoc(mine("2026-12-11"), { note: "changed" }));
  await assertSucceeds(setDoc(mine("2020-02-29"), measure("2020-02-29")));
  await assertSucceeds(deleteDoc(mine("2026-12-11")));
  if ((await getDoc(mine("2026-12-11"))).exists()) throw new Error("not deleted");
});
await test("M16", "an account cannot read, query, write or delete the measure of another account", async () => {
  await assertFails(getDoc(doc(alice, "climbers/bob/measures/2026-12-14")));
  await assertFails(getDocs(collection(alice, "climbers/bob/measures")));
  await assertFails(setDoc(doc(alice, "climbers/bob/measures/2026-12-12"), measure("2026-12-12")));
  await assertFails(deleteDoc(doc(alice, "climbers/bob/measures/2026-12-14")));
});
await test("M16", "a signed-out visitor cannot read, write or delete a measure", async () => {
  await assertFails(getDoc(doc(out, "climbers/alice/measures/2026-12-14")));
  await assertFails(setDoc(doc(out, "climbers/alice/measures/2026-12-13"), measure("2026-12-13")));
  await assertFails(deleteDoc(doc(out, "climbers/alice/measures/2026-12-14")));
});

const refuse = (what, key, data) => test("M16", `the rules refuse ${what}`, () => assertFails(setDoc(mine(key), data)));
const D = "2026-12-12";
await refuse("a date that is no date", "2026-12-3", measure("2026-12-3"));
await refuse("a 30 February", "2026-02-30", measure("2026-02-30"));
await refuse("a month 13", "2026-13-01", measure("2026-13-01"));
await refuse("a date field that is not the key", D, measure("2026-12-13"));
await refuse("a date field that is no text", D, measure(D, { date: 5 }));
await refuse("a date far in the future", "2999-01-01", measure("2999-01-01"));
await refuse("an extra key", D, measure(D, { title: "x" }));
for (const k of ["date", "note", "results"]) { const r = measure(D); delete r[k]; await refuse(`a measure without ${k}`, D, r); }
await refuse("a note that is no text", D, measure(D, { note: 5 }));
await refuse("a null note", D, measure(D, { note: null }));
await refuse("a note of 2001 characters", D, measure(D, { note: "a".repeat(2001) }));
await refuse("results that is no list", D, measure(D, { results: "push-ups" }));
await refuse("10 results", D, measure(D, { results: Array.from({ length: 10 }, () => result()) }));
await refuse("a result that is no map", D, measure(D, { results: ["x"] }));
await refuse("a result with an extra key", D, measure(D, { results: [result({ extra: 1 })] }));
for (const k of ["id", "side", "value", "step", "unit"]) { const r = result(); delete r[k]; await refuse(`a result without ${k}`, D, measure(D, { results: [r] })); }
await refuse("an empty id", D, measure(D, { results: [result({ id: "" })] }));
await refuse("an id of 101 characters", D, measure(D, { results: [result({ id: "a".repeat(101) })] }));
await refuse("an id that is no text", D, measure(D, { results: [result({ id: 4 })] }));
await refuse("a side out of its list", D, measure(D, { results: [result({ side: "up" })] }));
await refuse("a value that is a text", D, measure(D, { results: [result({ value: "13" })] }));
await refuse("a null value", D, measure(D, { results: [result({ value: null })] }));
await refuse("a negative value", D, measure(D, { results: [result({ value: -1 })] }));
await refuse("a value above 100000", D, measure(D, { results: [result({ value: 100001 })] }));
await refuse("a step that is a number", D, measure(D, { results: [result({ step: 3 })] }));
await refuse("a step of 101 characters", D, measure(D, { results: [result({ step: "a".repeat(101) })] }));
await refuse("a unit out of its list", D, measure(D, { results: [result({ unit: "stone" })] }));
await refuse("a null unit", D, measure(D, { results: [result({ unit: null })] }));
await refuse("a bad result at the ninth place", D, measure(D, { results: [...Array.from({ length: 8 }, () => result()), result({ unit: "stone" })] }));

await test("M16", "the rules pass the limits: 9 results, 2000 characters, 0 and 100000, both sides, a decimal, an empty measure", async () => {
  await assertSucceeds(setDoc(mine("2026-12-01"), measure("2026-12-01", { note: "a".repeat(2000), results: Array.from({ length: 9 }, (_, i) => result({ id: `t${i}` })) })));
  await assertSucceeds(setDoc(mine("2026-12-02"), measure("2026-12-02", { results: [result({ value: 0 }), result({ side: "left", value: 100000 }), result({ side: "right", value: 0.5, unit: "seconds" })] })));
  await assertSucceeds(setDoc(mine("2026-12-03"), measure("2026-12-03", { results: [] })));
  await assertSucceeds(setDoc(mine("2026-12-04"), measure("2026-12-04", { results: [result({ id: "a".repeat(100), step: "b".repeat(100) })] })));
});
await test("M16", "the rules refuse an update that breaks a value or adds a key, and leave the sessions, the days and another path alone", async () => {
  await assertFails(updateDoc(mine("2026-12-14"), { extra2: "x" }));
  await assertFails(updateDoc(mine("2026-12-14"), { note: 5 }));
  await assertFails(updateDoc(mine("2026-12-14"), { date: "2026-12-15" }));
  await assertFails(setDoc(doc(alice, "climbers/alice/other/x"), { a: 1 }));
  await assertFails(setDoc(doc(alice, "climbers/alice"), { profile: {} }));
});

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
