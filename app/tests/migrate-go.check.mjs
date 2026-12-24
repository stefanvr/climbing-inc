// I77 (scenarios/import.md): the migration script (scripts/migrate-go.mjs) rewrites the route result "attempt" to "go" in the routes of one climber.
// A dry run changes nothing and prints the counts and ids; --yes writes; a second run changes nothing; another climber and every other field stay.
// Runs against the Auth and Firestore emulators.
import { spawnSync } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`migrate-go check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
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
const run = (args, env = process.env) => spawnSync("node", ["scripts/migrate-go.mjs", ...args], { cwd, encoding: "utf8", env });
const mine = "migrate-mine@example.com", other = "migrate-other@example.com";
const uid = (await auth.createUser({ email: mine })).uid;
const uidOther = (await auth.createUser({ email: other })).uid;
const REC = (id, result) => ({ id, date: id.slice(0, 10), kind: "route", grade: "6a", rope: "lead", result, tries: 2, name: `n ${id}`, extra: {}, tags: {} });
const FIX = [["2026-12-01-app-1", "attempt"], ["2026-12-01-app-2", "flash"], ["2026-12-02-8a5", "attempt"], ["2026-12-03-app-1", "go"], ["2026-12-04-app-1", null]];
for (const u of [uid, uidOther]) for (const [id, r] of FIX) await db.doc(`climbers/${u}/routes/${id}`).set(REC(id, r));
const results = async (u) => Object.fromEntries((await db.collection(`climbers/${u}/routes`).get()).docs.map((d) => [d.id, d.data().result]));
const snapshot = async (u) => JSON.stringify((await db.collection(`climbers/${u}/routes`).orderBy("__name__").get()).docs.map((d) => [d.id, d.data()]));
const before = await snapshot(uid);

await test("I77", "the dry run prints the count and the ids of the records that it would change, and writes nothing", async () => {
  const r = run([mine]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  for (const t of ["routes: 5", "attempt: 2", "2026-12-01-app-1", "2026-12-02-8a5", "Dry run: nothing written"]) if (!r.stdout.includes(t)) throw new Error(`no "${t}" in: ${r.stdout}`);
  if (r.stdout.includes("2026-12-01-app-2")) throw new Error("lists a record that stays");
  eq(await snapshot(uid), before, "data");
});
await test("I77", "--yes rewrites each result attempt to go, keeps every other field and record, and leaves another climber alone", async () => {
  const r = run([mine, "--yes"]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  if (!r.stdout.includes("Changed 2")) throw new Error(r.stdout);
  eq(await results(uid), { "2026-12-01-app-1": "go", "2026-12-01-app-2": "flash", "2026-12-02-8a5": "go", "2026-12-03-app-1": "go", "2026-12-04-app-1": null }, "results");
  const doc = (await db.doc(`climbers/${uid}/routes/2026-12-01-app-1`).get()).data();
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  eq(sorted(doc), sorted(REC("2026-12-01-app-1", "go")), "other fields");
  eq((await results(uidOther))["2026-12-01-app-1"], "attempt", "other climber");
});
await test("I77", "a second run finds nothing and changes nothing", async () => {
  const after = await snapshot(uid);
  const r = run([mine, "--yes"]);
  if (r.status !== 0 || !r.stdout.includes("Nothing to change")) throw new Error(r.stdout + r.stderr);
  eq(await snapshot(uid), after, "data");
});
await test("I77", "the script exits 1 for an email without an account, without an email, and with one emulator host set", () => {
  if (run(["migrate-nobody@example.com"]).status !== 1) throw new Error("no account");
  if (run([]).status !== 1) throw new Error("no email");
  const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" }; delete env.FIREBASE_AUTH_EMULATOR_HOST;
  if (run([mine, "--yes"], env).status !== 1) throw new Error("one host");
});
process.exit(failed ? 1 : 0);
