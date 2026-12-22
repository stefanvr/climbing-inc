// Writes data/maintained/plan.json as the record of one climber: plans/{uid} in Cloud Firestore.
// Usage: node scripts/seed-plan.mjs <email> [plan.json]
// With FIRESTORE_EMULATOR_HOST set (and FIREBASE_AUTH_EMULATOR_HOST for the lookup) it writes to the emulators.
// Otherwise it writes to the real project of .firebaserc, with the application default credentials
// (gcloud auth application-default login). It refuses to run when the data check (P8, P9, P20 to P22, P30 to P32 and P39 to P42) fails.
import { readFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { validatePlan } from "./plan-rules.mjs";

const fail = (msg) => { console.error(`seed-plan: ${msg}`); process.exit(1); };
const email = process.argv[2];
if (!email) fail("usage: node scripts/seed-plan.mjs <email> [plan.json]");

const data = new URL("../../data/", import.meta.url).pathname;
const file = process.argv[3] ?? `${data}maintained/plan.json`;
let record, fitness, training;
try {
  record = JSON.parse(readFileSync(file, "utf8"));
  fitness = JSON.parse(readFileSync(`${data}catalog/fitness-catalog.json`, "utf8"));
  training = JSON.parse(readFileSync(`${data}catalog/training-catalog.json`, "utf8"));
} catch (e) {
  fail(`cannot read the data: ${e.message}`);
}
const problems = validatePlan(record, fitness, training);
if (problems.length) fail(`the plan data is invalid, nothing written:\n- ${problems.join("\n- ")}`);

// Both emulator hosts or neither: one alone would look up the account in one place and write in another.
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
  await getFirestore(app).doc(`plans/${user.uid}`).set(record);
  console.log(`Wrote plans/${user.uid} for ${email} in ${emulator ? "the emulator" : `project ${projectId}`}.`);
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
