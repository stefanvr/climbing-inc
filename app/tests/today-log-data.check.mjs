// Drives T18 to T20, T22, T24, T27 and T28 (scenarios/track/): the pure model of the Today log (item keys, fields
// for a dose and a unit, number parsing, the merge of the planned work and the stored day), without a browser.
// The modules src/today.ts and src/today-log.ts are bundled with vite. Every date is fixed: no check reads the clock.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
import { fixtureCatalog, fixturePlan } from "./lib/plan-fixture.mjs";

// P1 (architecture.md): the checks run on the plan fixture, with generic items (fixtures/plan/), not on the content data.
const real = fixturePlan();
const cat = fixtureCatalog();

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "today-log-data-"));
const load = async (entry, file) => {
  await build({ configFile: false, logLevel: "silent", build: { outDir: join(out, file), emptyOutDir: true, minify: false, lib: { entry: SRC + entry, formats: ["es"], fileName: file } } });
  return import(pathToFileURL(join(out, file, `${file}.js`)).href);
};
const T = await load("today.ts", "t");
const L = await load("today-log.ts", "l");

const ex = (id) => cat.exercises.find((e) => e.id === id);
const fields = (id, dose, stored = [], title = ex(id).title) => L.fieldsFor(title, ex(id), dose, stored);
const ids = (fs) => fs.map((f) => f.id);
const names = (fs) => fs.map((f) => f.name);

test("T27", "the item keys: activity, habit and micro exercise", () => {
  eq(L.activityKey("climbing"), "activity:climbing", "climbing");
  eq(L.activityKey("fitness"), "activity:fitness", "fitness");
  eq(L.activityKey("test"), "activity:test", "test");
  const w = T.plannedWork(real, cat, "2026-12-25");
  eq(w.habits.map((h) => h.key), ["habit:habit-a", "habit:habit-b", "habit:habit-c"], "habits");
  eq(w.micro.map((m) => m.key), ["exercise:set-a:exercise-b"], "micro");
  eq(w.activity.key, null, "no activity has no key");
  eq(T.plannedWork(real, cat, "2026-12-20").activity.key, "activity:fitness", "fitness");
  eq(T.plannedWork(real, cat, "2026-12-22").activity.key, "activity:climbing", "climbing");
  eq(T.plannedWork(real, cat, "2027-01-29").activity.key, "activity:test", "test");
});
test("T27", "a row carries the exercise id and the raw dose", () => {
  const w = T.plannedWork(real, cat, "2026-12-25");
  eq(w.habits[1].exercise, "exercise-h", "habit exercise");
  eq(w.habits[1].doseRaw, { reps: 1, target: 30 }, "habit dose");
  eq(w.micro[0].exercise, "exercise-b", "micro exercise");
  eq(w.micro[0].doseRaw, { reps: 3 }, "micro dose");
  eq(w.habits[0].doseRaw, null, "no dose");
});

