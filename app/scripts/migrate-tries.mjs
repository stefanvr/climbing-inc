// Removes the field `tries` from the routes of one climber: climbers/{uid}/routes. Usage:
//   node scripts/migrate-tries.mjs <email> [--yes]
// Without --yes it prints the counts and the ids of the records that it would change, and writes nothing (a dry run).
// With --yes it deletes only the field `tries` of those records, in batches, and prints how many it changed. A second run finds nothing.
// No other collection stores this field. Emulators or the real project: scripts/climber-db.mjs.
// A run against the real project needs the approval of the user.
import { FieldValue } from "firebase-admin/firestore";
import { connect } from "./climber-db.mjs";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const email = args.find((a) => a !== "--yes");
if (!email) {
  console.error("migrate-tries: usage: node scripts/migrate-tries.mjs <email> [--yes]");
  process.exit(1);
}
const { db, uid, where } = await connect("migrate-tries", email);

const snap = await db.collection(`climbers/${uid}/routes`).get();
const old = snap.docs.filter((d) => "tries" in d.data());
console.log(`${where}: climber ${email} (${uid})`);
console.log(`  routes: ${snap.size}`);
console.log(`  with tries: ${old.length}`);
for (const d of old) console.log(`    ${d.id}`);
if (old.length === 0) { console.log("Nothing to change."); process.exit(0); }
if (!yes) {
  console.log("Dry run: nothing written. Run again with --yes to delete the field tries of these routes.");
  process.exit(0);
}
for (let i = 0; i < old.length; i += 400) {
  const batch = db.batch();
  for (const d of old.slice(i, i + 400)) batch.update(d.ref, { tries: FieldValue.delete() });
  await batch.commit();
}
console.log(`Changed ${old.length} routes: the field tries is removed.`);
