// B18 to B20 (scenarios/basecamp.md): the Firestore security rules for the climber's record, climbers/{uid}.
// Runs against the Firestore emulator: firebase emulators:exec --only auth,firestore ... (FIRESTORE_EMULATOR_HOST is set).
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const record = JSON.parse(readFileSync(new URL("../../data/basecamp/basecamp.json", import.meta.url), "utf8"));
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "climbers/alice"), record);
  await setDoc(doc(ctx.firestore(), "climbers/bob"), record);
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();

await test("B18", "an account reads its own record", async () => {
  const snap = await assertSucceeds(getDoc(doc(alice, "climbers/alice")));
  if (snap.data().setup.base_location_id !== record.setup.base_location_id) throw new Error("wrong data");
});
await test("B18", "an account cannot read the record of another account", () => assertFails(getDoc(doc(alice, "climbers/bob"))));
await test("B18", "an account cannot list the whole climbers collection", () => assertFails(getDocs(collection(alice, "climbers"))));
await test("B18", "an account cannot read a document in another collection", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "other/alice"), { x: 1 }));
  await assertFails(getDoc(doc(alice, "other/alice")));
});
await test("B19", "a signed-out visitor cannot read a record", () => assertFails(getDoc(doc(out, "climbers/alice"))));
await test("B20", "a signed-in climber cannot update the own record", () => assertFails(updateDoc(doc(alice, "climbers/alice"), { "profile.birth_date": "2000-01-01" })));
await test("B20", "a signed-in climber cannot replace the own record", () => assertFails(setDoc(doc(alice, "climbers/alice"), record)));
await test("B20", "a signed-in climber cannot create a record", () => assertFails(setDoc(doc(alice, "climbers/alice-new"), record)));
await test("B20", "a signed-in climber cannot delete the own record", () => assertFails(deleteDoc(doc(alice, "climbers/alice"))));
await test("B20", "a signed-out visitor cannot write", () => assertFails(setDoc(doc(out, "climbers/alice"), record)));

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
