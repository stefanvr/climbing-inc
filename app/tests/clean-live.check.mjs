// I73 (scenarios/import.md): the clean script of the go-live (scripts/clean-live.mjs): a dry run deletes nothing; --yes writes a checked backup outside the repository and
// then deletes all data of one climber and no other; a failed backup deletes nothing. Runs against the Auth and Firestore emulators.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Timestamp, getFirestore } from "firebase-admin/firestore";

const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`clean-live check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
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
const SEEDS = ["seed-basecamp", "seed-plan", "seed-days", "seed-measures", "seed-routes", "seed-sessions", "seed-notes"];
const seedAll = (email) => { for (const s of SEEDS) { const r = run(s, s === "seed-basecamp" || s === "seed-plan" ? [email] : [email, "--overwrite"]); if (r.status !== 0) throw new Error(`${s}: ${r.stderr}`); } };
const size = async (col) => (await db.collection(col).get()).size;
const FORMER = new Date("2026-12-01T10:00:00Z");
// Data of the seed scripts, and what they never write: a gym route list, a nested collection and a phantom document that has only a subcollection.
const addExtras = async (uid) => {
  await db.doc(`climbers/${uid}/gymRouteLists/ivy`).set({ gym: "ivy", fetched: Timestamp.fromDate(FORMER), routes: [{ id: 1 }] });
  await db.doc(`climbers/${uid}/days/2026-12-13/extra/one`).set({ a: 1 });
  await db.doc(`climbers/${uid}/phantom/p1/deep/d1`).set({ b: 2 });
};
const uidOf = async (email) => (await auth.getUserByEmail(email)).uid;
const sizes = async (uid) => ({
  days: await size(`climbers/${uid}/days`), measures: await size(`climbers/${uid}/measures`), routes: await size(`climbers/${uid}/routes`),
  sessions: await size(`climbers/${uid}/sessions`), notes: await size(`climbers/${uid}/notes`), lists: await size(`climbers/${uid}/gymRouteLists`),
});
const exists = async (uid) => ({ climber: (await db.doc(`climbers/${uid}`).get()).exists, plan: (await db.doc(`plans/${uid}`).get()).exists, ...(await sizes(uid)),
  nested: (await db.collection(`climbers/${uid}/days/2026-12-13/extra`).get()).size, deep: (await db.collection(`climbers/${uid}/phantom/p1/deep`).get()).size });

const mine = "clean-mine@example.com", other = "clean-other@example.com";
await auth.createUser({ email: mine });
await auth.createUser({ email: other });
seedAll(mine); seedAll(other);
const uid = await uidOf(mine), uidOther = await uidOf(other);
await addExtras(uid);
const before = await exists(uid);
const otherBefore = await exists(uidOther);
const backups = mkdtempSync(join(tmpdir(), "clean-live-"));

await test("I73 the dry run prints the number of documents of each collection and deletes nothing, and writes no backup", async () => {
  const dir = join(backups, "dry");
  const r = run("clean-live", [mine, "--backup-dir", dir]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
  for (const line of ["climber: 1", "plan: 1", `days: ${before.days}`, `routes: ${before.routes}`, `notes: ${before.notes}`, `gymRouteLists: 1`, "days__extra: 1", "phantom__deep: 1"]) if (!r.stdout.includes(line)) throw new Error(`no "${line}" in: ${r.stdout}`);
  if (!/Dry run: nothing deleted/.test(r.stdout)) throw new Error(r.stdout);
  eq(await exists(uid), before, "data");
  eq(existsSync(dir), false, "backup folder");
});
await test("I73 a failed backup deletes nothing: a backup folder that cannot be made stops the run with exit 1", async () => {
  const blocker = join(backups, "blocker");
  writeFileSync(blocker, "not a folder");
  const r = run("clean-live", [mine, "--yes", "--backup-dir", join(blocker, "x")]);
  if (r.status !== 1 || !r.stderr.includes("backup failed")) throw new Error(`exit ${r.status}: ${r.stderr}`);
  eq(await exists(uid), before, "data");
});
await test("I73 a backup folder that holds a file of the same name stops the run, and nothing is deleted (no overwrite of a backup)", async () => {
  const dir = join(backups, "taken");
  const r = spawnSync("sh", ["-c", `mkdir -p ${dir} && echo old > ${dir}/days.json && node scripts/clean-live.mjs ${mine} --yes --backup-dir ${dir}`], { cwd, encoding: "utf8" });
  if (r.status !== 1 || !r.stderr.includes("backup failed")) throw new Error(`exit ${r.status}: ${r.stderr}`);
  eq(await exists(uid), before, "data");
});
const dir = join(backups, "real");
await test("I73 --yes writes the backup, checks it, and deletes every document of the climber: the record, all collections, nested ones, the plan", async () => {
  const r = run("clean-live", [mine, "--yes", "--backup-dir", dir]);
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  if (!/Backup written and checked/.test(r.stdout) || !/None is left/.test(r.stdout)) throw new Error(r.stdout);
  eq(await exists(uid), { climber: false, plan: false, days: 0, measures: 0, routes: 0, sessions: 0, notes: 0, lists: 0, nested: 0, deep: 0 }, "left");
  eq((await db.collection(`climbers/${uid}/phantom`).listDocuments()).length, 0, "phantom");
});
await test("I73 the climber record, the plan record and the other collections of another climber stay", async () => {
  eq(await exists(uidOther), otherBefore, "other climber");
});
await test("I73 the backup holds one file for each collection with the counts that the run read, the climber and the plan record, and a manifest", () => {
  eq(readdirSync(dir).sort(), ["climber.json", "days.json", "days__extra.json", "gymRouteLists.json", "manifest.json", "measures.json", "notes.json", "phantom__deep.json", "plan.json", "routes.json", "sessions.json"], "files");
  const read = (f) => JSON.parse(readFileSync(join(dir, `${f}.json`), "utf8"));
  eq([read("days").length, read("routes").length, read("sessions").length, read("notes").length, read("measures").length], [before.days, before.routes, before.sessions, before.notes, before.measures], "counts");
  const m = read("manifest");
  eq([m.uid, m.email, m.counts.days, m.counts.climber, m.counts.plan], [uid, mine, before.days, 1, 1], "manifest");
  eq(read("days").find((d) => d._id === "2026-12-13")._path, `climbers/${uid}/days/2026-12-13`, "path");
  eq(read("climber")._id, uid, "climber id");
  eq(read("gymRouteLists")[0].fetched, { __timestamp: FORMER.toISOString() }, "timestamp kept as a typed value");
});
await test("I73 the backup is outside the repository: the default folder is ~/climbing-inc-backups/<time>", () => {
  const home = mkdtempSync(join(tmpdir(), "clean-home-"));
  const r = run("clean-live", [other], { ...process.env, HOME: home });
  if (r.status !== 0 || !r.stdout.includes(join(home, "climbing-inc-backups"))) throw new Error(r.stdout + r.stderr);
  if (existsSync(join(home, "climbing-inc-backups"))) throw new Error("a dry run made a folder");
});
await test("I73 --yes without a backup folder writes to ~/climbing-inc-backups/<UTC time>/ and deletes", async () => {
  const home = mkdtempSync(join(tmpdir(), "clean-home-"));
  const r = run("clean-live", [other, "--yes"], { ...process.env, HOME: home });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  const [stamp] = readdirSync(join(home, "climbing-inc-backups"));
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/.test(stamp)) throw new Error(stamp);
  eq((await exists(uidOther)).climber, false, "deleted");
});
await test("I73 a second --yes finds nothing and writes no backup", () => {
  const r = run("clean-live", [mine, "--yes", "--backup-dir", join(backups, "again")]);
  if (r.status !== 0 || !r.stdout.includes("Nothing to delete") || existsSync(join(backups, "again"))) throw new Error(r.stdout + r.stderr);
});
await test("I73 the script exits 1 for an email without an account and without an email", () => {
  if (run("clean-live", ["clean-nobody@example.com"]).status !== 1) throw new Error("no account");
  if (run("clean-live", []).status !== 1) throw new Error("no email");
});
for (const host of BOTH) {
  await test(`the script refuses when ${host} is unset and the other is set (it never reaches live Firebase)`, () => {
    const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
    delete env[host];
    const r = run("clean-live", [mine, "--yes", "--backup-dir", join(backups, "refused")], env);
    if (r.status !== 1 || !r.stderr.includes("both") || existsSync(join(backups, "refused"))) throw new Error(`exit ${r.status}: ${r.stderr}`);
  });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
