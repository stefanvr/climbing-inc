// The dev seed: fills the emulators with the data of one dev climber, from data/maintained and data/seed (README.md › Dev seed).
// `npm run dev` runs it at each start, inside `firebase emulators:exec`. It refuses to run unless both emulator hosts are set,
// so it never reaches live Firebase. It reuses the seed scripts, which write to the emulators when the hosts are set.
import { spawnSync } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const UID = "dev-climber"; // fixed, so a browser that kept a sign-in from an earlier start still matches the seeded record.
const EMAIL = "dev-climber@example.com"; // PROVISIONAL: the dev account name is a default of the director.
const fail = (msg) => { console.error(`seed-dev: ${msg}`); process.exit(1); };
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  fail("set both FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST: the dev seed writes to the emulator only; nothing written");
}
const auth = getAuth(initializeApp({ projectId: "demo-climbing-inc" }));
const user = await auth.getUserByEmail(EMAIL).catch(() => auth.createUser({ uid: UID, email: EMAIL, displayName: "Dev Climber", emailVerified: true }));
// The sign-in window of the Auth emulator lists only accounts linked to google.com; link it once, so a second run does not fail.
if (!user.providerData.some((p) => p.providerId === "google.com")) {
  await auth.updateUser(user.uid, { providerToLink: { providerId: "google.com", uid: "dev-climber-google", email: EMAIL, displayName: "Dev Climber" } });
}

const cwd = new URL("..", import.meta.url).pathname;
// The days, measures, routes, sessions and notes use --overwrite so that a run repeats without refusing; the emulators start empty at each `npm run dev`.
for (const [script, ...extra] of [["seed-basecamp"], ["seed-plan"], ["seed-days", "--overwrite"], ["seed-measures", "--overwrite"], ["seed-routes", "--overwrite"], ["seed-sessions", "--overwrite"], ["seed-notes", "--overwrite"]]) {
  const r = spawnSync("node", [`scripts/${script}.mjs`, EMAIL, ...extra], { cwd, stdio: "inherit" });
  if (r.status !== 0) fail(`${script} failed`);
}
