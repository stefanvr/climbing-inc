// I79 (scenarios/import.md): the migration script (scripts/migrate-tries.mjs) removes the field tries from the routes of one climber.
// A dry run changes nothing and prints the counts and ids; --yes writes; a second run changes nothing; another climber and every other field stay.
// Runs against the Auth and Firestore emulators.
import { spawnSync } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`migrate-tries check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
  process.exit(1);
}
const app = initializeApp({ projectId: "demo-climbing-inc" });
const auth = getAuth(app);
const db = getFirestore(app);
const cwd = new URL("..", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const run = (args, env = process.env) => spawnSync("node", ["scripts/migrate-tries.mjs", ...args], { cwd, encoding: "utf8", env });
const mine = "migrate-mine@example.com", other = "migrate-other@example.com";
const uid = (await auth.createUser({ email: mine })).uid;
const uidOther = (await auth.createUser({ email: other })).uid;
const REC = (id, tries) => ({ id, date: id.slice(0, 10), kind: "route", grade: "6a", rope: "lead", result: "go", ...(tries === undefined ? {} : { tries }), name: `n ${id}`, extra: {}, tags: {} });
const FIX = [["2026-12-01-app-1", 2], ["2026-12-01-app-2", 1], ["2026-12-02-8a5", 7], ["2026-12-03-app-1", undefined], ["2026-12-04-app-1", undefined]];
for (const u of [uid, uidOther]) for (const [id, t] of FIX) await db.doc(`climbers/${u}/routes/${id}`).set(REC(id, t));
const snapshot = async (u) => JSON.stringify((await db.collection(`climbers/${u}/routes`).orderBy("__name__").get()).docs.map((d) => [d.id, d.data()]));
const withTries = async (u) => (await db.collection(`climbers/${u}/routes`).get()).docs.filter((d) => "tries" in d.data()).map((d) => d.id).sort();
const before = await snapshot(uid);

await test("I79", "the dry run prints the count and the ids of the records that it would change, and writes nothing", async () => {
  const r = run([mine]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  for (const t of ["routes: 5", "with tries: 3", "2026-12-01-app-1", "2026-12-01-app-2", "2026-12-02-8a5", "Dry run: nothing written"]) if (!r.stdout.includes(t)) throw new Error(`no "${t}" in: ${r.stdout}`);
  if (r.stdout.includes("2026-12-03-app-1")) throw new Error("lists a record that stays");
  eq(await snapshot(uid), before, "data");
});
await test("I79", "--yes removes the field tries from each record that has it, keeps every other field and record, and leaves another climber alone", async () => {
  const r = run([mine, "--yes"]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  if (!r.stdout.includes("Changed 3")) throw new Error(r.stdout);
  eq(await withTries(uid), [], "no tries left");
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  eq(sorted((await db.doc(`climbers/${uid}/routes/2026-12-01-app-1`).get()).data()), sorted(REC("2026-12-01-app-1")), "other fields");
  eq((await db.collection(`climbers/${uid}/routes`).get()).size, 5, "all records stay");
  eq(await withTries(uidOther), ["2026-12-01-app-1", "2026-12-01-app-2", "2026-12-02-8a5"], "other climber");
});
await test("I79", "a second run finds nothing and changes nothing", async () => {
  const after = await snapshot(uid);
  const r = run([mine, "--yes"]);
  if (r.status !== 0 || !r.stdout.includes("Nothing to change")) throw new Error(r.stdout + r.stderr);
  eq(await snapshot(uid), after, "data");
});
await test("I79", "the script exits 1 for an email without an account, without an email, and with one emulator host set", () => {
  if (run(["migrate-nobody@example.com"]).status !== 1) throw new Error("no account");
  if (run([]).status !== 1) throw new Error("no email");
  const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" }; delete env.FIREBASE_AUTH_EMULATOR_HOST;
  if (run([mine, "--yes"], env).status !== 1) throw new Error("one host");
});
process.exit(failed ? 1 : 0);
