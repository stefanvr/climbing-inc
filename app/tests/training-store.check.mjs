// N15 (two devices, the read by date, the change), N22 (the merge of an automatic note) and N17 (the delete of a route unlinks the notes) (scenarios/track/training.md):
// the Firestore stores src/training-store.ts and src/route-log-store.ts against the Firestore emulator with the security rules. The store
// modules are bundled with vite (firebase stays external, so that the stores and the test share one SDK). The offline case is in
// training.check.mjs, in a browser. Dates are in the past of any later day.
import { mkdtempSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";

const SRC = new URL("../src/", import.meta.url).pathname;
const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "training-store-"));
symlinkSync(new URL("../node_modules", import.meta.url).pathname, join(out, "node_modules"));
const bundle = async (entry, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, formats: ["es"], fileName: file }, rollupOptions: { external: [/^firebase/] } } });
  return import(pathToFileURL(join(out, file, `${file}.js`)).href);
};
const Notes = await bundle("training-store.ts", "ns");
const Routes = await bundle("route-log-store.ts", "rs");
const M = await bundle("training-notes.ts", "nm");
const RM = await bundle("route-log.ts", "rm");

const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-climbing-inc", firestore: { host, port: Number(port), rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
await env.clearFirestore();
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const D = "2026-12-14";
const db = env.authenticatedContext("alice").firestore();
const notes = () => Notes.noteStore(db, "alice");
const routes = () => Routes.routeStore(db, "alice");
const CREATED = "2026-12-14T10:00:00.000Z";
const form = (over = {}) => ({ ...M.emptyNoteForm(), tags: ["TEST-001"], text: "Note text A", ...over });
const add = (s, date = D, hint = 1, over = {}) => s.add(date, hint, (id) => M.newNote(form(over), date, id, CREATED, []));
const stored = async (id) => { const s = await getDoc(doc(db, `climbers/alice/notes/${id}`)); return s.exists() ? s.data() : null; };
const seedNote = (id, over = {}) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `climbers/alice/notes/${id}`), { ...M.newNote(form(), id.slice(0, 10), id, CREATED, []), ...over }));
const seedRoute = (id) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `climbers/alice/routes/${id}`), { ...RM.newRoute({ ...RM.emptyRouteForm(), num: "6", letter: "a" }, id.slice(0, 10), id, { slug: "g", name: "G" }) }));
const route = async (id) => (await getDoc(doc(db, `climbers/alice/routes/${id}`))).exists();

await test("N15", "three devices add a note to the same date at the same time: three different ids, three notes, none overwritten", async () => {
  const devices = [notes(), notes(), notes()];
  const rs = await Promise.all(devices.map((s) => add(s)));
  eq(rs.map((r) => r.id).sort(), [1, 2, 3].map((n) => `${D}-app-${n}`), "ids");
  eq((await notes().read(D)).length, 3, "three stored");
});
await test("N15", "a stale hint takes the next free number; a number that was deleted below the highest is not reused", async () => {
  const s = notes();
  eq((await add(s, D, 1)).id, `${D}-app-4`, "next free");
  await s.remove(D, `${D}-app-2`);
  eq((await add(s, D, 5)).id, `${D}-app-5`, "hint above the gap");
  eq((await s.read(D)).map((r) => r.id).sort(), [1, 3, 4, 5].map((n) => `${D}-app-${n}`), "after the delete");
});
await test("N15", "the read is a query on the date: it gives the notes of that date only, with the nine keys", async () => {
  await add(notes(), "2026-12-13");
  const rows = await notes().read("2026-12-13");
  eq(rows.map((r) => r.id), ["2026-12-13-app-1"], "13 Dec");
  eq(Object.keys(rows[0].data).sort(), [...M.NOTE_KEYS].sort(), "the nine keys");
  eq((await notes().read("2026-12-12")).length, 0, "none");
});
await test("N15", "a change keeps created and every field it did not change; a change of a deleted note rejects with note-gone and writes nothing", async () => {
  const s = notes();
  const before = await stored(`${D}-app-1`);
  const r = await s.change(D, `${D}-app-1`, (old) => M.applyChanges(old, { text: "New", chips: ["warmup"] }, `${D}-app-1`, D));
  eq([r.text, r.chips, r.created, r.tags], ["New", ["warmup"], CREATED, before.tags], "returned");
  eq((await stored(`${D}-app-1`)).text, "New", "stored");
  let err = null;
  await s.change(D, `${D}-app-2`, (old) => M.applyChanges(old, { text: "x" }, `${D}-app-2`, D)).catch((e) => { err = e; });
  eq(err?.code, "note-gone", "code");
  eq(await stored(`${D}-app-2`), null, "nothing written");
});
await test("N7", "a delete removes the document; a delete of a missing note is no error", async () => {
  const s = notes();
  await s.remove(D, `${D}-app-3`);
  eq(await stored(`${D}-app-3`), null, "gone");
  await s.remove(D, `${D}-app-3`);
});

