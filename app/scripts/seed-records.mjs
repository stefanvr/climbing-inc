// The shared load of the Import seed scripts (seed-routes.mjs, seed-sessions.mjs), the pattern of seed-measures.mjs: writes the
// records of a seed file in data/seed/track as the documents of one climber, climbers/{uid}/<collection>/{key}.
// With FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST set it writes to the emulators. Otherwise it writes to the real project of
// .firebaserc, with the application default credentials; that run needs the approval of the user.
// A second run changes nothing. A record that exists and differs from the seed data is refused, unless --overwrite is given.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

// spec: { script, collection, file or files (a list of files, loaded together) or records(dir) (the list that the script computes from the folder), keyOf(record), label }
export async function loadSeed(spec) {
  const fail = (msg) => { console.error(`${spec.script}: ${msg}`); process.exit(1); };
  const args = process.argv.slice(2);
  const overwrite = args.includes("--overwrite");
  const at = args.indexOf("--dir"); // the folder of the seed files; a check points it at fixture files
  const dir = at >= 0 ? resolve(args[at + 1] ?? "") : fileURLToPath(new URL("../../data/seed/track", import.meta.url));
  const [email] = args.filter((a, i) => a !== "--overwrite" && a !== "--dir" && !(at >= 0 && i === at + 1));
  if (!email) fail(`usage: node scripts/${spec.script}.mjs <email> [--overwrite]`);

  const files = spec.records ? [] : spec.files ?? [spec.file];
  let records = [];
  if (spec.records) {
    try {
      records = await spec.records(dir);
    } catch (e) {
      fail(`cannot build the records: ${e.message}`);
    }
  }
  for (const file of files) {
    let list;
    try {
      list = JSON.parse(readFileSync(join(dir, file), "utf8"));
    } catch (e) {
      fail(`cannot read the data: ${e.message}`);
    }
    if (!Array.isArray(list)) fail(`data/seed/track/${file} holds no list of ${spec.label}`);
    records = records.concat(list);
  }
  if (records.length === 0) fail(`${files.length ? files.map((f) => `data/seed/track/${f}`).join(" and ") : "the seed"} hold no ${spec.label}`);
  // A key that is in two records stops the load before anything is written.
  const seen = new Set();
  for (const r of records) {
    const key = spec.keyOf(r);
    if (seen.has(key)) fail(`the key ${key} is in more than one record of ${files.join(" and ") || "the seed"}, nothing written`);
    seen.add(key);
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
    const ref = (r) => db.doc(`climbers/${user.uid}/${spec.collection}/${spec.keyOf(r)}`);
    const snaps = [];
    for (let i = 0; i < records.length; i += 300) snaps.push(...(await db.getAll(...records.slice(i, i + 300).map(ref))));
    const todo = records.filter((r, i) => !(snaps[i].exists && isDeepStrictEqual(snaps[i].data(), r)));
    const differ = todo.filter((r) => snaps[records.indexOf(r)].exists).map(spec.keyOf);
    if (differ.length && !overwrite) fail(`${differ.length} ${spec.label} exist and differ from the seed data, nothing written (use --overwrite): ${differ.slice(0, 10).join(", ")}${differ.length > 10 ? ", ..." : ""}`);
    if (!todo.length) console.log(`The ${records.length} seed ${spec.label} are already in climbers/${user.uid}/${spec.collection} for ${email} in ${where}: nothing written.`);
    else {
      for (let i = 0; i < todo.length; i += 400) {
        const batch = db.batch();
        todo.slice(i, i + 400).forEach((r) => batch.set(ref(r), r));
        await batch.commit();
      }
      console.log(`Wrote ${todo.length} of ${records.length} ${spec.label} to climbers/${user.uid}/${spec.collection} for ${email} in ${where}.`);
    }
  } catch (e) {
    fail(`${e.code ?? "error"}: ${e.message}`);
  }
}