test("T19", "one field for each rep of the dose; no dose gives one rep", () => {
  eq(ids(fields("exercise-a", { reps: 3 })), ["seconds:1:-", "seconds:2:-", "seconds:3:-"], "3 reps");
  eq(ids(fields("exercise-h", { reps: 1, target: 30 })), ["seconds:1:-"], "1 rep");
  eq(ids(fields("exercise-h", undefined)), ["seconds:1:-"], "no dose");
  eq(ids(fields("exercise-e", undefined)), ["reps:1:-"], "unit reps");
});
test("T19", "an exercise per side has a left and a right field for each rep", () => {
  eq(ids(fields("exercise-f", undefined)), ["seconds:1:left", "seconds:1:right"], "one rep");
  eq(ids(fields("exercise-f", { reps: 2 })), ["seconds:1:left", "seconds:2:left", "seconds:1:right", "seconds:2:right"], "two reps");
});
test("T19", "an exercise without a unit has no field", () => {
  eq(fields("exercise-g", undefined), [], "no unit");
  eq(fields("warm-up-a", { reps: 3 }), [], "no unit with a dose");
});
test("T19", "the name of a field: title, side, rep and unit, without the parts that do not apply", () => {
  eq(names(fields("exercise-a", { reps: 3 })), ["Exercise A, rep 1 (seconds)", "Exercise A, rep 2 (seconds)", "Exercise A, rep 3 (seconds)"], "reps");
  eq(names(fields("exercise-h", { reps: 1, target: 30 })), ["Exercise H (seconds)"], "one rep");
  eq(names(fields("exercise-f", undefined)), ["Exercise F, left (seconds)", "Exercise F, right (seconds)"], "sides");
  eq(names(fields("exercise-f", { reps: 2 }))[1], "Exercise F, left, rep 2 (seconds)", "side and rep");
});
test("T20", "an exercise with seconds, an edge and a weight, per hand: seconds for each rep and hand, one edge, one weight", () => {
  const fs = fields("exercise-b", { reps: 3 });
  eq(ids(fs), ["seconds:1:left", "seconds:2:left", "seconds:3:left", "seconds:1:right", "seconds:2:right", "seconds:3:right", "mm-edge:-:-", "kg:-:-"], "ids");
  eq(names(fs)[1], "Exercise B, left, rep 2 (seconds)", "a seconds field");
  eq(names(fs).slice(6), ["Exercise B (mm edge)", "Exercise B (kg)"], "edge and weight");
  eq(fs.slice(6).map((f) => [f.rep, f.side]), [[null, null], [null, null]], "whole exercise");
});
test("T20", "the edge and the weight come from the dose when the plan fills them", () => {
  eq(L.plannedValue({ reps: 3, edge_mm: 20, kg: 10 }, { unit: "mm-edge" }), 20, "edge");
  eq(L.plannedValue({ reps: 3, edge_mm: 20, kg: 10 }, { unit: "kg" }), 10, "kg");
  eq(L.plannedValue({ reps: 3 }, { unit: "kg" }), null, "no weight");
  eq(L.plannedValue({ reps: 3, edge_mm: 20 }, { unit: "seconds" }), null, "seconds are never planned");
  eq(L.plannedValue(undefined, { unit: "kg" }), null, "no dose");
});
test("T24", "a stored value above the dose keeps its field", () => {
  const stored = [{ unit: "seconds", rep: 3, side: null, value: 9 }];
  eq(ids(fields("exercise-a", { reps: 2 }, stored)), ["seconds:1:-", "seconds:2:-", "seconds:3:-"], "reps");
  eq(ids(fields("exercise-a", { reps: 2 }, [{ unit: "seconds", rep: 2, side: null, value: 9 }])), ["seconds:1:-", "seconds:2:-"], "within the dose");
});

test("T22", "numbers: point, comma, zero, empty", () => {
  eq(L.parseValue("12", "seconds"), { ok: true, value: 12 }, "12");
  eq(L.parseValue("12.5", "kg"), { ok: true, value: 12.5 }, "12.5");
  eq(L.parseValue(" 12,5 ", "kg"), { ok: true, value: 12.5 }, "12,5");
  eq(L.parseValue("0", "reps"), { ok: true, value: 0 }, "0");
  eq(L.parseValue("", "reps"), { ok: true, value: null }, "empty");
  eq(L.parseValue("   ", "reps"), { ok: true, value: null }, "blank");
});
test("T22", "a text that is no number, a negative number and a number over the limit are refused with a reason", () => {
  for (const [t, u] of [["abc", "seconds"], ["-1", "seconds"], ["1.2.3", "kg"], ["1e3", "seconds"], ["12 s", "seconds"], ["1,2,3", "kg"], ["3601", "seconds"], ["1001", "reps"], ["500.5", "kg"], ["101", "mm-edge"]]) {
    const r = L.parseValue(t, u);
    if (r.ok || typeof r.reason !== "string" || !r.reason.startsWith("Enter a number from 0 to")) throw new Error(`"${t}" in ${u}: ${JSON.stringify(r)}`);
  }
  eq(L.parseValue("abc", "seconds").reason, "Enter a number from 0 to 3600.", "reason for seconds");
  eq(L.parseValue("3600", "seconds"), { ok: true, value: 3600 }, "the limit passes");
  eq(L.parseValue("100", "mm-edge"), { ok: true, value: 100 }, "the edge limit passes");
});

