// T49 (scenarios/track/today.md): the day store, src/today-store.ts, against the Firestore emulator with the security rules.
// A save of an `added:` key writes nothing when the server holds no such item; only an add creates one. The module is bundled
// with vite (firebase stays external, so that the store and the test share one SDK). Dates are in the past of any later day.
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "today-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "today-store.ts", formats: ["es"], fileName: "s" }, rollupOptions: { external: [/^firebase/] } } });
const Store = await import(pathToFileURL(join(out, "s", "s.js")).href);

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const db = env.authenticatedContext("alice").firestore();
const store = () => Store.dayStore(db, "alice");
const items = async (date) => { const s = await getDoc(doc(db, "climbers/alice/days", date)); return s.exists() ? s.data().items : null; };
const KEY = "added:habit:habit-b";
const item = (over = {}) => ({ done: false, exercise: "exercise-h", values: [], added: 5, ...over });
const tick = (it) => ({ ...(it ?? { done: false, exercise: "exercise-h", values: [] }), done: true });
const rejects = async (p) => { try { await p; } catch (e) { return e; } throw new Error("did not reject"); };

await test("T49", "an add creates the item; a second add keeps the stored item", async () => {
  const s = store();
  eq(await s.add("2026-12-14", KEY, item()), item(), "first");
  eq(await s.add("2026-12-14", KEY, item({ added: 9, done: true })), item(), "second add returns the stored item");
  eq((await items("2026-12-14"))[KEY], item(), "stored");
});
await test("T49", "a save of an added key changes the item that the server holds", async () => {
  await store().save("2026-12-14", KEY, tick);
  eq((await items("2026-12-14"))[KEY], item({ done: true }), "ticked, with its time");
});
await test("T49", "a save of an added key after its remove rejects and writes nothing: the item is not created again", async () => {
  const s = store();
  await s.remove("2026-12-14", KEY);
  const e = await rejects(s.save("2026-12-14", KEY, tick));
  eq(e.code, "not-found", "code");
  eq(Object.keys(await items("2026-12-14")), [], "the item stays removed");
});
await test("T49", "a remove and a tick that follows it in one store: the item stays removed", async () => {
  const s = store();
  await s.add("2026-12-14", KEY, item());
  const [r, t] = await Promise.allSettled([s.remove("2026-12-14", KEY), s.save("2026-12-14", KEY, tick)]);
  eq([r.status, t.status], ["fulfilled", "rejected"], "results");
  eq(Object.keys(await items("2026-12-14")), [], "removed");
});
await test("T49", "a save of an added key on a date without a record writes nothing", async () => {
  await rejects(store().save("2026-12-13", KEY, tick));
  eq(await items("2026-12-13"), null, "no record");
});
await test("T49", "a save of a planned key still creates the item and the record", async () => {
  const r = await store().save("2026-12-12", "habit:habit-b", tick);
  eq(r.done, true, "result");
  eq(Object.keys(await items("2026-12-12")), ["habit:habit-b"], "created");
});

await test("T67", "readRange returns the days from the first date up to and including the last, in date order, for the signed-in climber only", async () => {
  await env.clearFirestore();
  const put = (uid, date) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `climbers/${uid}/days`, date), { date, items: {} }));
  for (const d of ["2026-09-24", "2026-09-25", "2026-10-02", "2026-12-25", "2026-12-26"]) await put("alice", d);
  await put("bob", "2026-11-01");
  const days = await store().readRange("2026-09-25", "2026-12-25");
  eq(days.map((d) => d.date), ["2026-09-25", "2026-10-02", "2026-12-25"], "dates");
  eq(await store().readRange("2027-01-01", "2027-01-31"), [], "none");
});

await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
