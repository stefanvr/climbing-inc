// T48 (scenarios/track/today.md): the seed script of the days writes the five days of 13 to 18 Dec 2026 as day records of one climber.
// Runs against the Auth and Firestore emulators (emulators:exec sets the hosts).
import { spawnSync } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const app = initializeApp({ projectId: "demo-climbing-inc" });
const auth = getAuth(app);
const db = getFirestore(app);
const cwd = new URL("..", import.meta.url).pathname;
const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`seed-days check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
  process.exit(1);
}
const seed = (...args) => spawnSync("node", ["scripts/seed-days.mjs", ...args], { cwd, encoding: "utf8" });
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const user = await auth.createUser({ email: "days-climber@example.com" });
const other = await auth.createUser({ email: "days-other@example.com" });
const noon = (d) => Date.parse(`${d}T12:00:00Z`);
const secs = (v) => [{ unit: "seconds", rep: 1, side: null, value: v }];
const item = (done, exercise, values = [], added) => ({ done, exercise, values, ...(added === undefined ? {} : { added }) });
const ONE = "one-leg-while-brushing-teeth";
const expected = {
  "2026-12-13": { "added:activity:climbing": item(true, null, [], noon("2026-12-13")) },
  "2026-12-15": {
    "activity:climbing": item(true, null),
    "habit:mobility-deep-squat": item(true, "deep-squat", secs(10)),
    "habit:balance-one-leg-while-brushing-teeth": item(true, ONE),
    "habit:core-plank": item(true, "plank", secs(30)),
    "added:exercise:balance:balance-board-squat": item(true, "balance-board-squat", [], noon("2026-12-15")),
  },
  "2026-12-16": { "habit:core-plank": item(true, "plank", secs(30)), "activity:fitness": item(true, null) },
  "2026-12-17": { "activity:climbing": item(true, null), "habit:balance-one-leg-while-brushing-teeth": item(true, ONE), "habit:core-plank": item(true, "plank", secs(30)) },
  "2026-12-18": { "habit:core-plank": item(true, "plank", secs(30)) },
};
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

await test("T48", "the script writes the five days; each reads back as the mapped record", async () => {
  const r = seed("days-climber@example.com");
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  for (const [date, items] of Object.entries(expected)) {
    const snap = await db.doc(`climbers/${user.uid}/days/${date}`).get();
    if (!snap.exists) throw new Error(`no ${date}`);
    eq(snap.data().date, date, "date");
    eq(Object.keys(snap.data()).sort(), ["date", "items"], "keys");
    eq(sorted(snap.data().items), sorted(items), date);
  }
  eq((await db.collection(`climbers/${user.uid}/days`).get()).size, 5, "five days");
});
await test("T48", "an old tick of a type that the plan holds is the planned item; another type and a pick that the plan does not hold are added items", async () => {
  const items = (await db.doc(`climbers/${user.uid}/days/2026-12-15`).get()).data().items;
  if (!items["activity:climbing"] || !items["added:exercise:balance:balance-board-squat"]) throw new Error("keys");
  if ((await db.doc(`climbers/${user.uid}/days/2026-12-13`).get()).data().items["activity:climbing"]) throw new Error("Sunday plans fitness");
});
await test("T48", "the script prints the notes of the values that do not map cleanly", async () => {
  const r = seed("days-climber@example.com", "--overwrite");
  if (r.status !== 0 || !/note: 2026-12-15 balance-one-leg-while-brushing-teeth: added in the seed day/.test(r.stdout)) throw new Error(r.stdout + r.stderr);
});
await test("T48", "the script writes no day of another climber", async () => {
  eq((await db.collection(`climbers/${other.uid}/days`).get()).size, 0, "none");
});
await test("T48", "the script refuses an existing day and writes nothing, unless --overwrite is given", async () => {
  await db.doc(`climbers/${user.uid}/days/2026-12-16`).set({ date: "2026-12-16", items: { "habit:core-plank": item(false, "plank") } });
  const r = seed("days-climber@example.com");
  if (r.status !== 1 || !r.stderr.includes("exist")) throw new Error(`exit ${r.status}: ${r.stderr}`);
  eq((await db.doc(`climbers/${user.uid}/days/2026-12-16`).get()).data().items["habit:core-plank"].done, false, "unchanged");
});
await test("T48", "the script exits 1 for an email without an account and without an email", async () => {
  if (seed("days-nobody@example.com").status !== 1) throw new Error("no account");
  if (seed().status !== 1) throw new Error("no email");
});
for (const host of BOTH) {
  await test("T48", `the script refuses when ${host} is unset and the other is set, and writes nothing`, async () => {
    const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
    delete env[host];
    const r = spawnSync("node", ["scripts/seed-days.mjs", "days-other@example.com"], { cwd, encoding: "utf8", env });
    if (r.status !== 1 || !r.stderr.includes("both")) throw new Error(`exit ${r.status}: ${r.stderr}`);
    eq((await db.collection(`climbers/${other.uid}/days`).get()).size, 0, "none");
  });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
