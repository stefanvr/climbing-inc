// Writes data/maintained/basecamp.json as the record of one climber: climbers/{uid} in Cloud Firestore.
// Usage: node scripts/seed-basecamp.mjs <email> [basecamp.json]
// With FIRESTORE_EMULATOR_HOST set (and FIREBASE_AUTH_EMULATOR_HOST for the lookup) it writes to the emulators.
// Otherwise it writes to the real project of .firebaserc, with the application default credentials
// (gcloud auth application-default login). It refuses to run when the data check (B13 to B17) fails.
import { readFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { validateBasecamp } from "./basecamp-rules.mjs";

const fail = (msg) => { console.error(`seed-basecamp: ${msg}`); process.exit(1); };
const email = process.argv[2];
if (!email) fail("usage: node scripts/seed-basecamp.mjs <email> [basecamp.json]");

const data = new URL("../../data/", import.meta.url).pathname;
const file = process.argv[3] ?? `${data}maintained/basecamp.json`;
let record, gyms;
try {
  record = JSON.parse(readFileSync(file, "utf8"));
  gyms = JSON.parse(readFileSync(`${data}catalog/gyms.json`, "utf8"));
} catch (e) {
  fail(`cannot read the data: ${e.message}`);
}
const problems = validateBasecamp(record, gyms);
if (problems.length) fail(`the Basecamp data is invalid, nothing written:\n- ${problems.join("\n- ")}`);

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
  await getFirestore(app).doc(`climbers/${user.uid}`).set(record);
  console.log(`Wrote climbers/${user.uid} for ${email} in ${emulator ? "the emulator" : `project ${projectId}`}.`);
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