test("T18", "setTick keeps the values; setValue does not change the tick; an empty value keeps the tick", () => {
  const empty = L.emptyItem("exercise-a");
  eq(empty, { done: false, exercise: "exercise-a", values: [] }, "empty item");
  const a = L.setValue(empty, { unit: "seconds", rep: 1, side: null }, 12);
  eq(a, { done: false, exercise: "exercise-a", values: [{ unit: "seconds", rep: 1, side: null, value: 12 }] }, "a value does not tick");
  const t = L.setTick(a, true);
  eq(t.done, true, "ticked by the climber");
  const b = L.setTick(t, false);
  eq(b.done, false, "unticked");
  eq(b.values, a.values, "values stay");
  const c = L.setValue(t, { unit: "seconds", rep: 1, side: null }, null);
  eq(c, { done: true, exercise: "exercise-a", values: [] }, "emptied: the tick stays");
  const d = L.setValue(L.setValue(a, { unit: "seconds", rep: 2, side: null }, 8), { unit: "seconds", rep: 1, side: null }, 11);
  eq(d.values.map((v) => v.value), [11, 8], "a value replaces the value of its field and keeps the others");
  eq(a.values[0].value, 12, "the function does not change its input");
});
test("T18", "an unticked item stays unticked when a value is saved", () => {
  const u = L.setTick(L.setValue(L.emptyItem(null), { unit: "kg", rep: null, side: null }, 5), false);
  eq(L.setValue(u, { unit: "kg", rep: null, side: null }, 6).done, false, "unticked");
});

const spec = (id, dose, stored = []) => fields(id, dose, stored);
const v = (unit, rep, side, value) => ({ unit, rep, side, value });
test("T58", "a row folds when it has value fields; an activity and an exercise without a unit have no fold; a ticked row starts closed", () => {
  eq(L.rowFolds(spec("exercise-b", { reps: 3 })), true, "fields");
  eq(L.rowFolds(L.fieldsFor("Climbing", undefined, undefined, [])), false, "an activity");
  eq(L.rowFolds(spec("exercise-g")), false, "an exercise without a unit");
  eq(L.rowFolds(spec("exercise-h")), true, "one unit");
  eq(L.startsClosed(true, spec("exercise-b", { reps: 3 })), true, "ticked with fields");
  eq(L.startsClosed(false, spec("exercise-b", { reps: 3 })), false, "unticked");
  eq(L.startsClosed(true, []), false, "ticked without fields");
});
test("T62", "on an earlier date a row with value fields and a stored value starts closed, ticked or not; with no stored value it starts open; on the current date only a ticked row starts closed", () => {
  const f = spec("exercise-b", { reps: 3 }), v = [{ unit: "seconds", rep: 1, side: "left", value: 30 }];
  eq([L.isEarlierDate("2026-12-21", "2026-12-22"), L.isEarlierDate("2026-12-22", "2026-12-22"), L.isEarlierDate("2026-12-23", "2026-12-22")], [true, false, false], "earlier");
  eq(L.startsClosedOnDate(false, f, true, v), true, "earlier, unticked, with a value");
  eq(L.startsClosedOnDate(true, f, true, v), true, "earlier, ticked");
  eq(L.startsClosedOnDate(false, f, true, []), false, "earlier, no value");
  eq(L.startsClosedOnDate(false, f, false, v), false, "current date, unticked");
  eq(L.startsClosedOnDate(true, f, false, []), true, "current date, ticked");
  eq(L.startsClosedOnDate(false, [], true, v), false, "no value fields: a tick only");
  eq([L.showsFoldArrow(false, true, v), L.showsFoldArrow(false, true, []), L.showsFoldArrow(true, false, []), L.showsFoldArrow(false, false, v)], [true, false, true, false], "the arrow");
});
test("T59", "the summary of the values: sides with their reps, the edge and the weight; an empty field is left out", () => {
  const fb = spec("exercise-b", { reps: 3 });
  const all = [v("seconds", 1, "left", 30), v("seconds", 2, "left", 30), v("seconds", 3, "left", 28), v("seconds", 1, "right", 30), v("seconds", 2, "right", 29), v("seconds", 3, "right", 27), v("mm-edge", null, null, 20), v("kg", null, null, 10)];
  eq(L.valueSummary(fb, all), "Left 30, 30, 28 s \u00b7 Right 30, 29, 27 s \u00b7 20 mm \u00b7 10 kg", "all");
  eq(L.valueSummary(fb, [v("seconds", 2, "left", 7.5), v("kg", null, null, 10)]), "Left 7.5 s \u00b7 10 kg", "empty fields are left out");
  eq(L.valueSummary(fb, []), "", "no values");
  eq(L.valueSummary(spec("exercise-h"), [v("seconds", 1, null, 30)]), "30 s", "one field");
  eq(L.valueSummary(spec("exercise-a", { reps: 3 }), [v("seconds", 1, null, 10), v("seconds", 3, null, 8)]), "10, 8 s", "reps without a side");
});

