// Writes the v1 baseline of 2026-12-14 as the measure record of one climber: climbers/{uid}/measures/2026-12-14
// (concept/04-track/measure.md, Seed baseline). Usage: node scripts/seed-measures.mjs <email> [--overwrite]
// With FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST set it writes to the emulators. Otherwise it writes to the real
// project of .firebaserc, with the application default credentials; that run needs the approval of the user.
// A second run changes nothing. A measure of that date that differs from the baseline is refused, unless --overwrite is given.
// The unit of a ladder result is the unit of the exercise of its step in the Catalog; an own measure has the unit of its test value.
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

const DATE = "2026-12-14";
// The steps of dead-hang and slackline-stand are the v1 progression steps of that date (pull-up = dead-hang, balance = slackline-board-standing).
const BASELINE = [
  { id: "push-ups", side: null, value: 13, step: "knee-push-ups" },
  { id: "dead-hang", side: null, value: 22, step: "dead-hang" },
  { id: "slackline-stand", side: "left", value: 5, step: "slackline-board-standing" },
  { id: "slackline-stand", side: "right", value: 10, step: "slackline-board-standing" },
  { id: "weight", side: null, value: 91.6, step: null },
];

const data = new URL("../../data/", import.meta.url).pathname;
let plan, catalog;
try {
  plan = JSON.parse(readFileSync(`${data}plan/plan.json`, "utf8"));
  catalog = JSON.parse(readFileSync(`${data}catalog/fitness-catalog.json`, "utf8"));
} catch (e) {
  fail(`cannot read the data: ${e.message}`);
}
const unitOf = (r) => {
  const ex = r.step === null ? undefined : catalog.exercises.find((e) => e.id === r.step);
  const unit = r.step === null ? plan.program?.test_values?.find((t) => t.id === r.id)?.unit : [].concat(ex?.unit ?? [])[0];
  if (!["reps", "seconds", "kg"].includes(unit)) fail(`no unit for ${r.id}${r.step ? ` on ${r.step}` : ""}`);
  return unit;
};
const record = { date: DATE, note: "", results: BASELINE.map((r) => ({ id: r.id, side: r.side, value: r.value, step: r.step, unit: unitOf(r) })) };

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
  const ref = getFirestore(app).doc(`climbers/${user.uid}/measures/${DATE}`);
  const where = emulator ? "the emulator" : `project ${projectId}`;
  const snap = await ref.get();
  if (snap.exists && isDeepStrictEqual(snap.data(), record)) {
    console.log(`The baseline of ${DATE} is already in climbers/${user.uid}/measures for ${email} in ${where}: nothing written.`);
  } else if (snap.exists && !overwrite) {
    fail(`the measure of ${DATE} exists and differs from the baseline, nothing written (use --overwrite)`);
  } else {
    await ref.set(record);
    console.log(`Wrote the measure of ${DATE} to climbers/${user.uid}/measures for ${email} in ${where}.`);
  }
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
