// The shared start of the go-live scripts (clean-live.mjs, compare-live.mjs): the same rules as the seed scripts.
// With FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST set it uses the emulators. With one of them set it refuses. With neither it uses the real
// project of .firebaserc, with the application default credentials; a run against the real project needs the approval of the user.
import { readFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export async function connect(script, email) {
  const fail = (msg) => { console.error(`${script}: ${msg}`); process.exit(1); };
  const hosts = [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST].filter(Boolean);
  if (hosts.length === 1) fail("set both FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST, or neither; nothing done");
  const emulator = hosts.length === 2;
  let projectId = "demo-climbing-inc";
  if (!emulator) {
    projectId = JSON.parse(readFileSync(new URL("../.firebaserc", import.meta.url), "utf8")).projects?.default;
    if (!projectId) fail(".firebaserc has no default project");
  }
  const app = initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() });
  try {
    const user = await getAuth(app).getUserByEmail(email);
    return { db: getFirestore(app), uid: user.uid, where: emulator ? "the emulator" : `project ${projectId}`, fail };
  } catch (e) {
    return fail(`${e.code ?? "error"}: ${e.message}`);
  }
}
