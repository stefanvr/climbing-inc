// M17 (scenarios/track/measure.md): the seed script of the baseline writes the measure of 2026-12-14 as the measure record of one climber.
// Runs against the Auth and Firestore emulators (emulators:exec sets the hosts). The script never runs against live Firebase in a check.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const app = initializeApp({ projectId: "demo-climbing-inc" });
const auth = getAuth(app);
const db = getFirestore(app);
const cwd = new URL("..", import.meta.url).pathname;
const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`seed-measures check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
  process.exit(1);
}
const seed = (...args) => spawnSync("node", ["scripts/seed-measures.mjs", ...args], { cwd, encoding: "utf8" });
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const user = await auth.createUser({ email: "measure-climber@example.com" });
const other = await auth.createUser({ email: "measure-other@example.com" });
const ref = (uid) => db.doc(`climbers/${uid}/measures/2026-12-14`);
const BASELINE = JSON.parse(readFileSync(new URL("../../data/seed/track/measures.json", import.meta.url), "utf8"))[0]; // the seed data that the script reads
await test("M17", "the script writes the baseline of 2026-12-14 as the example of measure.md says; the file holds the same five results", async () => {
  const r = seed("measure-climber@example.com");
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  const snap = await ref(user.uid).get();
  if (!snap.exists) throw new Error("no record");
  eq(snap.data(), BASELINE, "the record");
  eq(BASELINE.results.map((r) => [r.id, r.side, r.value, r.step, r.unit]), [["push-ups", null, 13, "knee-push-ups", "reps"], ["dead-hang", null, 22, "dead-hang", "seconds"], ["slackline-stand", "left", 5, "slackline-board-standing", "seconds"], ["slackline-stand", "right", 10, "slackline-board-standing", "seconds"], ["weight", null, 91.6, null, "kg"]], "the baseline of the spec");
  eq((await db.collection(`climbers/${user.uid}/measures`).get()).size, 1, "one measure");
});
await test("M17", "a second run changes nothing: the record keeps its write time", async () => {
  const before = (await ref(user.uid).get()).updateTime.toMillis();
  const r = seed("measure-climber@example.com");
  if (r.status !== 0 || !/nothing written/i.test(r.stdout)) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  const after = await ref(user.uid).get();
  eq([after.updateTime.toMillis(), after.data()], [before, BASELINE], "unchanged");
});
await test("M17", "the script writes no measure of another climber", async () => {
  eq((await db.collection(`climbers/${other.uid}/measures`).get()).size, 0, "none");
});
await test("M17", "a measure that the climber changed is refused and stays, unless --overwrite is given", async () => {
  const changed = { ...BASELINE, note: "my own note" };
  await ref(user.uid).set(changed);
  const r = seed("measure-climber@example.com");
  if (r.status !== 1 || !r.stderr.includes("exist")) throw new Error(`exit ${r.status}: ${r.stderr}`);
  eq((await ref(user.uid).get()).data(), changed, "unchanged");
  const o = seed("measure-climber@example.com", "--overwrite");
  if (o.status !== 0) throw new Error(`exit ${o.status}: ${o.stderr}`);
  eq((await ref(user.uid).get()).data(), BASELINE, "overwritten");
});
await test("M17", "the script exits 1 for an email without an account and without an email", async () => {
  if (seed("measure-nobody@example.com").status !== 1) throw new Error("no account");
  if (seed().status !== 1) throw new Error("no email");
});
for (const host of BOTH) {
  await test("M17", `the script refuses when ${host} is unset and the other is set, and writes nothing (it never reaches live Firebase)`, async () => {
    const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
    delete env[host];
    const r = spawnSync("node", ["scripts/seed-measures.mjs", "measure-other@example.com"], { cwd, encoding: "utf8", env });
    if (r.status !== 1 || !r.stderr.includes("both")) throw new Error(`exit ${r.status}: ${r.stderr}`);
    eq((await db.collection(`climbers/${other.uid}/measures`).get()).size, 0, "none");
  });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
