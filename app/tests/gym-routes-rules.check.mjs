// G20 to G24 (scenarios/track/): the Firestore security rules for the gym route lists,
// climbers/{uid}/gymRouteLists/{gym}. Runs against the Firestore emulator:
// firebase emulators:exec --only auth,firestore ... (FIRESTORE_EMULATOR_HOST is set).
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const GYM = "nl-ivy-climbing-sittard";
const route = (id) => ({ id, kind: "rope", name: `Test ${id}`, grade: "4a", sector: null, wall: "Dak", colour: "#FFFFFF", colour2: null, card_label: "1.1", set_at: null, expires_at: null, height: 15 });
const list = (n = 3, extracted_at = "2026-12-19T17:50:11Z", over = {}) => ({ source: "8a.nu", gym: GYM, extracted_at, gym_routes: Array.from({ length: n }, (_, i) => route(i + 1)), ...over });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), `climbers/alice/gymRouteLists/${GYM}`), list(3, "2026-12-19T17:50:11Z"));
  await setDoc(doc(ctx.firestore(), `climbers/bob/gymRouteLists/${GYM}`), list());
  await setDoc(doc(ctx.firestore(), "climbers/alice"), { profile: { birth_date: "1990-01-01" } });
  await setDoc(doc(ctx.firestore(), "plans/alice"), { strategy: {} });
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();
const mine = (gym = GYM) => doc(alice, `climbers/alice/gymRouteLists/${gym}`);

await test("G20", "an account reads its own list", async () => {
  const snap = await assertSucceeds(getDoc(mine()));
  if (snap.data().gym_routes.length !== 3) throw new Error("wrong data");
});
await test("G20", "an account lists its own lists", () => assertSucceeds(getDocs(collection(alice, "climbers/alice/gymRouteLists"))));
await test("G20", "an account replaces its own list with a newer import", () => assertSucceeds(setDoc(mine(), list(5, "2026-12-20T08:00:00Z"))));
await test("G20", "an account replaces its own list with the same import date", () => assertSucceeds(setDoc(mine(), list(4, "2026-12-20T08:00:00Z"))));
await test("G20", "an account creates the list of another gym", () => assertSucceeds(setDoc(mine("nl-other-gym"), list(2, "2026-12-19T00:00:00Z", { gym: "nl-other-gym" }))));
await test("G20", "a list of 400 gym routes passes", () => assertSucceeds(setDoc(mine("nl-big-gym"), list(400, "2026-12-19T00:00:00Z", { gym: "nl-big-gym" }))));

await test("G21", "an account cannot read the list of another account", () => assertFails(getDoc(doc(alice, `climbers/bob/gymRouteLists/${GYM}`))));
await test("G21", "an account cannot list the lists of another account", () => assertFails(getDocs(collection(alice, "climbers/bob/gymRouteLists"))));
await test("G21", "an account cannot write the list of another account", () => assertFails(setDoc(doc(alice, `climbers/bob/gymRouteLists/${GYM}`), list(3, "2027-01-01T00:00:00Z"))));
await test("G21", "a signed-out visitor cannot read a list", () => assertFails(getDoc(doc(out, `climbers/alice/gymRouteLists/${GYM}`))));
await test("G21", "a signed-out visitor cannot write a list", () => assertFails(setDoc(doc(out, `climbers/alice/gymRouteLists/${GYM}`), list())));

const refuse = (what, key, data) => test("G22", `the rules refuse ${what}`, () => assertFails(setDoc(mine(key), data)));
await refuse("a list with an extra key", "nl-x-one", list(2, "2026-12-19T00:00:00Z", { gym: "nl-x-one", note: "x" }));
await refuse("a list without gym_routes", "nl-x-two", (() => { const d = list(2, "2026-12-19T00:00:00Z", { gym: "nl-x-two" }); delete d.gym_routes; return d; })());
await refuse("a list without extracted_at", "nl-x-three", (() => { const d = list(2, "2026-12-19T00:00:00Z", { gym: "nl-x-three" }); delete d.extracted_at; return d; })());
await refuse("another source", "nl-x-four", list(2, "2026-12-19T00:00:00Z", { gym: "nl-x-four", source: "other" }));
await refuse("a gym that is not the key", "nl-x-five", list(2, "2026-12-19T00:00:00Z", { gym: "nl-other" }));
await refuse("a gym key with capitals", "NL-X-Six", list(2, "2026-12-19T00:00:00Z", { gym: "NL-X-Six" }));
await refuse("an extracted_at that is not a text", "nl-x-seven", list(2, "2026-12-19T00:00:00Z", { gym: "nl-x-seven", extracted_at: 5 }));
await refuse("gym_routes that is not a list", "nl-x-eight", list(2, "2026-12-19T00:00:00Z", { gym: "nl-x-eight", gym_routes: { a: 1 } }));
await refuse("a list without gym routes", "nl-x-nine", list(0, "2026-12-19T00:00:00Z", { gym: "nl-x-nine" }));
await refuse("a list of 401 gym routes", "nl-x-ten", list(401, "2026-12-19T00:00:00Z", { gym: "nl-x-ten" }));
// F2: one fixed form of extracted_at (whole seconds and Z), so that the string compare of the rules is a time compare.
await refuse("an extracted_at with fractions of a second", "nl-x-eleven", list(2, "2026-12-19T17:50:11.5Z", { gym: "nl-x-eleven" }));
await refuse("an extracted_at with a time zone offset", "nl-x-twelve", list(2, "2026-12-19T17:50:11+01:00", { gym: "nl-x-twelve" }));
await refuse("an extracted_at that is not a date", "nl-x-thirteen", list(2, "yesterday", { gym: "nl-x-thirteen" }));
await test("G22", "the rules refuse a replace with fractions that sort after the stored second", () => assertFails(setDoc(mine(), list(3, "2026-12-20T08:00:00.5Z"))));
await test("G22", "the rules pass an extracted_at in the fixed form", () => assertSucceeds(setDoc(mine("nl-fixed-form"), list(2, "2026-12-19T17:50:11Z", { gym: "nl-fixed-form" }))));
await test("G22", "the rules refuse a partial update that adds a key", () => assertFails(updateDoc(mine(), { note: "x" })));

await test("G23", "the rules refuse a replace with an older import date", () => assertFails(setDoc(mine(), list(3, "2026-12-01T00:00:00Z"))));
await test("G23", "the rules refuse a delete", () => assertFails(deleteDoc(mine())));

await test("G24", "an account still cannot write its Basecamp record", async () => {
  await assertFails(setDoc(doc(alice, "climbers/alice"), { profile: { birth_date: "1991-01-01" } }));
  await assertFails(updateDoc(doc(alice, "climbers/alice"), { "profile.birth_date": "1991-01-01" }));
  await assertSucceeds(getDoc(doc(alice, "climbers/alice")));
});
await test("G24", "an account still cannot write its plan record", async () => {
  await assertFails(setDoc(doc(alice, "plans/alice"), { strategy: { theme: "x" } }));
  await assertSucceeds(getDoc(doc(alice, "plans/alice")));
});
await test("G24", "a path under the list key, other than a gym route list, stays closed", () => assertFails(setDoc(doc(alice, "climbers/alice/other/x"), { a: 1 })));

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
