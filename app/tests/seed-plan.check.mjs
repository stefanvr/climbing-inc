// P14 (scenarios/plan.md): the seed script writes the record of one climber, chosen by email.
// Runs against the Auth and Firestore emulators (emulators:exec sets the hosts).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const app = initializeApp({ projectId: "demo-climbing-inc" });
const auth = getAuth(app);
const db = getFirestore(app);
const cwd = new URL("..", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
// The check runs only against the emulators: it refuses to start without both hosts.
if (!BOTH.every((k) => process.env[k])) {
  console.error(`seed-plan check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
  process.exit(1);
}
const seed = (...args) => spawnSync("node", ["scripts/seed-plan.mjs", ...args], { cwd, encoding: "utf8" });
// One host only: the child must never reach the real project, so it gets no credentials.
const seedWithout = (host, ...args) => {
  const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
  delete env[host];
  return spawnSync("node", ["scripts/seed-plan.mjs", ...args], { cwd, encoding: "utf8", env });
};

let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const user = await auth.createUser({ email: "plan-climber@example.com" });
const other = await auth.createUser({ email: "plan-other@example.com" });

await test("P14", "the seed script writes the record under the uid of the email and it reads back equal", async () => {
  const r = seed("plan-climber@example.com");
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  const snap = await db.doc(`plans/${user.uid}`).get();
  if (!snap.exists) throw new Error("no record");
  if (JSON.stringify(snap.data()) !== JSON.stringify(real)) throw new Error("record differs from plan.json");
});
await test("P14", "the seeded record holds the schedule of plan.json: weekly routine, rhythm, side quest days and cycle", async () => {
  const sched = (await db.doc(`plans/${user.uid}`).get()).data().schedule;
  if (!real.schedule || !sched) throw new Error("no schedule");
  for (const k of ["weekly_routine", "rhythms", "side_quests", "cycle"]) if (JSON.stringify(sched[k]) !== JSON.stringify(real.schedule[k]) || sched[k] === undefined) throw new Error(`${k} differs`);
});
await test("P14", "the seeded record holds the planning of plan.json: the activations and the entries", async () => {
  const planning = (await db.doc(`plans/${user.uid}`).get()).data().planning;
  if (!real.planning || !planning) throw new Error("no planning");
  for (const k of ["activations", "entries"]) if (JSON.stringify(planning[k]) !== JSON.stringify(real.planning[k]) || planning[k] === undefined) throw new Error(`${k} differs`);
});
await test("P14", "the seed script writes no record for another climber", async () => {
  if ((await db.doc(`plans/${other.uid}`).get()).exists) throw new Error("record exists");
});
await test("P14", "the seed script exits 1 for an email without an account", async () => {
  const r = seed("plan-nobody@example.com");
  if (r.status !== 1) throw new Error(`exit ${r.status}`);
});
await test("P14", "the seed script exits 1 without an email", async () => {
  const r = seed();
  if (r.status !== 1) throw new Error(`exit ${r.status}`);
});
await test("P14", "the seed script refuses when the data check fails, and writes nothing", async () => {
  await db.doc(`plans/${other.uid}`).delete();
  const bad = new URL("./fixtures/plan-bad-no-rules.json", import.meta.url).pathname;
  const r = seed("plan-other@example.com", bad);
  if (r.status !== 1) throw new Error(`exit ${r.status}`);
  if (!r.stderr.includes("at least one rule")) throw new Error(`no message: ${r.stderr}`);
  if ((await db.doc(`plans/${other.uid}`).get()).exists) throw new Error("record was written");
});
for (const host of BOTH) {
  await test("P14", `the seed script refuses when ${host} is unset and the other is set, and writes nothing`, async () => {
    await db.doc(`plans/${other.uid}`).delete();
    const r = seedWithout(host, "plan-other@example.com");
    if (r.status !== 1) throw new Error(`exit ${r.status}`);
    if (!r.stderr.includes("both")) throw new Error(`no message about both hosts: ${r.stderr}`);
    if ((await db.doc(`plans/${other.uid}`).get()).exists) throw new Error("record was written");
  });
}

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
