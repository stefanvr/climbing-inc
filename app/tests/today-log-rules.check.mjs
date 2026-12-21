// T27, T30, T31 and T46 (scenarios/track/): the Firestore security rules for the day records,
// climbers/{uid}/days/{date}. Runs against the Firestore emulator (emulators:exec sets FIRESTORE_EMULATOR_HOST).
// The rules use the real clock for the future-date rule, so every date that must pass is in the past, and every date
// that must fail is far in the future. No assertion reads the clock.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { FieldPath, collection, deleteDoc, deleteField, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const item = (done = true, values = []) => ({ done, exercise: "plank", values });
const day = (date, items = { "habit:core-plank": item() }, over = {}) => ({ date, items, ...over });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "climbers/alice/days/2026-12-10"), day("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/bob/days/2026-12-10"), day("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/alice"), { profile: { birth_date: "1990-01-01" } });
  await setDoc(doc(ctx.firestore(), "plans/alice"), { strategy: {} });
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();
const mine = (date) => doc(alice, `climbers/alice/days/${date}`);

await test("T30", "an account reads and lists its own days", async () => {
  const snap = await assertSucceeds(getDoc(mine("2026-12-10")));
  if (snap.data().date !== "2026-12-10") throw new Error("wrong data");
  await assertSucceeds(getDocs(collection(alice, "climbers/alice/days")));
});
await test("T30", "an account creates a day of the past, and updates one item of it", async () => {
  await assertSucceeds(setDoc(mine("2026-12-11"), day("2026-12-11")));
  await assertSucceeds(updateDoc(mine("2026-12-11"), { "items.habit:core-plank": item(false, [{ unit: "seconds", rep: 1, side: null, value: 30 }]) }));
  await assertSucceeds(updateDoc(mine("2026-12-11"), { "items.exercise:grip-strength:fingerboard": item(true) }));
  const items = (await getDoc(mine("2026-12-11"))).data().items;
  if (Object.keys(items).length !== 2) throw new Error(`items: ${Object.keys(items)}`);
});
await test("T30", "a day of the first year of the data passes, as does a date with a leap day", async () => {
  await assertSucceeds(setDoc(mine("2020-02-29"), day("2020-02-29")));
  await assertSucceeds(setDoc(mine("2026-01-01"), day("2026-01-01")));
});
await test("T27", "an item key with a dot, a bracket and a space is one name in a field path, and reads back unchanged", async () => {
  const key = "exercise:a.b[c]:d e";
  await assertSucceeds(updateDoc(mine("2026-12-11"), new FieldPath("items", key), item(true)));
  const items = (await getDoc(mine("2026-12-11"))).data().items;
  if (!(key in items) || items[key].done !== true) throw new Error(`keys: ${Object.keys(items)}`);
});
await test("T30", "an account cannot read, list or write the day of another account", async () => {
  await assertFails(getDoc(doc(alice, "climbers/bob/days/2026-12-10")));
  await assertFails(getDocs(collection(alice, "climbers/bob/days")));
  await assertFails(setDoc(doc(alice, "climbers/bob/days/2026-12-12"), day("2026-12-12")));
  await assertFails(updateDoc(doc(alice, "climbers/bob/days/2026-12-10"), { "items.habit:core-plank": item(false) }));
});
await test("T30", "a signed-out visitor cannot read or write a day", async () => {
  await assertFails(getDoc(doc(out, "climbers/alice/days/2026-12-10")));
  await assertFails(setDoc(doc(out, "climbers/alice/days/2026-12-13"), day("2026-12-13")));
});