const day = (items) => ({ date: "2026-12-25", items });
test("T28", "the merge keeps the planned rows in order with their stored items", () => {
  const w = T.plannedWork(real, cat, "2026-12-25");
  const stored = day({ "habit:habit-b": { done: true, exercise: "exercise-h", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] } });
  const m = L.mergeLog(w, stored, cat);
  eq(m.habits.map((r) => [r.key, r.planned, r.item?.done ?? null]), [["habit:habit-a", true, null], ["habit:habit-b", true, true], ["habit:habit-c", true, null]], "habits");
  eq(m.micro.map((r) => [r.key, r.planned, r.item]), [["exercise:set-a:exercise-b", true, null]], "micro");
  eq(m.activity.map((r) => [r.key, r.planned]), [[null, true]], "activity: No activity has no key");
});
test("T24", "an item with a log that the plan does not ask shows in its part, with its log", () => {
  const w = T.plannedWork(real, cat, "2026-12-22"); // Tuesday: climbing, no micro exercise
  const stored = day({
    "activity:fitness": { done: true, exercise: null, values: [] },
    "habit:habit-b": { done: true, exercise: "exercise-h", values: [] },
    "exercise:set-b:exercise-a": { done: false, exercise: "exercise-a", values: [{ unit: "seconds", rep: 1, side: null, value: 20 }] },
    "exercise:set-a:exercise-b": { done: false, exercise: "exercise-b", values: [] },
  });
  const m = L.mergeLog(w, stored, cat);
  eq(m.activity.map((r) => [r.key, r.planned, r.title]), [["activity:climbing", true, "Climbing"], ["activity:fitness", false, "Fitness"]], "activity");
  eq(m.micro.map((r) => [r.key, r.planned, r.title, r.note]), [["exercise:set-b:exercise-a", false, "Exercise A", "Set B"]], "micro: the empty item is not shown");
  eq(m.habits.filter((r) => !r.planned).length, 0, "the habit is planned");
  eq(m.micro[0].item.values[0].value, 20, "its log");
  const dropped = L.mergeLog(T.plannedWork(real, cat, "2026-12-22"), day({ "habit:habit-b": { done: false, exercise: "exercise-h", values: [] } }), cat);
  eq(dropped.habits.length, 3, "a planned item stays one row");
});
test("T24", "an unplanned item of an unknown exercise shows the id", () => {
  const m = L.mergeLog(T.plannedWork(real, cat, "2026-12-22"), day({ "exercise:old-quest:old-move": { done: true, exercise: "old-move", values: [] } }), cat);
  eq(m.micro.map((r) => [r.title, r.note]), [["old-move", "old-quest"]], "ids");
});
test("T24", "a stored day of null (no record) is the plan only", () => {
  const m = L.mergeLog(T.plannedWork(real, cat, "2026-12-22"), null, cat);
  eq([m.activity.length, m.habits.length, m.micro.length], [1, 3, 0], "rows");
});

