// R8 (two devices), R14 and the read by date (scenarios/track/routes.md): the Firestore store of the logged
// routes, src/route-log-store.ts, against the Firestore emulator with the security rules. The store module is bundled with
// vite (firebase stays external, so that the store and the test share one SDK). The offline case (R11) is in
// route-log.check.mjs, in a browser. Dates are in the past of any later day.
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { firestoreHost } from "../scripts/emulator-ports.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "route-log-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "s"), emptyOutDir: true, minify: false, lib: { entry: SRC + "route-log-store.ts", formats: ["es"], fileName: "s" }, rollupOptions: { external: [/^firebase/] } } });
const Store = await import(pathToFileURL(join(out, "s", "s.js")).href);
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "m"), emptyOutDir: true, minify: false, lib: { entry: SRC + "route-log.ts", formats: ["es"], fileName: "m" } } });
const M = await import(pathToFileURL(join(out, "m", "m.js")).href);

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? firestoreHost).split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
await env.withSecurityRulesDisabled(async (ctx) => {
  const w = ctx.firestore();
  await setDoc(doc(w, "climbers/alice/gymRouteLists/nl-ivy-climbing-sittard"), { source: "8a.nu", gym: "nl-ivy-climbing-sittard", extracted_at: "2026-12-10T10:00:00Z", gym_routes: [{ wall: "Sharma" }, { wall: " 20m " }, { wall: "Dak" }, { wall: "Sharma" }, { wall: null }, { wall: "" }, { wall: "1450" }] });
  await setDoc(doc(w, "climbers/alice/gymRouteLists/nl-apex-boulders-groningen"), { source: "8a.nu", gym: "nl-apex-boulders-groningen", extracted_at: "2026-12-10T10:00:00Z", gym_routes: [{ wall: null }] });
});
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const GYM = { slug: "nl-ivy-climbing-sittard", name: "IVY Climbing" };
const form = { ...M.emptyRouteForm(), num: "6", letter: "a", result: "flash" };
const D = "2026-12-14";
const db = env.authenticatedContext("alice").firestore();
const store = () => Store.routeStore(db, "alice");
const add = (s, date = D, hint = 1) => s.add(date, hint, (id) => M.newRoute(form, date, id, GYM));

await test("R8", "three devices add a route to the same date at the same time: three different ids, three routes, none overwritten", async () => {
  const devices = [store(), store(), store()];
  const rs = await Promise.all(devices.map((s) => add(s)));
  eq(rs.map((r) => r.id).sort(), [1, 2, 3].map((n) => `${D}-app-${n}`), "ids");
  const read = await store().read(D);
  eq(read.length, 3, "three stored");
});
await test("R8", "a stale hint takes the next free number; a number that was deleted below the highest is not reused", async () => {
  const s = store();
  eq((await add(s, D, 1)).id, `${D}-app-4`, "next free");
  await s.remove(D, `${D}-app-2`);
  eq((await add(s, D, 5)).id, `${D}-app-5`, "hint above the gap");
  eq((await s.read(D)).map((r) => r.id).sort(M.byNumber), [1, 3, 4, 5].map((n) => `${D}-app-${n}`), "after the delete");
});
await test("R10", "the read is a query on the date: it gives the routes of that date only, from the server", async () => {
  await add(store(), "2026-12-13");
  eq((await store().read("2026-12-13")).map((r) => r.id), ["2026-12-13-app-1"], "13 Dec");
  eq((await store().read("2026-12-12")).length, 0, "none");
});
await test("R12", "a change replaces the stored record with the applied change; a change of a deleted route rejects with route-gone and writes nothing", async () => {
  const s = store();
  const r = await s.change(D, `${D}-app-1`, (old) => M.applyChanges(old, { result: "attempt", tries: 3 }, `${D}-app-1`, D));
  eq([r.result, r.tries, r.gym_slug], ["attempt", 3, GYM.slug], "returned");
  eq((await getDoc(doc(db, `climbers/alice/routes/${D}-app-1`))).data().tries, 3, "stored");
  let err = null;
  await s.change(D, `${D}-app-2`, (old) => M.applyChanges(old, { tries: 2 }, `${D}-app-2`, D)).catch((e) => { err = e; });
  eq(err?.code, "route-gone", "code");
  eq((await getDoc(doc(db, `climbers/alice/routes/${D}-app-2`))).exists(), false, "nothing written");
});
await test("R14", "a delete removes the document; a delete of a missing route is no error", async () => {
  const s = store();
  await s.remove(D, `${D}-app-3`);
  eq((await getDoc(doc(db, `climbers/alice/routes/${D}-app-3`))).exists(), false, "gone");
  await s.remove(D, `${D}-app-3`);
});
await test("R4", "the walls of a gym are the walls of its gym route list: each once, trimmed, in name order; none without a list or without a wall", async () => {
  eq(await store().walls("nl-ivy-climbing-sittard"), ["20m", "1450", "Dak", "Sharma"], "walls");
  eq(await store().walls("nl-apex-boulders-groningen"), [], "a list without a wall");
  eq(await store().walls("nl-no-list"), [], "no list");
});
await test("R21", "the gyms of the stored routes: each slug once; a good add adds its gym", async () => {
  const s = store();
  eq(await s.gyms(), [GYM.slug], "gyms");
  await s.add(D, 1, (id) => M.newRoute(form, D, id, { slug: "nl-apex-boulders-groningen", name: "Apex" }));
  eq((await s.gyms()).sort(), ["nl-apex-boulders-groningen", GYM.slug], "after an add");
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
