// Deletes all data of one climber: the record climbers/{uid}, every collection below it (days, sessions, routes, notes, measures, gymRouteLists and
// any other that it finds, also below a document) and the plan record plans/{uid}. Usage:
//   node scripts/clean-live.mjs <email> [--backup-dir <folder>] [--yes]
// Without --yes it prints what it would delete (the number of documents of each collection) and deletes nothing.
// With --yes it first writes a full backup, one JSON file for each collection plus climber.json, plan.json and manifest.json, to the folder
// (default ~/climbing-inc-backups/<UTC time>/, outside the repository), reads the files back and compares their counts with the counts that it
// read; only then it deletes. When the backup fails or does not match, it deletes nothing.
// A value of a document is saved in a form that a restore can read back: a timestamp is {"__timestamp": "<ISO time>"}, a geo point
// {"__geopoint": [lat, lng]}, a document reference {"__ref": "<path>"}, bytes {"__bytes": "<base64>"}. Each document is {"_id": ..., "_path": ..., ...fields}.
// Emulators or the real project: scripts/climber-db.mjs. A run against the real project needs the approval of the user.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { DocumentReference, GeoPoint, Timestamp } from "firebase-admin/firestore";
import { connect } from "./climber-db.mjs";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const at = args.indexOf("--backup-dir");
const dirArg = at >= 0 ? args[at + 1] : undefined;
const email = args.find((a, i) => a !== "--yes" && a !== "--backup-dir" && !(at >= 0 && i === at + 1));
if (!email || (at >= 0 && !dirArg)) {
  console.error("clean-live: usage: node scripts/clean-live.mjs <email> [--backup-dir <folder>] [--yes]");
  process.exit(1);
}
const { db, uid, where, fail } = await connect("clean-live", email);

// A value of a document in a JSON form that keeps its type.
const encode = (v) => {
  if (v instanceof Timestamp) return { __timestamp: v.toDate().toISOString() };
  if (v instanceof GeoPoint) return { __geopoint: [v.latitude, v.longitude] };
  if (v instanceof DocumentReference) return { __ref: v.path };
  if (v instanceof Uint8Array || Buffer.isBuffer(v)) return { __bytes: Buffer.from(v).toString("base64") };
  if (Array.isArray(v)) return v.map(encode);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]));
  return v;
};

// Every document below a collection reference, also below a document that has no data itself (listDocuments finds those too).
// `files` maps the name of a collection path (a "/" becomes "__") to its documents; a collection that holds no document has no file.
async function walk(col, files) {
  for (const ref of await col.listDocuments()) {
    const snap = await ref.get();
    if (snap.exists) {
      const name = col.path.split("/").slice(2).filter((_, i) => i % 2 === 0).join("__"); // the collection names below the climber, without the ids
      (files.get(name) ?? files.set(name, []).get(name)).push({ _id: ref.id, _path: ref.path, ...encode(snap.data()) });
    }
    for (const sub of await ref.listCollections()) await walk(sub, files);
  }
}

async function read() {
  const files = new Map();
  const climberRef = db.doc(`climbers/${uid}`);
  const planRef = db.doc(`plans/${uid}`);
  const [climber, plan] = await Promise.all([climberRef.get(), planRef.get()]);
  for (const sub of await climberRef.listCollections()) await walk(sub, files);
  const record = (snap) => (snap.exists ? { _id: snap.id, _path: snap.ref.path, ...encode(snap.data()) } : null);
  return { climber: record(climber), plan: record(plan), files, refs: { climberRef, planRef } };
}
const counts = (r) => ({ climber: r.climber ? 1 : 0, plan: r.plan ? 1 : 0, ...Object.fromEntries([...r.files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, v.length])) });
const total = (c) => Object.values(c).reduce((a, b) => a + b, 0);

try {
  const found = await read();
  const c = counts(found);
  console.log(`${where}: climber ${email} (${uid}) holds ${total(c)} documents:`);
  for (const [k, n] of Object.entries(c)) console.log(`  ${k}: ${n}`);
  const stamp = new Date().toISOString().replace(/\.\d+Z$/, "Z").replace(/:/g, "-");
  const dir = resolve(dirArg ?? join(homedir(), "climbing-inc-backups", stamp));
  if (!yes) {
    console.log(`Dry run: nothing deleted. Run again with --yes to write the backup to ${dir} and then delete.`);
    process.exit(0);
  }
  if (total(c) === 0) { console.log("Nothing to delete."); process.exit(0); }

  // The backup, then its check against the counts that the run read.
  try {
    mkdirSync(dir, { recursive: true });
    const put = (name, value) => writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(value, null, 1)}\n`, { flag: "wx" });
    if (found.climber) put("climber", found.climber);
    if (found.plan) put("plan", found.plan);
    for (const [name, docs] of found.files) put(name, docs);
    put("manifest", { where, email, uid, written: new Date().toISOString(), counts: c });
    const back = {};
    if (found.climber) back.climber = [JSON.parse(readFileSync(join(dir, "climber.json"), "utf8"))].length;
    if (found.plan) back.plan = [JSON.parse(readFileSync(join(dir, "plan.json"), "utf8"))].length;
    for (const name of found.files.keys()) {
      const list = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8"));
      if (list.length !== found.files.get(name).length || new Set(list.map((d) => d._path)).size !== list.length) throw new Error(`${name}.json holds ${list.length} documents, not ${found.files.get(name).length}`);
      back[name] = list.length;
    }
    if (JSON.stringify(Object.entries(back).sort()) !== JSON.stringify(Object.entries(c).sort())) throw new Error(`the backup counts ${JSON.stringify(back)} differ from ${JSON.stringify(c)}`);
  } catch (e) {
    fail(`the backup failed, nothing deleted: ${e.message}`);
  }
  console.log(`Backup written and checked: ${dir}`);

  await db.recursiveDelete(found.refs.climberRef);
  await db.recursiveDelete(found.refs.planRef);
  const left = total(counts(await read()));
  if (left !== 0) fail(`${left} documents are still there after the delete; the backup is in ${dir}`);
  console.log(`Deleted ${total(c)} documents of ${email} in ${where}. None is left. The backup is in ${dir}.`);
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