const refuse = (what, date, data) => test("T31", `the rules refuse ${what}`, () => assertFails(setDoc(mine(date), data)));
await refuse("a key that is not a date", "2026-12-3", day("2026-12-3"));
await refuse("a key without dashes", "20261201", day("20261201"));
await refuse("a key with a month 13", "2026-13-01", day("2026-13-01"));
await refuse("a key with a day 32", "2026-12-32", day("2026-12-32"));
await refuse("a key with text", "yesterday", day("yesterday"));
await refuse("a 30 February", "2026-02-30", day("2026-02-30"));
await refuse("a date that differs from the key", "2026-12-14", day("2026-12-15"));
await refuse("a date that is no text", "2026-12-14", day("2026-12-14", undefined, { date: 5 }));
await refuse("a date far in the future", "2999-01-01", day("2999-01-01"));
await refuse("a date far ahead of any clock", "2099-12-31", day("2099-12-31"));
await refuse("an extra key", "2026-12-14", day("2026-12-14", undefined, { note: "x" }));
await refuse("a day without items", "2026-12-14", { date: "2026-12-14" });
await refuse("a day without date", "2026-12-14", { items: {} });
await refuse("items that is a list", "2026-12-14", day("2026-12-14", [1, 2]));
await refuse("items that is a text", "2026-12-14", day("2026-12-14", "x"));
await refuse("more than 100 items", "2026-12-14", day("2026-12-14", Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`habit:h${i}`, item()]))));
await test("T31", "the rules pass 100 items and an empty map", async () => {
  await assertSucceeds(setDoc(mine("2026-12-14"), day("2026-12-14", Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`habit:h${i}`, item()])))));
  await assertSucceeds(setDoc(mine("2026-12-15"), day("2026-12-15", {})));
});
await test("T31", "the rules refuse an update that changes the date or adds a key or grows items over 100", async () => {
  await assertFails(updateDoc(mine("2026-12-11"), { date: "2026-12-12" }));
  await assertFails(updateDoc(mine("2026-12-11"), { note: "x" }));
  await assertFails(updateDoc(mine("2026-12-14"), { "items.habit:extra": item() })); // 101 items
});
await test("T31", "the rules refuse a delete", async () => {
  await assertFails(deleteDoc(mine("2026-12-11")));
  await assertFails(deleteDoc(doc(out, "climbers/alice/days/2026-12-11")));
});
await test("T31", "the records climbers/{uid} and plans/{uid} stay read-only; another path under the climber stays closed", async () => {
  await assertFails(setDoc(doc(alice, "climbers/alice"), { profile: { birth_date: "1991-01-01" } }));
  await assertFails(setDoc(doc(alice, "plans/alice"), { strategy: { theme: "x" } }));
  await assertFails(setDoc(doc(alice, "climbers/alice/other/x"), { a: 1 }));
  await assertFails(setDoc(doc(alice, "climbers/alice/days/2026-12-10/sub/x"), { a: 1 }));
  await assertSucceeds(getDoc(doc(alice, "climbers/alice")));
});

await test("T46", "a day with added items passes: the add is one item with the key added:, the remove deletes the key by an update", async () => {
  await assertSucceeds(setDoc(mine("2026-12-16"), day("2026-12-16", { "added:habit:core-plank": { ...item(false), added: 1766059200000 }, "habit:core-plank": item() })));
  await assertSucceeds(updateDoc(mine("2026-12-16"), new FieldPath("items", "added:exercise:balance:balance-board-squat"), { ...item(false), exercise: "balance-board-squat", added: 1766059200001 }));
  await assertSucceeds(updateDoc(mine("2026-12-16"), new FieldPath("items", "added:habit:core-plank"), deleteField()));
  const items = (await getDoc(mine("2026-12-16"))).data().items;
  if (Object.keys(items).sort().join() !== "added:exercise:balance:balance-board-squat,habit:core-plank") throw new Error(`items: ${Object.keys(items)}`);
});
await test("T46", "a remove from a day with one item leaves an empty map, and the delete of the day stays refused", async () => {
  await assertSucceeds(setDoc(mine("2026-12-17"), day("2026-12-17", { "added:activity:climbing": { done: true, exercise: null, values: [], added: 1 } })));
  await assertSucceeds(updateDoc(mine("2026-12-17"), new FieldPath("items", "added:activity:climbing"), deleteField()));
  if (Object.keys((await getDoc(mine("2026-12-17"))).data().items).length !== 0) throw new Error("not empty");
  await assertFails(deleteDoc(mine("2026-12-17")));
});

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