test("T25", "the save error text names a lost connection, and any other cause", () => {
  eq(L.describeSaveError({ code: "unavailable" }), "Not saved. Check the connection and try again.", "unavailable");
  eq(L.describeSaveError({ code: "deadline-exceeded" }), "Not saved. Check the connection and try again.", "deadline");
  eq(L.describeSaveError({ code: "permission-denied" }), "Not saved. Try again later.", "other");
  eq(L.describeSaveError(new Error("x")), "Not saved. Try again later.", "no code");
});

// T32: the order of saves and reads of one date, in a store that outlives the view.
const deferred = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; };
const mkInner = () => {
  const log = [], saves = [];
  return { log, saves, store: {
    read: async (d) => { log.push(`read ${d}`); return null; },
    save: (d, k, change) => { log.push(`save ${d}`); const x = deferred(); saves.push(x); return x.p.then(() => change(null)); },
  } };
};
const tick = () => new Promise((r) => setTimeout(r, 20));
await (async () => {
  const run = async (msg, fn) => { try { await fn(); console.log(`PASS T32 ${msg}`); } catch (e) { failed++; console.log(`FAIL T32 ${msg}: ${e?.message?.split("\n")[0] ?? e}`); } };
  await run("a read of a date starts after the saves of that date have ended; a read of another date does not wait", async () => {
    const { log, saves, store } = mkInner();
    const o = L.orderedStore(store);
    const s1 = o.save("2026-12-18", "k", () => ({ done: true, exercise: null, values: [] }));
    const s2 = o.save("2026-12-18", "k", () => ({ done: false, exercise: null, values: [] }));
    const r = o.read("2026-12-18");
    const other = o.read("2026-12-17");
    await tick();
    eq([...log].sort(), ["read 2026-12-17", "save 2026-12-18"], "only the first save runs, the other date reads");
    saves[0].res(); await s1; await tick();
    eq(log.slice(2), ["save 2026-12-18"], "the second save runs next");
    saves[1].res(); await s2; await r; await other;
    eq(log.slice(-1), ["read 2026-12-18"], "the read comes last");
    eq((await s2).done, false, "the save returns the item");
  });
  await run("a failed save ends the wait, and the caller of the save gets the error", async () => {
    const { log, saves, store } = mkInner();
    const o = L.orderedStore(store);
    const s = o.save("2026-12-18", "k", () => null).catch((e) => e.message);
    const r = o.read("2026-12-18");
    await tick();
    saves[0].rej(new Error("boom"));
    eq(await s, "boom", "error");
    await r;
    eq(log, ["save 2026-12-18", "read 2026-12-18"], "the read ran after the failure");
  });
  await run("a later save runs after a failed one", async () => {
    const { log, saves, store } = mkInner();
    const o = L.orderedStore(store);
    const a = o.save("d", "k", () => null).catch(() => "failed");
    const b = o.save("d", "k", () => null);
    await tick();
    saves[0].rej(new Error("x")); await a; await tick();
    eq(log, ["save d", "save d"], "second save ran");
    saves[1].res(); await b;
  });
})();

