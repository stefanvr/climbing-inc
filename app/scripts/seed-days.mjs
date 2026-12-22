// Writes the days of the seed file (data/seed/track/track_daily.json) as the day records of one climber: climbers/{uid}/days/{date}.
// Usage: node scripts/seed-days.mjs <email> [track_daily.json] [--overwrite]
// With FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST set it writes to the emulators. Otherwise it writes to the real
// project of .firebaserc, with the application default credentials. A day that exists is refused, unless --overwrite is given.
// The mapping is in days-map.mjs. The script prints the notes of every value that does not map cleanly.
import { readFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { mapDays } from "./days-map.mjs";

const fail = (msg) => { console.error(`seed-days: ${msg}`); process.exit(1); };
const args = process.argv.slice(2);
const overwrite = args.includes("--overwrite");
const [email, fileArg] = args.filter((a) => a !== "--overwrite");
if (!email) fail("usage: node scripts/seed-days.mjs <email> [track_daily.json] [--overwrite]");

const data = new URL("../../data/", import.meta.url).pathname;
let snapshot, plan, catalog;
try {
  snapshot = JSON.parse(readFileSync(fileArg ?? `${data}seed/track/track_daily.json`, "utf8"));
  plan = JSON.parse(readFileSync(`${data}maintained/plan.json`, "utf8"));
  catalog = JSON.parse(readFileSync(`${data}catalog/fitness-catalog.json`, "utf8"));
} catch (e) {
  fail(`cannot read the data: ${e.message}`);
}
if (!Array.isArray(snapshot.today)) fail("the data has no `today` list");
const { days, notes } = mapDays(snapshot, plan, catalog);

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
  const refs = days.map((d) => db.doc(`climbers/${user.uid}/days/${d.date}`));
  if (!overwrite) {
    const existing = (await db.getAll(...refs)).filter((s) => s.exists).map((s) => s.id);
    if (existing.length) fail(`these days exist, nothing written (use --overwrite): ${existing.join(", ")}`);
  }
  const batch = db.batch();
  days.forEach((d, i) => batch.set(refs[i], d));
  await batch.commit();
  for (const n of notes) console.log(`note: ${n}`);
  console.log(`Wrote ${days.length} days of climbers/${user.uid}/days for ${email} in ${emulator ? "the emulator" : `project ${projectId}`}.`);
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
