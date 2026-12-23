// Drives N3, N6, N8, N14, N15, N17, N20 and N23 (scenarios/track/training.md): the pure model of the training notes (the form, the limits,
// the stored shape, the order, the change of a record, the unlink of a deleted route, the reading of a malformed record, the order
// of saves and reads), without a browser. The module src/training-notes.ts is bundled with vite. Every date is fixed: no check
// reads the clock.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { trackTraining } from "./lib/track-fixture.mjs";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = async (id, msg, fn) => {
  try { await fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "training-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, "n"), emptyOutDir: true, minify: false, lib: { entry: SRC + "training-notes.ts", formats: ["es"], fileName: "n" } } });
const N = await import(pathToFileURL(join(out, "n", "n.js")).href);
const catalog = trackTraining();
const MANY = Array.from({ length: 16 }, (_, i) => `TEST-9${String(i).padStart(2, "0")}`); // 16 tags of the same shape
const ORDER = [...catalog.skills, ...catalog.drills].map((x) => x.id);

const errors = [];
console.error = (...a) => { errors.push(a.join(" ")); };
const quiet = (fn) => { errors.length = 0; const r = fn(); return [r, errors.slice()]; };
const D = "2026-12-22";
const R1 = `${D}-app-1`, R2 = `${D}-app-2`, R3 = `${D}-app-3`;
const CREATED = "2026-12-22T18:30:12.345Z";
const form = (over = {}) => ({ ...N.emptyNoteForm(), tags: ["TEST-104", "TEST-001"], routes: [R1], chip: "ex", text: " Note text A ", ...over });
const stored = (over = {}) => ({ ...N.newNote(form(), D, `${D}-app-1`, CREATED, [R1, R2], ORDER), ...over });

await test("N1", "the form starts with no tag, no route, no chip and no text; the catalog order sorts the tags, skills first", () => {
  eq(N.emptyNoteForm(), { tags: [], routes: [], chip: null, text: "", editing: null }, "start");
  eq(N.isStartForm(N.emptyNoteForm()), true, "start form");
  eq(N.isStartForm(form()), false, "input");
  eq(N.sortTags(["TEST-104", "TEST-003", "TEST-001", "X-1", "TEST-101"], ORDER), ["TEST-001", "TEST-003", "TEST-101", "TEST-104", "X-1"], "skills, drills, unknown last");
});
await test("N3", "a new record has the nine keys of the note record, the id, trimmed text, sorted tags and the chip as a list", () => {
  const r = N.newNote(form(), D, R1, CREATED, [R1, R2], ORDER);
  eq(r, { id: R1, date: D, text: "Note text A", tags: ["TEST-001", "TEST-104"], routes: [R1], created: CREATED, skill: null, origin: "app", chips: ["ex"] }, "record");
  eq(Object.keys(r).sort(), [...N.NOTE_KEYS].sort(), "the nine keys");
  eq(N.NOTE_KEYS.length, 9, "nine");
  eq(N.newNote(form({ chip: null, text: "", tags: [], routes: [] }), D, R2, CREATED, [], ORDER).chips, [], "no chip is an empty list");
  eq(N.newNote(form({ routes: [R2, R1] }), D, R2, CREATED, [R1, R2], ORDER).routes, [R1, R2], "routes in the order of the route list");
});
await test("N8", "a note needs a text, a tag or a route; the text has 5000 characters, a note 16 tags and 50 routes", () => {
  eq(N.emptyProblem(N.emptyNoteForm()), "Add text, a tag or a route first.", "empty");
  eq(N.emptyProblem({ ...N.emptyNoteForm(), text: "  \n " }), "Add text, a tag or a route first.", "white space is no text");
  for (const f of [{ text: "x" }, { tags: ["TEST-001"] }, { routes: [R1] }]) eq(N.emptyProblem({ ...N.emptyNoteForm(), ...f }), null, JSON.stringify(f));
  eq(N.noteProblems(form({ text: "a".repeat(5000) })), {}, "5000 passes");
  eq(N.noteProblems(form({ text: `  ${"a".repeat(5000)}  ` })), {}, "white space does not count");
  eq(N.noteProblems(form({ text: "a".repeat(5001) })), { text: "The text is too long: 5001 of 5000 characters." }, "5001");
  eq(N.noteProblems(form({ tags: MANY })), {}, "16 tags");
  eq(N.noteProblems(form({ tags: [...MANY, "X-1"] })), { tags: "A note holds at most 16 tags." }, "17 tags");
  eq(N.noteProblems(form({ tags: ["a".repeat(21)] })), { tags: "A tag is no longer than 20 characters." }, "a long tag");
  eq(N.noteProblems(form({ routes: Array.from({ length: 50 }, (_, i) => `r${i}`) })), {}, "50 routes");
  eq(N.noteProblems(form({ routes: Array.from({ length: 51 }, (_, i) => `r${i}`) })), { routes: "A note links at most 50 routes." }, "51 routes");
  eq(N.firstProblem({ routes: "r", text: "t" }), "t", "the first message");
});
await test("N15", "the number of the next note is one more than the highest; the cards are in the order of creation", () => {
  eq(N.nextNumber([]), 1, "none");
  eq(N.nextNumber([`${D}-app-2`, `${D}-app-10`, `${D}-app-9`]), 11, "10 is above 9");
  eq(N.nextNumber([`${D}-auto-TEST-001`]), 1, "an automatic note has no number");
  const items = [
    { id: `${D}-app-10`, data: { ...stored({ id: `${D}-app-10` }), created: "2026-12-22T10:00:00.000Z" } },
    { id: `${D}-app-2`, data: { ...stored({ id: `${D}-app-2` }), created: "2026-12-22T10:00:00.000Z" } },
    { id: `${D}-app-3`, data: { ...stored({ id: `${D}-app-3` }), created: "2026-12-22T09:00:00.000Z" } },
    { id: `${D}-auto-TEST-001`, data: { ...stored({ id: `${D}-auto-TEST-001`, origin: "auto", skill: "TEST-001" }) } },
  ];
  eq(N.readNotes(items).map((n) => n.id), [`${D}-app-3`, `${D}-app-2`, `${D}-app-10`, `${D}-auto-TEST-001`], "created, then the number; notes of origin app and auto");
});
await test("N5", "a change takes only the fields that the climber changed: the id, created, the origin and a text with a trailing space stay", () => {
  const s = stored({ text: "Keep  ", chips: ["warmup", "ex"], junk: 1 });
  const row = N.readNote(s.id, s);
  const exist = new Set([R1, R2]);
  eq(N.changesOf(N.formOf(row, exist), row, ORDER, [R1, R2]), {}, "an untouched form changes nothing");
  const f = { ...N.formOf(row, exist), tags: ["TEST-101"], chip: "warmup" };
  const ch = N.changesOf(f, row, ORDER, [R1, R2]);
  eq(ch, { tags: ["TEST-101"] }, "the chip Warmup of a note with both chips is no change");
  const next = N.applyChanges(s, ch, s.id, D);
  eq([next.id, next.created, next.origin, next.text, next.chips, next.tags, next.routes], [s.id, CREATED, "app", "Keep  ", ["warmup", "ex"], ["TEST-101"], [R1]], "kept");
  eq("junk" in next, false, "an unknown key is dropped");
  eq(Object.keys(next).sort(), [...N.NOTE_KEYS].sort(), "the nine keys");
  eq(N.changesOf({ ...N.formOf(row, exist), chip: "ex", text: "New " }, row, ORDER, [R1, R2]), { text: "New", chips: ["ex"] }, "text and chip");
  eq(N.changesOf({ ...N.formOf(row, exist), chip: null }, row, ORDER, [R1, R2]), { chips: [] }, "None clears the chips");
});
await test("N6", "a tag that the catalog lacks and a route that is gone: untouched tags stay, a dead route is dropped by the next change", () => {
  const s = stored({ tags: ["TEST-001", "ZZZ-9"], routes: [R1, "gone-1"] });
  const row = N.readNote(s.id, s);
  const exist = new Set([R1]);
  const f = N.formOf(row, exist);
  eq(f.routes, [R1], "the form shows the routes that exist");
  eq(f.tags, ["TEST-001", "ZZZ-9"], "the form holds the tag that no chip offers");
  const ch = N.changesOf({ ...f, text: "Changed" }, row, ORDER, [R1]);
  eq(ch, { text: "Changed", routes: [R1] }, "the dead route goes, the tags stay");
  eq(N.applyChanges(s, ch, s.id, D).tags, ["TEST-001", "ZZZ-9"], "the unknown tag is kept");
  eq(N.changesOf({ ...f, tags: ["ZZZ-9", "TEST-001"] }, row, ORDER, [R1]).tags, undefined, "the same tags in another order are no change");
});
await test("N12", "a change applies to the document that the transaction reads: a field that another device changed meanwhile stays", () => {
  const s = stored();
  const row = N.readNote(s.id, s);
  const ch = N.changesOf({ ...N.formOf(row, new Set([R1])), chip: "warmup" }, row, ORDER, [R1]);
  const newer = { ...s, text: "other device", tags: ["TEST-003"] };
  const next = N.applyChanges(newer, ch, s.id, D);
  eq([next.chips, next.text, next.tags], [["warmup"], "other device", ["TEST-003"]], "newer values stay");
  eq(N.applyChanges(null, {}, R1, D).origin, "app", "no document gives the empty record");
});
await test("N14", "a malformed stored note shows what can be read, writes one console error, never says undefined; a change keeps what it cannot read", () => {
  const bad = { ...stored(), text: 5, chips: ["kayak", "ex"], tags: ["TEST-001", 7], routes: "r" };
  delete bad.created;
  const [row, errs] = quiet(() => N.readNote(bad.id, bad));
  eq([row.text, row.chips, row.tags, row.routes, row.created], ["", ["ex"], ["TEST-001"], [], ""], "unreadable values are empty");
  eq(row.bad.sort(), ["chips", "routes", "tags", "text"], "bad keys");
  eq(errs.length, 1, "one console error");
  const next = N.applyChanges(bad, { chips: ["warmup"] }, bad.id, D);
  eq([next.text, next.tags, next.routes, next.chips], [5, ["TEST-001", 7], "r", ["warmup"]], "an unreadable value stays as stored");
  eq(typeof next.created, "string", "a missing key is empty");
  eq(quiet(() => N.readNote("x", "text"))[0], null, "no object");
  eq(quiet(() => N.readNote("x", [1]))[0], null, "an array");
  eq(quiet(() => N.readNote("x", null))[1].length, 1, "null is no note and says so");
  eq(JSON.stringify(N.readNote(bad.id, { ...bad, text: undefined })).includes("undefined"), false, "no undefined");
  eq(quiet(() => N.readNotes([{ id: "a", data: { ...stored(), origin: "kayak" } }, { id: "b", data: 3 }]))[0], [], "an origin that is no origin and a value that is no object do not show");
});
await test("N17", "a deleted route leaves a note; a note with no route and no text goes; a note that the app cannot write back stays", () => {
  const two = stored({ routes: [R1, R2], text: "" });
  eq(N.unlinkRoute(two, R1, two.id), { kind: "set", rec: { ...two, routes: [R2] } }, "one route left");
  eq(N.unlinkRoute(stored({ routes: [R1], text: "" }), R1, R1), { kind: "delete" }, "no route and no text goes");
  eq(N.unlinkRoute(stored({ routes: [R1], text: "Words" }), R1, R1).kind, "set", "no route with a text stays");
  eq(N.unlinkRoute(stored({ routes: [R1], text: "Words" }), R1, R1).rec.routes, [], "with no route");
  eq(N.unlinkRoute(stored({ routes: [R2] }), R1, R1), { kind: "keep" }, "a note that does not link it");
  eq(N.unlinkRoute(null, R1, R1), { kind: "keep" }, "no document");
  eq(N.unlinkRoute(stored({ routes: "r" }), R1, R1), { kind: "keep" }, "routes that is no list");
  eq(N.unlinkRoute(stored({ routes: [R1, R2], text: "a".repeat(5001) }), R1, R1), { kind: "keep" }, "a text over the limit cannot be written back");
  eq(N.unlinkRoute({ ...stored({ routes: [R1, R2] }), junk: 1 }, R1, R1).rec.junk, undefined, "an unknown key is dropped");
  const lacking = stored({ routes: [R1, R2] }); delete lacking.created;
  eq(N.unlinkRoute(lacking, R1, R1), { kind: "keep" }, "a document without created cannot be written back: the rules keep created");
  eq(N.unlinkRoute(stored({ routes: [R1, R2], created: "yesterday" }), R1, R1), { kind: "keep" }, "a created that is no time");
  eq(N.unlinkRoute(stored({ routes: [R1, R2], date: "2026-12-21" }), R1, R1), { kind: "keep" }, "a date that is not the date of the id");
  eq(N.unlinkRoute(stored({ routes: [R1, R2], skill: "s".repeat(101) }), R1, R1), { kind: "keep" }, "a skill over the limit");
});
await test("N9", "the messages: a lost connection, another cause, a note that is gone, a failed delete", () => {
  eq(N.describeNoteError("save", { code: "unavailable" }), "Not saved. Check the connection and try again.", "lost");
  eq(N.describeNoteError("save", new Error("x")), "Not saved. Try again later.", "other");
  eq(N.describeNoteError("save", { code: "note-gone" }), "Not saved. This note no longer exists.", "gone");
  eq(N.describeNoteError("delete", { code: "deadline-exceeded" }), "Not deleted. Check the connection and try again.", "delete lost");
  eq(N.describeNoteError("delete", {}), "Not deleted. Try again later.", "delete");
});
await test("N11", "a read waits for the saves of its date, good or failed, and not for the saves of another date; a failure of a view that is gone waits for the next view", async () => {
  const log = [];
  let release;
  const inner = {
    read: async (d) => { log.push(`read ${d}`); return []; },
    add: (d) => new Promise((res, rej) => { log.push(`add ${d}`); release = () => rej(new Error("no")); }),
    change: async () => ({}), remove: async () => {},
  };
  const s = N.orderedNoteStore(inner);
  const added = s.add(D, 1, () => ({})).catch(() => "failed");
  await Promise.resolve();
  const r1 = s.read(D); const r2 = s.read("2026-12-21");
  await new Promise((r) => setTimeout(r, 20));
  eq(log, ["add 2026-12-22", "read 2026-12-21"], "the read of the other date does not wait");
  release();
  await added; await r1; await r2;
  eq(log, ["add 2026-12-22", "read 2026-12-21", "read 2026-12-22"], "the read of the date waited");
  s.reportFailure(D, { what: "save", error: 1 });
  const seen = [];
  s.onFailure((d, f) => { seen.push([d, f.what]); return true; });
  eq(seen, [[D, "save"]], "kept for the next view");
});

await test("N6", "extraTags gives the tags that the catalog lacks, in the order of the form", () => {
  eq(N.extraTags(["TEST-104", "X-2", "TEST-001", "X-1"], ORDER), ["X-2", "X-1"], "unknown tags");
  eq(N.extraTags(["TEST-104", "TEST-001"], ORDER), [], "all known");
  eq(N.extraTags([], ORDER), [], "no tags");
});
await test("N4", "withNote puts a saved row in the order of creation, replaces the row of the same id, and does not change the list that came in", () => {
  const row = (n, created) => ({ ...N.readNote(`${D}-app-${n}`, N.newNote(form(), D, `${D}-app-${n}`, created, [R1], ORDER)) });
  const a = row(1, "2026-12-22T09:00:00.000Z"), b = row(2, "2026-12-22T10:00:00.000Z"), c = row(3, "2026-12-22T11:00:00.000Z");
  const rows = [a, c];
  eq(N.withNote(rows, b).map((r) => r.id), [a.id, b.id, c.id], "a new row between");
  eq(rows.map((r) => r.id), [a.id, c.id], "the list that came in");
  eq(N.withNote([a, b, c], { ...a, text: "changed" }).map((r) => [r.id, r.text]), [[a.id, "changed"], [b.id, "Note text A"], [c.id, "Note text A"]], "a replaced row");
  eq(N.withNote([a, b], { ...c, created: "2026-12-22T08:00:00.000Z" }).map((r) => r.id), [c.id, a.id, b.id], "an earlier creation goes first");
});

// N20: the automatic notes of a saved day import.
const SKILLS = catalog.skills.map((s) => ({ id: s.id, drills: s.drills }));
const aroute = (n, chip, drills) => ({ id: `${D}-8a${n}`, chip, drills });
await test("N20", "autoNotes gives one note for each skill of the drills, with tags in catalog order, routes in import order and the chips", () => {
  const routes = [aroute(1, "warmup", ["TEST-104", "TEST-101"]), aroute(2, "ex", []), aroute(3, "ex", ["TEST-102"]), aroute(4, null, ["TEST-101"])];
  eq(N.autoId(D, "TEST-001"), `${D}-auto-TEST-001`, "id");
  eq(N.autoNotes(routes, SKILLS, ORDER), [
    { skill: "TEST-001", tags: ["TEST-001", "TEST-101", "TEST-102"], routes: [routes[0].id, routes[2].id, routes[3].id], chips: ["warmup", "ex"] },
    { skill: "TEST-002", tags: ["TEST-002", "TEST-102"], routes: [routes[2].id], chips: ["ex"] },
    { skill: "TEST-003", tags: ["TEST-003", "TEST-104"], routes: [routes[0].id], chips: ["warmup"] },
  ], "one note for each skill");
  eq(N.autoNotes([aroute(5, "ex", [])], SKILLS, ORDER), [], "a route without a drill adds no note");
  eq(N.autoNotes([], SKILLS, ORDER), [], "no routes");
  eq(N.autoNotes([aroute(6, "ex", ["X-1"])], SKILLS, ORDER), [], "a drill that no skill lists adds no note");
});
await test("N20", "mergeAuto builds a new record, or adds to the stored note and keeps its text, created, skill and origin; a second merge changes nothing", () => {
  const routes = [aroute(1, "warmup", ["TEST-103"]), aroute(2, "ex", ["TEST-104"])];
  const [first] = N.autoNotes([routes[0]], SKILLS, ORDER);
  const made = N.mergeAuto(null, first, D, CREATED, ORDER);
  eq(made, { id: `${D}-auto-TEST-003`, date: D, text: "", tags: ["TEST-003", "TEST-103"], routes: [routes[0].id], created: CREATED, skill: "TEST-003", origin: "auto", chips: ["warmup"] }, "new record");
  eq(Object.keys(made).sort(), [...N.NOTE_KEYS].sort(), "the nine keys");
  eq(N.storable(made), true, "storable");
  const later = N.autoNotes([routes[1], routes[0]], SKILLS, ORDER)[0];
  const grown = N.mergeAuto({ ...made, text: "My text", created: "2026-12-22T09:00:00.000Z" }, later, D, "2026-12-22T20:00:00.000Z", ORDER);
  eq(grown, { ...made, text: "My text", created: "2026-12-22T09:00:00.000Z", tags: ["TEST-003", "TEST-103", "TEST-104"], routes: [routes[0].id, routes[1].id], chips: ["warmup", "ex"] }, "grown record");
  eq(N.mergeAuto(grown, later, D, CREATED, ORDER), grown, "a second merge");
  eq(N.mergeAuto({ ...made, chips: undefined, tags: undefined }, first, D, CREATED, ORDER).chips, ["warmup"], "a stored note with a missing list");
});

// N23: the rebuild plan of a date.
const MAPS = {
  m8a: { walls: {}, colours: {}, gyms: {}, crag_slugs: {} }, mtl: { colours: {}, gyms: {} },
  exercises: { "drill a": { drills: ["TEST-101"] }, "drill d": { drills: ["TEST-104"] }, fast: { drills: [] } },
  commentTags: { CL: { field: "lead_confidence", min: 1, max: 5 } },
};
const rr = (n, comment, drills = [], tags = {}) => ({ id: `${D}-8a${n}`, comment, drills, tags });
const nn = (skill, text = "", origin = "auto") => ({ id: origin === "auto" ? `${D}-auto-${skill}` : `${D}-app-1`, origin, skill: origin === "auto" ? skill : null, text });
await test("N23", "rebuildPlan parses the comments again, writes each automatic note with the new routes, drills and chips, brings a deleted note back, and patches only the routes that differ", () => {
  const routes = [rr(1, "Warmup: drill a, drill d\nCL:3", ["TEST-101"]), rr(2, "Ex: drill d", ["TEST-104"]), rr(3, "Ex: fast"), rr(4, null), rr(5, "Ex: drill a", ["TEST-101"])];
  const plan = N.rebuildPlan(D, routes, [nn("TEST-001"), nn("TEST-002", "kept text"), nn("TEST-009"), nn("TEST-003", "", "app")], MAPS, SKILLS, ORDER);
  eq(plan.notes, [
    { kind: "write", id: `${D}-auto-TEST-001`, skill: "TEST-001", add: { skill: "TEST-001", tags: ["TEST-001", "TEST-101"], routes: [routes[0].id, routes[4].id], chips: ["warmup", "ex"] } },
    { kind: "write", id: `${D}-auto-TEST-003`, skill: "TEST-003", add: { skill: "TEST-003", tags: ["TEST-003", "TEST-104"], routes: [routes[0].id, routes[1].id], chips: ["warmup", "ex"] } },
    { kind: "write", id: `${D}-auto-TEST-002`, skill: "TEST-002", add: null },
    { kind: "delete", id: `${D}-auto-TEST-009` },
  ], "the skills that appear in catalog order (TEST-003 comes back), then the notes whose skill is gone; the manual note has no step");
  eq(plan.routes, [{ id: routes[0].id, drills: ["TEST-101", "TEST-104"], tags: { lead_confidence: 3 } }], "only the route that differs");
  eq(N.rebuildPlan(D, [rr(1, "Ex: fast")], [], MAPS, SKILLS, ORDER), { notes: [], routes: [] }, "no drill, no note, no patch");
});
await test("N23", "rebuildAuto replaces the routes, tags and chips of a stored note, or builds a new one, and keeps the text, created, skill and origin", () => {
  const step = { kind: "write", id: `${D}-auto-TEST-003`, skill: "TEST-003", add: { skill: "TEST-003", tags: ["TEST-003", "TEST-104"], routes: [`${D}-8a2`], chips: ["ex"] } };
  const old = { id: step.id, date: D, text: "Mine", tags: ["TEST-003", "TEST-103"], routes: [`${D}-8a1`], created: CREATED, skill: "TEST-003", origin: "auto", chips: ["warmup"] };
  const re = N.rebuildAuto(old, step, D, "2026-12-22T20:00:00.000Z", ORDER);
  eq(re, { ...old, tags: ["TEST-003", "TEST-104"], routes: [`${D}-8a2`], chips: ["ex"] }, "replaced, not added");
  eq(N.rebuildAuto(re, step, D, CREATED, ORDER), re, "a second write gives the same record");
  eq(N.rebuildAuto(old, { ...step, add: null }, D, CREATED, ORDER), { ...old, tags: ["TEST-003"], routes: [], chips: [] }, "a skill that is gone keeps its text and its skill tag");
  const fresh = N.rebuildAuto(null, step, D, CREATED, ORDER);
  eq([fresh.text, fresh.origin, fresh.skill, fresh.created, fresh.routes], ["", "auto", "TEST-003", CREATED, [`${D}-8a2`]], "a new note");
  eq(N.storable(fresh) && N.storable(re), true, "storable");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
