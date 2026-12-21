// M6, M8, M9, M13 and M16 through the store (scenarios/track/measure.md): the Firestore store src/measure-store.ts against the Firestore
// emulator with the security rules. The store module is bundled with vite (firebase stays external, so that the store and the test
// share one SDK). The offline case is in measure.check.mjs, in a browser. Dates are in the past of any later day.
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "measure-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
const bundle = async (entry, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, formats: ["es"], fileName: file }, rollupOptions: { external: [/^firebase/] } } });
  return import(pathToFileURL(join(out, file, `${file}.js`)).href);
};
const Store = await bundle("measure-store.ts", "ms");
const M = await bundle("measure.ts", "mm");

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const D = "2026-12-14";
const ORDER = ["push-ups", "dead-hang", "slackline-stand", "grip-strength", "weight"];
const db = env.authenticatedContext("alice").firestore();
const store = () => Store.measureStore(db, "alice");
const res = (id, side, value, step, unit) => ({ id, side, value, step, unit });
const put = (s, date, entries, note = "") => s.save(date, (old) => M.mergeMeasure(old, entries, note, date, ORDER));
const stored = async (date) => { const s = await getDoc(doc(db, `climbers/alice/measures/${date}`)); return s.exists() ? s.data() : null; };

await test("M6", "a save of a date without a measure creates the record with the key {date}; the read by date gives it back", async () => {
  const s = store();
  eq(await s.read(D), null, "no measure yet");
  const rec = await put(s, D, [res("push-ups", null, 13, "knee-push-ups", "reps"), res("weight", null, 91.6, null, "kg")]);
  eq(await stored(D), { date: D, note: "", results: [res("push-ups", null, 13, "knee-push-ups", "reps"), res("weight", null, 91.6, null, "kg")] }, "stored");
  eq(rec, await stored(D), "returned");
  eq(await s.read(D), await stored(D), "read");
});
await test("M8", "a second save replaces the result of the same test value and side and keeps the others", async () => {
  const s = store();
  await put(s, D, [res("push-ups", null, 15, "knee-push-ups", "reps")]);
  eq((await stored(D)).results, [res("push-ups", null, 15, "knee-push-ups", "reps"), res("weight", null, 91.6, null, "kg")], "stored");
});
await test("M9", "two devices that save different sides at the same time keep both: the change applies to the document the transaction reads", async () => {
  const a = store(), b = store();
  await Promise.all([
    put(a, "2026-12-15", [res("slackline-stand", "left", 7, "slackline-board-standing", "seconds")]),
    put(b, "2026-12-15", [res("slackline-stand", "right", 10, "slackline-board-standing", "seconds")]),
  ]);
  eq((await stored("2026-12-15")).results.map((r) => [r.side, r.value]), [["left", 7], ["right", 10]], "both sides");
});
await test("M10", "an empty note keeps the stored note on a save", async () => {
  const s = store();
  await put(s, "2026-12-16", [res("weight", null, 90, null, "kg")], "slept badly");
  await put(s, "2026-12-16", [res("weight", null, 89, null, "kg")], "");
  eq((await stored("2026-12-16")).note, "slept badly", "note");
});
await test("M13", "the list gives the measures of the climber newest first, with the keys of the record, and no measure of another climber", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "climbers/bob/measures/2026-12-20"), { date: "2026-12-20", note: "", results: [] }));
  const rows = await store().list();
  eq(rows.map((r) => r.date), ["2026-12-16", "2026-12-15", "2026-12-14"], "newest first");
  eq(Object.keys(rows[0]).sort(), ["date", "note", "results"], "keys");
});
await test("M12", "a save that the rules refuse rejects and writes nothing", async () => {
  const s = store();
  let err = null;
  await s.save("2026-12-17", () => ({ date: "2026-12-17", note: "", results: [res("weight", null, 90, null, "stone")] })).catch((e) => { err = e; });
  eq(err?.code, "permission-denied", "code");
  eq(await stored("2026-12-17"), null, "nothing written");
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
