// Read-only: compares what the seed scripts would write for one climber with the database (the emulators, or the real project when no emulator host is set).
// Usage: node scripts/compare-live.mjs <email>(from app/)
// For each area (basecamp, plan, days, measures, sessions, routes, notes, gym route lists) it prints the number of documents in the repository and in the
// database, the ids only in the repository, the ids only in the database and the ids whose documents differ (with the fields that differ).
// It never writes: it only reads documents. Exit code 0: no difference in the seeded areas. 1: a difference. Gym route lists are not seeded
// (the climber builds them in the app), so the area lists what the database holds and counts for no difference.
// The run against the real project needs the approval of the user (scripts/climber-db.mjs).
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { buildNotes } from "./notes-seed.mjs";
import { connect } from "./climber-db.mjs";

const email = process.argv[2];
if (!email) {
  console.error("compare-live: usage: node scripts/compare-live.mjs <email>");
  process.exit(1);
}
const { db, uid, where, fail } = await connect("compare-live", email);

const root = new URL("../../data/", import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(`${root}${p}`, "utf8"));
const list = (key, ...files) => files.flatMap((f) => json(`seed/track/${f}`)).map((r) => [key(r), r]);

// The areas, in the order of the output. `repo`: the documents that the seed script writes, [id, data]. `path`: the collection of the climber in the database; `doc`: the one record.
const areas = [
  { name: "basecamp", doc: `climbers/${uid}`, repo: async () => [[uid, json("maintained/basecamp.json")]] }, // seed-basecamp.mjs
  { name: "plan", doc: `plans/${uid}`, repo: async () => [[uid, json("maintained/plan.json")]] }, // seed-plan.mjs
  { name: "days", path: `climbers/${uid}/days`, repo: async () => list((d) => d.date, "days.json") }, // seed-days.mjs
  { name: "measures", path: `climbers/${uid}/measures`, repo: async () => list((m) => m.date, "measures.json") }, // seed-measures.mjs
  { name: "sessions", path: `climbers/${uid}/sessions`, repo: async () => list((s) => s.date, "sessions.json") }, // seed-sessions.mjs
  { name: "routes", path: `climbers/${uid}/routes`, repo: async () => list((r) => r.id, "routes-history.json", "routes.json") }, // seed-routes.mjs
  { name: "notes", path: `climbers/${uid}/notes`, repo: async () => (await buildNotes(`${root}seed/track`)).map((n) => [n.id, n]) }, // seed-notes.mjs
  { name: "gym route lists", path: `climbers/${uid}/gymRouteLists`, informational: true, repo: async () => [] }, // not seeded
];

const fields = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !isDeepStrictEqual(a[k], b[k])).sort();
const show = (ids, max = 12) => (ids.length ? `${ids.slice(0, max).join(", ")}${ids.length > max ? `, ... (${ids.length})` : ""}` : "none");
let different = 0;
try {
  console.log(`Compare the seed data of the repository with ${where}, climber ${email} (${uid}). Nothing is written.`);
  for (const a of areas) {
    const repo = new Map(await a.repo());
    let snaps;
    if (a.doc) {
      const one = await db.doc(a.doc).get(); // one record of this climber; the other climbers are not read
      snaps = one.exists ? [one] : [];
    } else snaps = (await db.collection(a.path).get()).docs;
    const base = new Map(snaps.map((snap) => [snap.id, snap.data()]));
    const onlyRepo = [...repo.keys()].filter((k) => !base.has(k)).sort();
    const onlyBase = [...base.keys()].filter((k) => !repo.has(k)).sort();
    const differ = [...repo.keys()].filter((k) => base.has(k) && !isDeepStrictEqual(base.get(k), repo.get(k))).sort();
    const same = onlyRepo.length + onlyBase.length + differ.length === 0;
    console.log(`\n${a.name}: ${repo.size} in the repository, ${base.size} in the database${a.informational ? " (not seeded; for information)" : same ? ": no difference" : ""}`);
    if (!same) {
      console.log(`  only in the repository: ${show(onlyRepo)}`);
      console.log(`  only in the database: ${show(onlyBase)}`);
      console.log(`  differ: ${differ.length ? "" : "none"}`);
      for (const k of differ.slice(0, 12)) console.log(`    ${k}: ${fields(base.get(k), repo.get(k)).join(", ")}`);
      if (differ.length > 12) console.log(`    ... (${differ.length})`);
      if (!a.informational) different++;
    }
  }
  console.log(different ? `\n${different} area(s) differ.` : "\nNo difference in the seeded areas.");
  process.exit(different ? 1 : 0);
} catch (e) {
  fail(`${e.code ?? "error"}: ${e.message}`);
}