const E = "2026-12-15", O = "2026-12-16";
const A = `${E}-app-1`, B = `${E}-app-2`;
await test("N22", "a merge writes a new automatic note, or the merged record of the stored one; two devices that merge at the same time lose no route; the rules accept both", async () => {
  const D2 = "2026-12-12", id = `${D2}-auto-TEST-003`;
  const a = { skill: "TEST-003", tags: ["TEST-003", "TEST-103"], routes: [`${D2}-8a1`], chips: ["warmup"] };
  const b = { skill: "TEST-003", tags: ["TEST-003", "TEST-104"], routes: [`${D2}-8a2`], chips: ["ex"] };
  const ORDER = ["TEST-001", "TEST-002", "TEST-003", "TEST-101", "TEST-102", "TEST-103", "TEST-104", "TEST-105"];
  const first = await notes().merge(D2, id, (old) => M.mergeAuto(old, a, D2, CREATED, ORDER));
  eq([first.id, first.origin, first.text, first.routes], [id, "auto", "", [`${D2}-8a1`]], "created");
  await setDoc(doc(db, `climbers/alice/notes/${id}`), { ...(await stored(id)), text: "My text" });
  await Promise.all([notes().merge(D2, id, (old) => M.mergeAuto(old, b, D2, "2026-12-14T11:00:00.000Z", ORDER)), notes().merge(D2, id, (old) => M.mergeAuto(old, a, D2, CREATED, ORDER))]);
  const now = await stored(id);
  eq([now.text, now.created, now.tags, now.routes, now.chips], ["My text", CREATED, ["TEST-003", "TEST-103", "TEST-104"], [`${D2}-8a1`, `${D2}-8a2`], ["warmup", "ex"]], "merged");
  await notes().remove(D2, id);
  const again = await notes().merge(D2, id, (old) => M.mergeAuto(old, b, D2, CREATED, ORDER));
  eq([again.routes, again.chips], [[`${D2}-8a2`], ["ex"]], "a note after a delete is new");
});
await test("N17", "the delete of a route takes it out of the notes that link it; a note with no route and no text goes; a note of another date stays", async () => {
  await seedRoute(A); await seedRoute(B);
  await seedNote(`${E}-app-1`, { routes: [A, B], text: "both" });
  await seedNote(`${E}-app-2`, { routes: [A, B], text: "" });
  await seedNote(`${E}-app-3`, { routes: [A], text: "" });
  await seedNote(`${E}-app-4`, { routes: [B], text: "other" });
  await seedNote(`${O}-app-1`, { date: O, id: `${O}-app-1`, routes: [A], text: "" });
  await routes().remove(E, A);
  eq(await route(A), false, "the route is gone");
  eq((await stored(`${E}-app-1`)).routes, [B], "first note");
  eq((await stored(`${E}-app-2`)).routes, [B], "second note");
  eq(await stored(`${E}-app-3`), null, "the note with no route and no text goes");
  eq((await stored(`${E}-app-4`)).routes, [B], "a note that does not link it");
  eq((await stored(`${O}-app-1`)).routes, [A], "the note of another date");
  eq((await stored(`${E}-app-1`)).created, CREATED, "created stays");
  await routes().remove(E, B);
  eq((await stored(`${E}-app-1`)).routes, [], "a note with a text stays with no route");
  eq(await stored(`${E}-app-2`), null, "a note with no text goes");
  eq((await stored(`${E}-app-4`)).routes, [], "a note with a text stays with no route");
});
await test("N17", "a note that the app cannot write back (no created, a text over the limit) keeps the dead route id and the route is still deleted; a delete of a route with no note works", async () => {
  const F = "2026-12-17";
  await seedRoute(`${F}-app-1`); await seedRoute(`${F}-app-2`);
  await seedNote(`${F}-app-1`, { routes: [`${F}-app-1`, `${F}-app-2`], text: "a".repeat(5000) });
  await seedNote(`${F}-app-3`, { routes: [`${F}-app-1`], text: "b".repeat(5001) }); // out of the limit: the rules would refuse it
  const lacking = M.newNote(form(), F, `${F}-app-2`, CREATED, []);
  lacking.routes = [`${F}-app-1`]; delete lacking.created;
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `climbers/alice/notes/${F}-app-2`), lacking));
  await routes().remove(F, `${F}-app-1`);
  eq(await route(`${F}-app-1`), false, "the route is gone");
  eq((await stored(`${F}-app-1`)).routes, [`${F}-app-2`], "a note that fits is written back");
  eq((await stored(`${F}-app-2`)).routes, [`${F}-app-1`], "a note without created stays as it is");
  eq((await stored(`${F}-app-3`)).routes, [`${F}-app-1`], "a note over the limit stays as it is");
  await routes().remove(F, `${F}-app-2`);
  eq(await route(`${F}-app-2`), false, "a route that no note links");
});
await env.cleanup();
console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
