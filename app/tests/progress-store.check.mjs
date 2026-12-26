// AN39 (scenarios/analyse.md): the Firestore store of Progress, src/progress-store.ts, against the Firestore emulator with the security
// rules. It reads the plan record and the day records of the dates asked, from the server, and writes nothing. The store module is bundled
// with vite (firebase stays external, so that the store and the test share one SDK).
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { MEASURES, day, plan } from "./lib/progress-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "progress-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "progress-store.ts", formats: ["es"], fileName: "s" }, rollupOptions: { external: [/^firebase/] } } });
const Store = await import(pathToFileURL(join(out, "s", "s.js")).href);

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const w = ctx.firestore();
  await setDoc(doc(w, "plans/alice"), plan());
  await setDoc(doc(w, "climbers/alice/days/2026-12-24"), day("2026-12-24", ["habit:habit-b"]));
  await setDoc(doc(w, "climbers/alice/days/2026-12-25"), day("2026-12-25", ["exercise:set-a:ex-b"]));
  await setDoc(doc(w, "climbers/bob/days/2026-12-25"), day("2026-12-25", ["habit:habit-h"]));
  for (const m of MEASURES) await setDoc(doc(w, `climbers/alice/measures/${m.date}`), m);
  await setDoc(doc(w, "climbers/bob/measures/2026-11-30"), { date: "2026-11-30", note: "bob", results: [] });
});
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const alice = env.authenticatedContext("alice").firestore();
await test("AN39", "the store reads the plan record and the day records of the dates asked, a missing day as null, and no record of another climber", async () => {
  const s = Store.progressStore(alice, "alice");
  eq(await s.plan(), plan(), "the plan record");
  eq(await s.days(["2026-12-23", "2026-12-24", "2026-12-25"]), [null, day("2026-12-24", ["habit:habit-b"]), day("2026-12-25", ["exercise:set-a:ex-b"])], "the days");
  const bob = Store.progressStore(env.authenticatedContext("bob").firestore(), "bob");
  eq(await bob.plan(), null, "bob has no plan record");
  eq(await bob.days(["2026-12-25"]), [day("2026-12-25", ["habit:habit-h"])], "bob reads his own day");
});
await test("AN39", "a long period is one range read: a year of dates gives the days that exist, a missing day as null, and a day outside the dates asked stays out", async () => {
  const s = Store.progressStore(alice, "alice");
  const dates = []; for (let d = new Date(Date.UTC(2026, 0, 1)); d <= new Date(Date.UTC(2026, 11, 24)); d.setUTCDate(d.getUTCDate() + 1)) dates.push(d.toISOString().slice(0, 10));
  const got = await s.days(dates);
  eq([got.length, got.filter((x) => x !== null).length, got.at(-1)], [dates.length, 1, day("2026-12-24", ["habit:habit-b"])], "the year up to 24 Dec: only that day exists, and 25 Dec is outside");
  eq(await s.days([]), [], "no dates, no read");
});
await test("AN52", "the store reads the measures of a range from the first to the last date, both included, with no record of another climber; an open end reads up to or from the date", async () => {
  const s = Store.progressStore(alice, "alice");
  const dates = async (from, to) => (await s.measures(from, to)).map((m) => m.date);
  eq(await dates("2026-11-02", "2026-11-30"), ["2026-11-02", "2026-11-30"], "both ends count");
  eq(await dates("2026-11-03", "2026-11-29"), [], "nothing inside");
  eq(await dates(null, "2026-11-02"), ["2026-10-05", "2026-11-02"], "no first date");
  eq(await dates("2026-11-30", null), ["2026-11-30", "2026-12-14"], "no last date");
  eq(await dates(null, null), MEASURES.map((m) => m.date), "all time");
  eq((await s.measures("2026-11-30", "2026-11-30"))[0].note, "", "alice's measure, not bob's");
});
await test("AN39", "the store has no write call, and the reads need no change of the security rules: the owner reads, another user does not", async () => {
  eq(Object.keys(Store.progressStore(alice, "alice")).sort(), ["days", "measures", "plan"], "only reads");
  const bob = env.authenticatedContext("bob").firestore();
  await assertFails(getDoc(doc(bob, "climbers/alice/days/2026-12-25")));
  await assertFails(getDoc(doc(bob, "plans/alice")));
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
