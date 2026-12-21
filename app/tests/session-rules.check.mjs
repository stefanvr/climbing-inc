// S17 and S18 (scenarios/track/session.md): the Firestore security rules for the session records,
// climbers/{uid}/sessions/{date}. Runs against the Firestore emulator (emulators:exec sets FIRESTORE_EMULATOR_HOST).
// The rules use the real clock for the future-date rule, so every date that must pass is in the past, and every date
// that must fail is far in the future. No assertion reads the clock.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({
  projectId: "demo-climbing-inc",
  firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
});
const SYM = { fingers: "none", ankle: "none", knee: "none", fatigue: "none" };
const session = (date, over = {}) => ({ date, location: "ivy-climbing", gym_slug: "nl-ivy-climbing-sittard", focus: "technique", intensity: "easy", additions: ["lead"], feel: 4, lead_confidence: null, symptoms: { ...SYM }, note: "ok", ...over });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), "climbers/alice/sessions/2026-12-10"), session("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/bob/sessions/2026-12-10"), session("2026-12-10"));
  await setDoc(doc(ctx.firestore(), "climbers/alice"), { profile: { birth_date: "1990-01-01" } });
  await setDoc(doc(ctx.firestore(), "plans/alice"), { strategy: {} });
});

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const alice = env.authenticatedContext("alice").firestore();
const out = env.unauthenticatedContext().firestore();
const mine = (date) => doc(alice, `climbers/alice/sessions/${date}`);

await test("S17", "an account reads and lists its own sessions", async () => {
  const snap = await assertSucceeds(getDoc(mine("2026-12-10")));
  if (snap.data().date !== "2026-12-10") throw new Error("wrong data");
  await assertSucceeds(getDocs(collection(alice, "climbers/alice/sessions")));
});
await test("S17", "an account creates a session of the past and replaces it", async () => {
  await assertSucceeds(setDoc(mine("2026-12-11"), session("2026-12-11")));
  await assertSucceeds(setDoc(mine("2026-12-11"), session("2026-12-11", { focus: null, intensity: null, additions: [], feel: null, note: null, location: null, gym_slug: "nl-apex-boulders-groningen" })));
  await assertSucceeds(setDoc(mine("2020-02-29"), session("2020-02-29")));
  const s = (await getDoc(mine("2026-12-11"))).data();
  if (s.focus !== null || s.gym_slug !== "nl-apex-boulders-groningen") throw new Error("not replaced");
});
await test("S17", "an account cannot read, list or write the session of another account", async () => {
  await assertFails(getDoc(doc(alice, "climbers/bob/sessions/2026-12-10")));
  await assertFails(getDocs(collection(alice, "climbers/bob/sessions")));
  await assertFails(setDoc(doc(alice, "climbers/bob/sessions/2026-12-12"), session("2026-12-12")));
  await assertFails(updateDoc(doc(alice, "climbers/bob/sessions/2026-12-10"), { note: "x" }));
});
await test("S17", "a signed-out visitor cannot read or write a session", async () => {
  await assertFails(getDoc(doc(out, "climbers/alice/sessions/2026-12-10")));
  await assertFails(setDoc(doc(out, "climbers/alice/sessions/2026-12-13"), session("2026-12-13")));
});

const refuse = (what, date, data) => test("S18", `the rules refuse ${what}`, () => assertFails(setDoc(mine(date), data)));
const D = "2026-12-14";
await refuse("a key that is not a date", "2026-12-3", session("2026-12-3"));
await refuse("a key without dashes", "20261201", session("20261201"));
await refuse("a 30 February", "2026-02-30", session("2026-02-30"));
await refuse("a month 13", "2026-13-01", session("2026-13-01"));
await refuse("a date that differs from the key", D, session("2026-12-15"));
await refuse("a date that is no text", D, session(D, { date: 5 }));
await refuse("a date far in the future", "2999-01-01", session("2999-01-01"));
await refuse("an extra key", D, session(D, { rope: "lead" }));
for (const k of ["location", "gym_slug", "focus", "intensity", "additions", "feel", "lead_confidence", "symptoms", "note"]) {
  const s = session(D); delete s[k];
  await refuse(`a session without ${k}`, D, s);
}
await refuse("a focus out of its list", D, session(D, { focus: "flying" }));
await refuse("a focus that is no text", D, session(D, { focus: 3 }));
await refuse("an intensity out of its list", D, session(D, { intensity: "brutal" }));
for (const k of ["feel", "lead_confidence"]) for (const v of [0, 6, 2.5, "3", -1, true]) await refuse(`${k} ${JSON.stringify(v)}`, D, session(D, { [k]: v }));
await refuse("additions that is no list", D, session(D, { additions: "lead" }));
await refuse("more than 10 additions", D, session(D, { additions: Array.from({ length: 11 }, () => "lead") }));
await refuse("symptoms that is no map", D, session(D, { symptoms: "none" }));
await refuse("symptoms without a key", D, session(D, { symptoms: { fingers: "none", ankle: "none", knee: "none" } }));
await refuse("symptoms with another key", D, session(D, { symptoms: { ...SYM, back: "none" } }));
await refuse("a symptom out of its list", D, session(D, { symptoms: { ...SYM, knee: "severe" } }));
await refuse("a symptom that is null", D, session(D, { symptoms: { ...SYM, knee: null } }));
await refuse("a note over 5000 characters", D, session(D, { note: "a".repeat(5001) }));
await refuse("a note that is no text", D, session(D, { note: 5 }));
await refuse("a location over 100 characters", D, session(D, { location: "a".repeat(101) }));
await refuse("a gym slug that is a number", D, session(D, { gym_slug: 4 }));
await test("S18", "the rules pass the limits: 5000 characters, 10 additions, feel 1 and 5, an empty list", async () => {
  await assertSucceeds(setDoc(mine("2026-12-14"), session("2026-12-14", { note: "a".repeat(5000), additions: Array.from({ length: 10 }, () => "lead"), feel: 1, lead_confidence: 5 })));
  await assertSucceeds(setDoc(mine("2026-12-15"), session("2026-12-15", { additions: [], feel: 5, symptoms: { fingers: "strong", ankle: "mild", knee: "none", fatigue: "none" } })));
});
await test("S18", "the rules refuse an update that changes the date or adds a key or breaks a value", async () => {
  await assertFails(updateDoc(mine("2026-12-11"), { date: "2026-12-12" }));
  await assertFails(updateDoc(mine("2026-12-11"), { extra: "x" }));
  await assertFails(updateDoc(mine("2026-12-11"), { feel: 9 }));
});
await test("S18", "the rules refuse a delete", async () => {
  await assertFails(deleteDoc(mine("2026-12-11")));
  await assertFails(deleteDoc(doc(out, "climbers/alice/sessions/2026-12-11")));
});
await test("S18", "the records climbers/{uid} and plans/{uid} stay read-only; another path under the climber stays closed", async () => {
  await assertFails(setDoc(doc(alice, "climbers/alice"), { profile: { birth_date: "1991-01-01" } }));
  await assertFails(setDoc(doc(alice, "plans/alice"), { strategy: { theme: "x" } }));
  await assertFails(setDoc(doc(alice, "climbers/alice/other/x"), { a: 1 }));
  await assertSucceeds(getDoc(doc(alice, "climbers/alice")));
});

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
