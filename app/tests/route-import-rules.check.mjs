// I62 (scenarios/import.md, Day import): the records of the day import pass the security rules of the routes (climbers/{uid}/routes/{id}),
// and a second write of the same ids passes too. Runs against the Firestore emulator. The module src/route-import.ts is bundled with vite.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";

const app = new URL("..", import.meta.url).pathname;
const fx = (n) => JSON.parse(readFileSync(join(app, "tests/fixtures/route-import", n), "utf8"));
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "route-import-rules-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "r"), emptyOutDir: true, minify: false, lib: { entry: join(app, "src/route-import.ts"), formats: ["es"], fileName: "r" } } });
const R = await import(pathToFileURL(join(out, "r", "r.js")).href);

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(join(app, "firestore.rules"), "utf8") } });
await env.clearFirestore();
const alice = env.authenticatedContext("alice").firestore();
const mine = (id) => doc(alice, `climbers/alice/routes/${id}`);
const records = (file) => {
  const rows = R.importRows(R.readDay(JSON.stringify(fx(file))).day, fx("maps.json"), []).filter((r) => r.problem === null);
  return rows.map((r) => R.recordOf(r, { tick: true, rope: r.rope, result: r.result ?? "flash" }));
};
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e.message}`); }
};
const all = [...records("8a-day.json"), ...records("toplogger-day.json")];

await test("I62", "the records of an 8a.nu day, a TopLogger day and a boulder pass the rules, and a second write of the same ids passes", async () => {
  if (!all.some((r) => r.kind === "boulder") || !all.some((r) => r.source === "toplogger") || !all.some((r) => r.source === "8a.nu")) throw new Error("the fixtures lack a kind");
  for (const r of all) await assertSucceeds(setDoc(mine(r.id), r));
  for (const r of all) await assertSucceeds(setDoc(mine(r.id), { ...r, result: "attempt" }));
});
await test("I62", "a record whose gym slug is missing is refused", async () => {
  await assertFails(setDoc(mine("2026-12-22-8a9999"), { ...all[0], id: "2026-12-22-8a9999", gym_slug: null }));
});

await env.cleanup();
process.exit(failed ? 1 : 0);
