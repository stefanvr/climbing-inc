// AN52 (scenarios/analyse.md): the Firestore store of Trends, src/trends-store.ts, against the Firestore emulator with the security
// rules. It reads the plan record and the measures of a range, from the server, and writes nothing. The store module is bundled
// with vite (firebase stays external, so that the store and the test share one SDK).
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { MEASURES, plan } from "./lib/progress-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "trends-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "trends-store.ts", formats: ["es"], fileName: "s" }, rollupOptions: { external: [/^firebase/] } } });
const Store = await import(pathToFileURL(join(out, "s", "s.js")).href);

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const w = ctx.firestore();
  await setDoc(doc(w, "plans/alice"), plan());
  for (const m of MEASURES) await setDoc(doc(w, `climbers/alice/measures/${m.date}`), m);
  await setDoc(doc(w, "climbers/bob/measures/2026-11-30"), { date: "2026-11-30", note: "bob", results: [] });
});
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const alice = env.authenticatedContext("alice").firestore();
await test("AN52", "the store reads the measures of a range from the first to the last date, both included, with no record of another climber; an open end reads up to or from the date", async () => {
  const s = Store.trendsStore(alice, "alice");
  const dates = async (from, to) => (await s.measures(from, to)).map((m) => m.date);
  eq(await dates("2026-11-02", "2026-11-30"), ["2026-11-02", "2026-11-30"], "both ends count");
  eq(await dates("2026-11-03", "2026-11-29"), [], "nothing inside");
  eq(await dates(null, "2026-11-02"), ["2026-10-05", "2026-11-02"], "no first date");
  eq(await dates("2026-11-30", null), ["2026-11-30", "2026-12-14"], "no last date");
  eq(await dates(null, null), MEASURES.map((m) => m.date), "all time");
  eq((await s.measures("2026-11-30", "2026-11-30"))[0].note, "", "alice's measure, not bob's");
});
await test("AN52", "the store reads the plan record, and has no write call; the reads need no change of the security rules: the owner reads, another user does not", async () => {
  eq(await Store.trendsStore(alice, "alice").plan(), plan(), "the plan record");
  eq(Object.keys(Store.trendsStore(alice, "alice")).sort(), ["measures", "plan"], "only reads");
  const bob = env.authenticatedContext("bob").firestore();
  await assertFails(getDoc(doc(bob, "climbers/alice/measures/2026-11-30")));
  await assertFails(getDoc(doc(bob, "plans/alice")));
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