test("T35", "a stored item that the app never writes shows what it can, keeps what it can and never names an unknown unit", () => {
  const errors = [];
  const old = console.error; console.error = (...a) => errors.push(a.join(" "));
  let m;
  try {
    m = L.mergeLog(T.plannedWork(real, cat, "2026-12-25"), day({
      "habit:habit-b": { done: true, exercise: "exercise-h" },
      "habit:habit-a": { done: true, exercise: null, values: "x" },
      "habit:habit-c": { done: false, exercise: "exercise-i", values: [null, { unit: "parsecs", rep: 1, side: null, value: 3 }, { unit: "seconds", rep: 1, side: null, value: "high" }] },
    }), cat);
  } finally { console.error = old; }
  eq(m.habits.map((r) => r.item.values.map((v) => v.unit)), [[], [], ["parsecs"]], "values");
  eq(m.habits.map((r) => r.item.done), [true, true, false], "ticks");
  if (!errors.length) throw new Error("no console error");
  eq(fields("exercise-h", { reps: 1 }, [{ unit: "parsecs", rep: 1, side: null, value: 3 }]).map((f) => f.id), ["seconds:1:-"], "an unknown unit has no field");
  eq(L.setTick({ done: false, exercise: null, values: "x" }, true).values, [], "a change tolerates bad values");
});
test("T33", "the short name of a field, for a message", () => {
  const fs = fields("exercise-b", { reps: 2 });
  eq(fs.map((f) => f.short), ["Left, rep 1", "Left, rep 2", "Right, rep 1", "Right, rep 2", "Edge", "Weight"], "short names");
  eq(fields("exercise-h", undefined)[0].short, "Seconds", "one field");
});
await (async () => {
  const run = async (msg, fn) => { try { await fn(); console.log(`PASS T34 ${msg}`); } catch (e) { failed++; console.log(`FAIL T34 ${msg}: ${e?.message?.split("\n")[0] ?? e}`); } };
  await run("the store keeps a failure that no view showed, until a view shows it", async () => {
    const o = L.orderedStore({ read: async () => null, save: async () => ({}) });
    o.reportFailure("2026-12-18", { code: "unavailable" });
    const got = [];
    o.onFailure((d, e) => { got.push([d, e.code]); return true; });
    eq(got, [["2026-12-18", "unavailable"]], "replayed to the first view");
    const later = [];
    o.onFailure((d) => { later.push(d); return true; });
    o.reportFailure("2026-12-19", { code: "x" });
    eq([got.length, later.length], [2, 0], "a listener that shows a failure ends the search");
  });
  await run("a listener that cannot show a failure leaves it for the next view", async () => {
    const o = L.orderedStore({ read: async () => null, save: async () => ({}) });
    o.onFailure(() => false);
    o.reportFailure("2026-12-18", { code: "x" });
    const got = [];
    o.onFailure((d) => { got.push(d); return true; });
    eq(got, ["2026-12-18"], "kept");
  });
})();

test("S19", "showsSessionLink is true for the climbing activity, planned or added, and false for every other key and for none", () => {
  eq(L.showsSessionLink(L.activityKey("climbing")), true, "climbing");
  eq(L.showsSessionLink(L.addedKey(L.activityKey("climbing"))), true, "added climbing");
  eq(["fitness", "test"].map((k) => L.showsSessionLink(L.activityKey(k))), [false, false], "fitness and test");
  eq(L.showsSessionLink(L.addedKey(L.activityKey("fitness"))), false, "added fitness");
  eq([L.showsSessionLink("habit:habit-a"), L.showsSessionLink("exercise:set-a:exercise-b"), L.showsSessionLink(null), L.showsSessionLink(undefined)], [false, false, false, false], "habit, micro, none");
});
test("T36", "partOfKey puts an added item in the part of its kind; an item of the plan without prefix is a micro exercise", () => {
  eq(L.partOfKey("added:activity:climbing"), "activity", "added activity");
  eq(L.partOfKey("added:habit:habit-a"), "habits", "added habit");
  eq(L.partOfKey("added:exercise:set-a:exercise-b"), "micro", "added micro exercise");
  eq(L.partOfKey("exercise:set-a:exercise-b"), "micro", "planned micro exercise");
});
test("T25", "clearsNotSaved: a problem clears only when it is Not saved and the server holds the text of the field", () => {
  const f = fields("exercise-a", { reps: 1 })[0];
  const item = { done: true, exercise: "exercise-a", values: [{ unit: f.unit, rep: f.rep, side: f.side, value: 12.5 }] };
  eq(L.NOT_SAVED, "Not saved", "the text of the problem");
  eq(L.clearsNotSaved("Not saved", "12.5", item, f), true, "the server holds the text");
  eq(L.clearsNotSaved("Not saved", "12", item, f), false, "the text differs");
  eq(L.clearsNotSaved("Not saved", "", { ...item, values: [] }, f), true, "an empty field and no stored value");
  eq(L.clearsNotSaved("Enter a number from 0 to 3600.", "12.5", item, f), false, "another problem stays");
  eq(L.clearsNotSaved(undefined, "12.5", item, f), false, "no problem");
});
test("T25", "needsCommit: a changed text commits; a retry (Enter) of a Not saved field commits the same text; leaving the field does not", () => {
  eq(L.needsCommit("12", "12", false, undefined), false, "same text");
  eq(L.needsCommit("13", "12", false, undefined), true, "changed text");
  eq(L.needsCommit("12", "12", true, undefined), false, "Enter on a saved field");
  eq(L.needsCommit("12", "12", true, "Not saved"), true, "Enter retries a Not saved field");
  eq(L.needsCommit("12", "12", false, "Not saved"), false, "leaving a Not saved field does not retry");
  eq(L.needsCommit("12", "12", true, "Enter a number from 0 to 3600."), false, "Enter on another problem");
  eq(L.needsCommit("12", undefined, false, undefined), true, "no committed text");
});
test("T25", "notSavedFields: a valid text that the server lacks is Not saved; not an equal text, an invalid text or a field that still holds the dose", () => {
  const specs = fields("exercise-a", { reps: 3 });
  const [a, b, c] = specs;
  const confirmed = { done: false, exercise: "exercise-a", values: [{ unit: a.unit, rep: a.rep, side: a.side, value: 10 }] };
  const texts = { [a.id]: "10", [b.id]: "20", [c.id]: "x" };
  eq(L.notSavedFields(specs, texts, confirmed, new Set()), [b.id], "only the valid text that differs");
  eq(L.notSavedFields(specs, texts, confirmed, new Set([b.id])), [], "a prefilled field is no change");
  eq(L.notSavedFields(specs, { ...texts, [a.id]: "", [b.id]: "" }, confirmed, new Set()), [a.id], "an empty text drops a stored value");
  eq(L.notSavedFields(specs, { ...texts, [a.id]: "10,0" }, confirmed, new Set()), [b.id], "10,0 is the number 10");
});

