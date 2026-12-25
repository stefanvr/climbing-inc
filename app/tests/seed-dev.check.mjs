// The dev seed (README.md › Dev seed): `npm run dev` fills the emulators from data/seed, basecamp and plan, and never touches live Firebase.
// Runs against the Auth and Firestore emulators (emulators:exec sets the hosts).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const app = initializeApp({ projectId: "demo-climbing-inc" });
const auth = getAuth(app);
const db = getFirestore(app);
const cwd = new URL("..", import.meta.url).pathname;
const root = new URL("../../", import.meta.url).pathname;
const BOTH = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"];
if (!BOTH.every((k) => process.env[k])) {
  console.error(`seed-dev check refused: set ${BOTH.join(" and ")} (run it through npm test).`);
  process.exit(1);
}
let failed = 0;
const test = async (msg, fn) => {
  try { await fn(); console.log(`PASS ${msg}`); } catch (e) { failed++; console.log(`FAIL ${msg}: ${e.message}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const json = (p) => JSON.parse(readFileSync(`${root}${p}`, "utf8"));

await test("data/seed/track holds the days, the measures and the notes; data/track is gone", () => {
  for (const f of ["days.json", "measures.json", "notes-source.json"]) if (!existsSync(`${root}data/seed/track/${f}`)) throw new Error(`data/seed/track/${f} is missing`);
  if (existsSync(`${root}data/track`)) throw new Error("data/track still exists");
});
await test("npm run dev seeds the emulators from data/seed, and nothing else seeds there", () => {
  const dev = JSON.parse(readFileSync(`${cwd}package.json`, "utf8")).scripts.dev;
  const ports = readFileSync(`${cwd}scripts/ports.mjs`, "utf8"); // npm run dev calls it; it builds the emulator command
  if (dev !== "node scripts/ports.mjs dev" || !ports.includes("emulators:exec") || !ports.includes("demo-climbing-inc") || !/seed-dev\.mjs.*vite/.test(ports)) throw new Error(dev);
});
await test("I34 the dev seed writes basecamp, plan, the days, the measures, the routes, the sessions and the notes of one dev climber", async () => {
  const r = spawnSync("node", ["scripts/seed-dev.mjs"], { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  const user = await auth.getUserByEmail("dev-climber@example.com");
  eq((await db.doc(`climbers/${user.uid}`).get()).data(), json("data/maintained/basecamp.json"), "basecamp");
  eq((await db.doc(`plans/${user.uid}`).get()).data(), json("data/maintained/plan.json"), "plan");
  eq((await db.collection(`climbers/${user.uid}/days`).get()).size, json("data/seed/track/days.json").length, "days");
  eq((await db.collection(`climbers/${user.uid}/measures`).get()).docs.map((d) => d.data()), json("data/seed/track/measures.json"), "measures");
  // Routes: the count, plus a full compare by id.
  const routes = [...json("data/seed/track/routes-history.json"), ...json("data/seed/track/routes.json")];
  const got = new Map((await db.collection(`climbers/${user.uid}/routes`).get()).docs.map((d) => [d.id, d.data()]));
  eq(got.size, routes.length, "routes");
  for (const r of routes) eq(got.get(r.id), r, `route ${r.id}`);
  const sessions = json("data/seed/track/sessions.json");
  const gotS = new Map((await db.collection(`climbers/${user.uid}/sessions`).get()).docs.map((d) => [d.id, d.data()]));
  eq(gotS.size, sessions.length, "sessions");
  for (const s of sessions) eq(gotS.get(s.date), s, `session ${s.date}`);
  const { buildNotes } = await import("../scripts/notes-seed.mjs");
  const notes = await buildNotes(`${root}data/seed/track`);
  const gotN = new Map((await db.collection(`climbers/${user.uid}/notes`).get()).docs.map((d) => [d.id, d.data()]));
  eq(gotN.size, notes.length, "notes");
  for (const n of notes) eq(gotN.get(n.id), n, `note ${n.id}`);
});
await test("the dev account is linked to Google sign-in, so that the emulator sign-in window lists Dev Climber", async () => {
  const user = await auth.getUserByEmail("dev-climber@example.com");
  if (!user.providerData.some((p) => p.providerId === "google.com")) throw new Error(`providers: ${JSON.stringify(user.providerData.map((p) => p.providerId))}`);
  eq(user.displayName, "Dev Climber", "display name");
});
await test("I34 the dev account has the fixed uid dev-climber, so a sign-in kept from an earlier start still reads the record", async () => {
  const user = await auth.getUserByEmail("dev-climber@example.com");
  eq(user.uid, "dev-climber", "uid");
  eq((await db.doc("climbers/dev-climber").get()).data(), json("data/maintained/basecamp.json"), "record at the fixed uid");
});
await test("every file of data/maintained and data/seed/track is loaded by the dev seed (a new file there fails until the seed loads it)", async () => {
  const user = await auth.getUserByEmail("dev-climber@example.com");
  const loaded = {
    "data/maintained/basecamp.json": async () => (await db.doc(`climbers/${user.uid}`).get()).exists,
    "data/maintained/plan.json": async () => (await db.doc(`plans/${user.uid}`).get()).exists,
    "data/seed/track/days.json": async () => (await db.collection(`climbers/${user.uid}/days`).get()).size === json("data/seed/track/days.json").length,
    "data/seed/track/measures.json": async () => (await db.collection(`climbers/${user.uid}/measures`).get()).size === json("data/seed/track/measures.json").length,
    "data/seed/track/routes.json": async () => (await db.collection(`climbers/${user.uid}/routes`).get()).size === json("data/seed/track/routes.json").length + json("data/seed/track/routes-history.json").length,
    "data/seed/track/routes-history.json": async () => json("data/seed/track/routes-history.json").every(Boolean),
    "data/seed/track/sessions.json": async () => (await db.collection(`climbers/${user.uid}/sessions`).get()).size === json("data/seed/track/sessions.json").length,
    "data/seed/track/notes-source.json": async () => (await db.collection(`climbers/${user.uid}/notes`).get()).size === new Set(json("data/seed/track/routes.json").map((r) => r.date)).size,
  };
  const files = ["data/maintained", "data/seed/track"].flatMap((d) => readdirSync(`${root}${d}`).map((f) => `${d}/${f}`));
  const unknown = files.filter((f) => !(f in loaded));
  if (unknown.length) throw new Error(`not loaded by the dev seed: ${unknown.join(", ")}`);
  for (const [f, ok] of Object.entries(loaded)) if (!existsSync(`${root}${f}`) || !(await ok())) throw new Error(`${f} is not loaded`);
});
await test("I34 a second run changes nothing and succeeds", async () => {
  const r = spawnSync("node", ["scripts/seed-dev.mjs"], { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`);
  eq((await auth.listUsers()).users.filter((u) => u.email === "dev-climber@example.com").length, 1, "one account");
});
for (const set of [[], ...BOTH.map((k) => BOTH.filter((o) => o !== k))]) {
  await test(`the dev seed refuses when the emulator hosts set are [${set}] (it never reaches live Firebase)`, () => {
    const env = { ...process.env, GOOGLE_APPLICATION_CREDENTIALS: "/nonexistent", CLOUDSDK_CONFIG: "/nonexistent" };
    for (const k of BOTH) if (!set.includes(k)) delete env[k];
    const r = spawnSync("node", ["scripts/seed-dev.mjs"], { cwd, encoding: "utf8", env });
    if (r.status !== 1 || !r.stderr.includes("emulator")) throw new Error(`exit ${r.status}: ${r.stderr}`);
  });
}
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
