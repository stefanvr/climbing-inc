// I74 (scenarios/import.md): the compare script of the go-live (scripts/compare-live.mjs): read-only; no difference right after the seed scripts; a difference after one changed record,
// one missing record and one extra record. Runs against the Auth and Firestore emulators.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`compare-live check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
  process.exit(1);
}
const app = initializeApp({ projectId: "demo-climbing-inc" });
const auth = getAuth(app);
const db = getFirestore(app);
const cwd = new URL("..", import.meta.url).pathname;
let failed = 0;
const test = async (msg, fn) => {
  try { await fn(); console.log(`PASS ${msg}`); } catch (e) { failed++; console.log(`FAIL ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const run = (script, args, env = process.env) => spawnSync("node", [`scripts/${script}.mjs`, ...args], { cwd, encoding: "utf8", env });
const email = "compare-climber@example.com";
const user = await auth.createUser({ email });
for (const s of ["seed-basecamp", "seed-plan", "seed-days", "seed-measures", "seed-routes", "seed-sessions", "seed-notes"]) {
  const r = run(s, s === "seed-basecamp" || s === "seed-plan" ? [email] : [email, "--overwrite"]);
  if (r.status !== 0) throw new Error(`${s}: ${r.stderr}`);
}
const everything = async () => ({
  climber: (await db.doc(`climbers/${user.uid}`).get()).updateTime.toMillis(),
  routes: (await db.collection(`climbers/${user.uid}/routes`).get()).docs.map((d) => [d.id, d.updateTime.toMillis()]),
  notes: (await db.collection(`climbers/${user.uid}/notes`).get()).docs.map((d) => [d.id, d.updateTime.toMillis()]),
});

await test("I74 right after a seed the compare reports no difference in any area and exits 0", () => {
  const r = run("compare-live", [email]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  for (const area of ["basecamp", "plan", "days", "measures", "sessions", "routes", "notes", "gym route lists"]) if (!r.stdout.includes(`${area}: `)) throw new Error(`no area ${area}`);
  if (r.stdout.split("\n").filter((l) => l.endsWith(": no difference")).length !== 7 || !r.stdout.includes("No difference in the seeded areas.")) throw new Error(r.stdout);
});
await test("I74 a changed record, a missing record and an extra record show by id and by field; the exit code is 1", async () => {
  await db.doc(`climbers/${user.uid}/routes/2026-12-22-8a9199267`).update({ grade: "9a" });
  await db.doc(`climbers/${user.uid}/days/2026-12-13`).delete();
  await db.doc(`climbers/${user.uid}/sessions/2026-12-24`).set({ date: "2026-12-24" });
  await db.doc(`climbers/${user.uid}/notes/2026-12-22-auto`).update({ text: "typed in the app" });
  await db.doc(`climbers/${user.uid}`).update({ extra: 1 });
  await db.doc(`climbers/${user.uid}/gymRouteLists/ivy`).set({ gym: "ivy" });
  const r = run("compare-live", [email]);
  if (r.status !== 1) throw new Error(`exit ${r.status}: ${r.stdout}`);
  for (const line of ["2026-12-22-8a9199267: grade", "only in the repository: 2026-12-13", "only in the database: 2026-12-24", "2026-12-22-auto: text", "climber", "extra", "ivy"]) if (!r.stdout.includes(line)) throw new Error(`no "${line}" in: ${r.stdout}`);
  if (!r.stdout.includes("5 area(s) differ")) throw new Error(r.stdout);
  if (r.stdout.includes("gym route lists: 0 in the repository, 1 in the database (not seeded; for information)") === false) throw new Error(r.stdout);
});
await test("I74 the compare writes nothing: no document changes its write time, and the script holds no write call", async () => {
  const before = await everything();
  const r = run("compare-live", [email]);
  if (r.status !== 1) throw new Error(`exit ${r.status}`);
  eq(await everything(), before, "write times");
  for (const f of ["compare-live.mjs", "climber-db.mjs"]) {
    const src = readFileSync(new URL(`../scripts/${f}`, import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
    if (/\.(set|update|delete|create|batch|recursiveDelete|bulkWriter|runTransaction|createUser|updateUser|deleteUser)\(/.test(src)) throw new Error(`${f} holds a write call`);
  }
});
await test("I74 the compare exits 1 for an email without an account and without an email, and refuses one emulator host", () => {
  if (run("compare-live", ["compare-nobody@example.com"]).status !== 1) throw new Error("no account");
  if (run("compare-live", []).status !== 1) throw new Error("no email");
  for (const host of BOTH) {
    const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
    delete env[host];
    const r = run("compare-live", [email], env);
    if (r.status !== 1 || !r.stderr.includes("both")) throw new Error(`${host}: exit ${r.status}: ${r.stderr}`);
  }
});
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
