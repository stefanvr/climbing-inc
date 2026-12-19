// Read-only: compare the live Basecamp record and the deployed Firestore rules with the repository.
// Run: nix develop /etc/nixos#firebase -c npm run live-data -- <email>
// Needs the application default credentials (gcloud auth application-default login). Never writes.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getSecurityRules } from "firebase-admin/security-rules";

const email = process.argv[2];
if (!email) {
  console.error("usage: npm run live-data -- <email>");
  process.exit(2);
}
const project = JSON.parse(readFileSync(".firebaserc", "utf8")).projects?.default;
initializeApp({ credential: applicationDefault(), projectId: project });

let failed = 0;
const report = (name, ok) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const uid = (await getAuth().getUserByEmail(email)).uid;
const snap = await getFirestore().doc(`climbers/${uid}`).get();
const file = JSON.parse(readFileSync("../data/basecamp/basecamp.json", "utf8"));
report("W8 the climber record exists", snap.exists);
report("W9 the record equals data/basecamp/basecamp.json", snap.exists && isDeepStrictEqual(snap.data(), file));

const ruleset = await getSecurityRules().getFirestoreRuleset();
const local = readFileSync("firestore.rules", "utf8");
report("W10 the deployed rules equal app/firestore.rules", ruleset.source[0].content.trim() === local.trim());

const count = (await getFirestore().collection("climbers").listDocuments()).length;
console.log(`climber records: ${count}`);
process.exit(failed ? 1 : 0);
