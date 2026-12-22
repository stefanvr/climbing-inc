// AN13 and AN27 (scenarios/analyse.md): the Firestore store of Stats, src/stats-store.ts, against the Firestore emulator with the security
// rules. It reads every logged route of the climber, across all dates, from the server, and writes nothing. The store module is
// bundled with vite (firebase stays external, so that the store and the test share one SDK).
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { PERIOD_PLAN, ROUTES, stored } from "./lib/stats-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "stats-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "stats-store.ts", formats: ["es"], fileName: "s" }, rollupOptions: { external: [/^firebase/] } } });
const Store = await import(pathToFileURL(join(out, "s", "s.js")).href);

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const w = ctx.firestore();
  for (const r of ROUTES) await setDoc(doc(w, `climbers/alice/routes/${r.id}`), r);
  await setDoc(doc(w, "plans/alice"), PERIOD_PLAN);
  await setDoc(doc(w, "climbers/bob/routes/2026-03-05-app-1"), stored("2026-03-05-app-1", { grade: "6c", rope: "lead", result: "flash" }));
});
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const alice = env.authenticatedContext("alice").firestore();
await test("AN13", "the store reads every route of the climber, across all dates, and no route of another climber", async () => {
  const all = await Store.statsStore(alice, "alice").all();
  eq(all.map((x) => x.id).sort(), ROUTES.map((x) => x.id).sort(), "ids of the dates 2026-02, 03 and 04");
  eq(all.find((x) => x.id === "2026-03-09-app-3").data.grade, "6a+", "the data comes with the id");
});
await test("AN13", "the store has no write call, and the read needs no index and no change of the rules: the owner reads the collection, another user does not", async () => {
  eq(Object.keys(Store.statsStore(alice, "alice")).sort(), ["all", "plan"], "only reads");
  const bob = env.authenticatedContext("bob").firestore();
  await assertFails(getDocs(collection(bob, "climbers/alice/routes")));
  eq((await Store.statsStore(bob, "bob").all()).map((x) => x.id), ["2026-03-05-app-1"], "bob reads his own");
});
await test("AN13", "a climber without a route gets an empty list", async () => {
  eq(await Store.statsStore(env.authenticatedContext("carol").firestore(), "carol").all(), [], "none");
});
await test("AN27", "the store reads the plan record of the climber from the server, and gives null when there is none; the owner needs no new rule", async () => {
  eq(await Store.statsStore(alice, "alice").plan(), PERIOD_PLAN, "the plan record");
  eq(await Store.statsStore(env.authenticatedContext("bob").firestore(), "bob").plan(), null, "no plan record");
  await assertFails(getDoc(doc(env.authenticatedContext("bob").firestore(), "plans/alice")));
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