// T66: the window of the exercise log and its entries.
test("T66", "logWindowStart gives the day 3 calendar months before, and the last day of a shorter month", () => {
  eq(L.logWindowStart("2026-12-25"), "2026-09-25", "plain");
  eq(L.logWindowStart("2026-05-31"), "2026-02-28", "31 May");
  eq(L.logWindowStart("2028-05-31"), "2028-02-29", "leap year");
  eq(L.logWindowStart("2027-01-15"), "2026-10-15", "over the new year");
});
test("T66", "exerciseLog: entries of one exercise, newest first, inside the window, one for each date", () => {
  const v = (n) => ({ unit: "seconds", rep: 1, side: null, value: n });
  const day = (date, items) => ({ date, items });
  const days = [
    day("2026-09-24", { "habit:habit-b": { done: true, exercise: "exercise-h", values: [] } }), // one day before the window
    day("2026-09-25", { "habit:habit-b": { done: true, exercise: "exercise-h", values: [v(20)] } }), // the first day of the window
    day("2026-11-02", { "habit:habit-a": { done: true, exercise: "exercise-g", values: [] } }), // another exercise
    day("2026-12-01", { "habit:habit-b": { done: false, exercise: "exercise-h", values: [] } }), // no tick, no value
    day("2026-12-10", { "habit:habit-b": { done: false, exercise: "exercise-h", values: [v(25)] } }), // values, no tick
    day("2026-12-20", { "habit:habit-b": { done: false, exercise: "exercise-h", values: [] }, "added:habit:habit-b": { done: true, exercise: "exercise-h", values: [v(30)], added: 5 } }),
    day("2026-12-25", { "habit:habit-b": { done: true, exercise: "exercise-h", values: [] } }), // today counts
    day("2026-12-26", { "habit:habit-b": { done: true, exercise: "exercise-h", values: [] } }), // after the window
  ];
  eq(L.exerciseLog(days, "exercise-h", cat, "2026-12-25"), [
    { date: "2026-12-25", done: true, summary: "" },
    { date: "2026-12-20", done: true, summary: "30 s" },
    { date: "2026-12-10", done: false, summary: "25 s" },
    { date: "2026-09-25", done: true, summary: "20 s" },
  ], "entries");
  eq(L.exerciseLog(days, "exercise-b", cat, "2026-12-25"), [], "no entry");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
