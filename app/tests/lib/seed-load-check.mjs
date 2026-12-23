// The shared body of the seed-load checks for the Import records (I9, I49, I50): a load script writes the records of a seed file as the
// documents of one climber on the Auth and Firestore emulators. Runs against the emulators (emulators:exec sets the hosts).
// The script never runs against live Firebase in a check.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];

// spec: { id, script, collection, file or files (or records(): the list that the script computes), keyOf(record), change(record), extra({ test, eq, seed, user, other, col, email, records }) } where change returns a record that differs from the seed data; extra is an optional list of more cases.
export async function checkSeedLoad(spec) {
  if (!BOTH.every((k) => process.env[k])) {
    console.error(`${spec.script} check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
    process.exit(1);
  }
  const app = initializeApp({ projectId: "demo-climbing-inc" });
  const auth = getAuth(app);
  const db = getFirestore(app);
  const cwd = new URL("../..", import.meta.url).pathname;
  const seed = (...args) => spawnSync("node", [`scripts/${spec.script}.mjs`, ...args], { cwd, encoding: "utf8" });
  const names = spec.files ?? [spec.file ?? "the computed records"];
  const records = spec.records ? await spec.records() : names.flatMap((f) => JSON.parse(readFileSync(new URL(`../../../data/seed/track/${f}`, import.meta.url), "utf8")));
  let failed = 0;
  const test = async (msg, fn) => {
    try { await fn(); console.log(`PASS ${spec.id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${spec.id} ${msg}: ${e.message}`); }
  };
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
  const user = await auth.createUser({ email: `${spec.script}-climber@example.com` });
  const other = await auth.createUser({ email: `${spec.script}-other@example.com` });
  const email = `${spec.script}-climber@example.com`;
  const col = (uid) => db.collection(`climbers/${uid}/${spec.collection}`);
  const ref = (uid, rec) => db.doc(`climbers/${uid}/${spec.collection}/${spec.keyOf(rec)}`);

  await test(`the script writes every record of ${names.join(" and ")} as climbers/{uid}/${spec.collection}/{key}`, async () => {
    if (!records.length) throw new Error("the seed file is empty");
    const r = seed(email);
    if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stderr}`);
    eq((await col(user.uid).get()).size, records.length, "documents");
    for (const rec of [records[0], records[records.length - 1]]) eq((await ref(user.uid, rec).get()).data(), rec, `record ${spec.keyOf(rec)}`);
  });
  await test("a second run changes nothing: the documents keep their write time", async () => {
    const first = records[0];
    const before = (await ref(user.uid, first).get()).updateTime.toMillis();
    const r = seed(email);
    if (r.status !== 0 || !/nothing written/i.test(r.stdout)) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
    eq((await ref(user.uid, first).get()).updateTime.toMillis(), before, "write time");
    eq((await col(user.uid).get()).size, records.length, "documents");
  });
  await test("the script writes nothing for another climber", async () => {
    eq((await col(other.uid).get()).size, 0, "none");
  });
  await test("a record that differs from the seed data is refused and stays, unless --overwrite is given", async () => {
    const first = records[0];
    const changed = spec.change(first);
    await ref(user.uid, first).set(changed);
    const r = seed(email);
    if (r.status !== 1 || !r.stderr.includes("exist")) throw new Error(`exit ${r.status}: ${r.stderr}`);
    eq((await ref(user.uid, first).get()).data(), changed, "unchanged");
    const o = seed(email, "--overwrite");
    if (o.status !== 0) throw new Error(`exit ${o.status}: ${o.stderr}`);
    eq((await ref(user.uid, first).get()).data(), first, "overwritten");
  });
  await test("the script exits 1 for an email without an account and without an email", async () => {
    if (seed(`${spec.script}-nobody@example.com`).status !== 1) throw new Error("no account");
    if (seed().status !== 1) throw new Error("no email");
  });
  for (const host of BOTH) {
    await test(`the script refuses when ${host} is unset and the other is set, and writes nothing (it never reaches live Firebase)`, async () => {
      const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
      delete env[host];
      const r = spawnSync("node", [`scripts/${spec.script}.mjs`, `${spec.script}-other@example.com`], { cwd, encoding: "utf8", env });
      if (r.status !== 1 || !r.stderr.includes("both")) throw new Error(`exit ${r.status}: ${r.stderr}`);
      eq((await col(other.uid).get()).size, 0, "none");
    });
  }
  if (spec.extra) await spec.extra({ test, eq, seed, user, other, col, email, records });
  console.log(failed ? `${failed} check(s) failed` : "all checks passed");
  process.exit(failed ? 1 : 0);
}
