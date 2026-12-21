// P11 to P13 (scenarios/plan.md): the Firestore security rules for the climber's record, plans/{uid}.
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
const record = JSON.parse(readFileSync(new URL("../../data/plan/plan.json", import.meta.url), "utf8"));
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "plans/alice"), record);
  await setDoc(doc(ctx.firestore(), "plans/bob"), record);
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();

await test("P11", "an account reads its own record", async () => {
  const snap = await assertSucceeds(getDoc(doc(alice, "plans/alice")));
  if (snap.data().strategy.theme !== record.strategy.theme) throw new Error("wrong data");
});
await test("P11", "an account cannot read the record of another account", () => assertFails(getDoc(doc(alice, "plans/bob"))));
await test("P11", "an account cannot list the whole plans collection", () => assertFails(getDocs(collection(alice, "plans"))));
await test("P11", "an account cannot read a document in another collection", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "other/alice"), { x: 1 }));
  await assertFails(getDoc(doc(alice, "other/alice")));
});
await test("P12", "a signed-out visitor cannot read a record", () => assertFails(getDoc(doc(out, "plans/alice"))));
await test("P13", "a signed-in climber cannot update the own record", () => assertFails(updateDoc(doc(alice, "plans/alice"), { "strategy.theme": "changed" })));
await test("P13", "a signed-in climber cannot replace the own record", () => assertFails(setDoc(doc(alice, "plans/alice"), record)));
await test("P13", "a signed-in climber cannot create a record", () => assertFails(setDoc(doc(alice, "plans/alice-new"), record)));
await test("P13", "a signed-in climber cannot delete the own record", () => assertFails(deleteDoc(doc(alice, "plans/alice"))));
await test("P13", "a signed-out visitor cannot write", () => assertFails(setDoc(doc(out, "plans/alice"), record)));

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
