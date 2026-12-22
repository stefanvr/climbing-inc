// Writes the measures of data/seed/track/measures.json (the v1 baseline of 2026-12-14) as the measure records of one climber:
// climbers/{uid}/measures/{date} (concept/04-track/measure.md, Seed baseline). Usage: node scripts/seed-measures.mjs <email> [--overwrite]
// With FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST set it writes to the emulators. Otherwise it writes to the real
// project of .firebaserc, with the application default credentials; that run needs the approval of the user.
// A second run changes nothing. A measure of a date that differs from the seed data is refused, unless --overwrite is given.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const fail = (msg) => { console.error(`seed-measures: ${msg}`); process.exit(1); };
const args = process.argv.slice(2);
const overwrite = args.includes("--overwrite");
const [email] = args.filter((a) => a !== "--overwrite");
if (!email) fail("usage: node scripts/seed-measures.mjs <email> [--overwrite]");

const data = new URL("../../data/", import.meta.url).pathname;
let plan, catalog, records;
try {
  plan = JSON.parse(readFileSync(`${data}maintained/plan.json`, "utf8"));
  catalog = JSON.parse(readFileSync(`${data}catalog/fitness-catalog.json`, "utf8"));
  records = JSON.parse(readFileSync(`${data}seed/track/measures.json`, "utf8"));
} catch (e) {
  fail(`cannot read the data: ${e.message}`);
}
if (!Array.isArray(records) || records.length === 0) fail("data/seed/track/measures.json holds no list of measures");
// The unit of a ladder result must be the unit of the exercise of its step in the Catalog; an own measure has the unit of its test value.
for (const m of records) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date ?? "")) fail(`a measure has no date: ${JSON.stringify(m).slice(0, 60)}`);
  for (const r of m.results ?? []) {
    const ex = r.step === null ? undefined : catalog.exercises.find((e) => e.id === r.step);
    const unit = r.step === null ? plan.program?.test_values?.find((t) => t.id === r.id)?.unit : [].concat(ex?.unit ?? [])[0];
    if (unit !== r.unit) fail(`${m.date} ${r.id}: the unit ${r.unit} is not ${unit} of ${r.step ?? "its test value"}`);
  }
}

const hosts = [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST].filter(Boolean);
if (hosts.length === 1) fail("set both FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST, or neither; nothing written");
const emulator = hosts.length === 2;
let projectId = "demo-climbing-inc";
if (!emulator) {
  projectId = JSON.parse(readFileSync(new URL("../.firebaserc", import.meta.url), "utf8")).projects?.default;
  if (!projectId) fail(".firebaserc has no default project");
}
const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });

try {
  const user = await getAuth(app).getUserByEmail(email);
  const db = getFirestore(app);
  const where = emulator ? "the emulator" : `project ${projectId}`;
  const ref = (m) => db.doc(`climbers/${user.uid}/measures/${m.date}`);
  const snaps = await db.getAll(...records.map(ref));
  const todo = records.filter((m, i) => !(snaps[i].exists && isDeepStrictEqual(snaps[i].data(), m)));
  const differ = todo.filter((m) => snaps[records.indexOf(m)].exists).map((m) => m.date);
  if (differ.length && !overwrite) fail(`these measures exist and differ from the seed data, nothing written (use --overwrite): ${differ.join(", ")}`);
  if (!todo.length) console.log(`The ${records.length} seed measure(s) are already in climbers/${user.uid}/measures for ${email} in ${where}: nothing written.`);
  else {
    const batch = db.batch();
    todo.forEach((m) => batch.set(ref(m), m));
    await batch.commit();
    console.log(`Wrote ${todo.length} measure(s) to climbers/${user.uid}/measures for ${email} in ${where}.`);
  }
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
