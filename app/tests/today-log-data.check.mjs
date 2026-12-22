// Drives T18 to T20, T22, T24, T27 and T28 (scenarios/track/): the pure model of the Today log (item keys, fields
// for a dose and a unit, number parsing, the merge of the planned work and the stored day), without a browser.
// The modules src/today.ts and src/today-log.ts are bundled with vite. Every date is fixed: no check reads the clock.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
const real = JSON.parse(readFileSync(new URL("../../data/maintained/plan.json", import.meta.url), "utf8"));
const cat = JSON.parse(readFileSync(new URL("../../data/catalog/fitness-catalog.json", import.meta.url), "utf8"));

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
  eq(L.activityKey("retest"), "activity:retest", "retest");
  const w = T.plannedWork(real, cat, "2026-12-25");
  eq(w.habits.map((h) => h.key), ["habit:balance-one-leg-while-brushing-teeth", "habit:core-plank", "habit:mobility-deep-squat"], "habits");
  eq(w.micro.map((m) => m.key), ["exercise:grip-strength:fingerboard"], "micro");
  eq(w.activity.key, null, "no activity has no key");
  eq(T.plannedWork(real, cat, "2026-12-20").activity.key, "activity:fitness", "fitness");
  eq(T.plannedWork(real, cat, "2026-12-22").activity.key, "activity:climbing", "climbing");
  eq(T.plannedWork(real, cat, "2027-01-29").activity.key, "activity:retest", "re-test");
});
test("T27", "a row carries the exercise id and the raw dose", () => {
  const w = T.plannedWork(real, cat, "2026-12-25");
  eq(w.habits[1].exercise, "plank", "habit exercise");
  eq(w.habits[1].doseRaw, { reps: 1, target: 30 }, "habit dose");
  eq(w.micro[0].exercise, "fingerboard", "micro exercise");
  eq(w.micro[0].doseRaw, { reps: 3 }, "micro dose");
  eq(w.habits[0].doseRaw, null, "no dose");
});

test("T19", "one field for each rep of the dose; no dose gives one rep", () => {
  eq(ids(fields("dead-hang", { reps: 3 })), ["seconds:1:-", "seconds:2:-", "seconds:3:-"], "3 reps");
  eq(ids(fields("plank", { reps: 1, target: 30 })), ["seconds:1:-"], "1 rep");
  eq(ids(fields("plank", undefined)), ["seconds:1:-"], "no dose");
  eq(ids(fields("balance-board-squat", undefined)), ["reps:1:-"], "unit reps");
});
test("T19", "an exercise per side has a left and a right field for each rep", () => {
  eq(ids(fields("slackline-board-standing", undefined)), ["seconds:1:left", "seconds:1:right"], "one rep");
  eq(ids(fields("slackline-board-standing", { reps: 2 })), ["seconds:1:left", "seconds:2:left", "seconds:1:right", "seconds:2:right"], "two reps");
});
test("T19", "an exercise without a unit has no field", () => {
  eq(fields("one-leg-while-brushing-teeth", undefined), [], "no unit");
  eq(fields("rowing-warm-up", { reps: 3 }), [], "no unit with a dose");
});
test("T19", "the name of a field: title, side, rep and unit, without the parts that do not apply", () => {
  eq(names(fields("dead-hang", { reps: 3 })), ["Dead hang, rep 1 (seconds)", "Dead hang, rep 2 (seconds)", "Dead hang, rep 3 (seconds)"], "reps");
  eq(names(fields("plank", { reps: 1, target: 30 })), ["Plank (seconds)"], "one rep");
  eq(names(fields("slackline-board-standing", undefined)), ["Slackline — standing, left (seconds)", "Slackline — standing, right (seconds)"], "sides");
  eq(names(fields("slackline-board-standing", { reps: 2 }))[1], "Slackline — standing, left, rep 2 (seconds)", "side and rep");
});
test("T20", "the weighted fingerboard: seconds for each rep and hand, one edge, one weight", () => {
  const fs = fields("fingerboard", { reps: 3 });
  eq(ids(fs), ["seconds:1:left", "seconds:2:left", "seconds:3:left", "seconds:1:right", "seconds:2:right", "seconds:3:right", "mm-edge:-:-", "kg:-:-"], "ids");
  eq(names(fs)[1], "Weighted fingerboard, left, rep 2 (seconds)", "a seconds field");
  eq(names(fs).slice(6), ["Weighted fingerboard (mm edge)", "Weighted fingerboard (kg)"], "edge and weight");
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
  eq(ids(fields("dead-hang", { reps: 2 }, stored)), ["seconds:1:-", "seconds:2:-", "seconds:3:-"], "reps");
  eq(ids(fields("dead-hang", { reps: 2 }, [{ unit: "seconds", rep: 2, side: null, value: 9 }])), ["seconds:1:-", "seconds:2:-"], "within the dose");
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

test("T18", "setTick keeps the values; setValue ticks the item; an empty value keeps the tick", () => {
  const empty = L.emptyItem("dead-hang");
  eq(empty, { done: false, exercise: "dead-hang", values: [] }, "empty item");
  const a = L.setValue(empty, { unit: "seconds", rep: 1, side: null }, 12);
  eq(a, { done: true, exercise: "dead-hang", values: [{ unit: "seconds", rep: 1, side: null, value: 12 }] }, "a value ticks");
  const b = L.setTick(a, false);
  eq(b.done, false, "unticked");
  eq(b.values, a.values, "values stay");
  const c = L.setValue(a, { unit: "seconds", rep: 1, side: null }, null);
  eq(c, { done: true, exercise: "dead-hang", values: [] }, "emptied: the tick stays");
  const d = L.setValue(L.setValue(a, { unit: "seconds", rep: 2, side: null }, 8), { unit: "seconds", rep: 1, side: null }, 11);
  eq(d.values.map((v) => v.value), [11, 8], "a value replaces the value of its field and keeps the others");
  eq(a.values[0].value, 12, "the function does not change its input");
});
test("T18", "an unticked item with a value ticks again when a value is saved", () => {
  const u = L.setTick(L.setValue(L.emptyItem(null), { unit: "kg", rep: null, side: null }, 5), false);
  eq(L.setValue(u, { unit: "kg", rep: null, side: null }, 6).done, true, "ticked");
});

const day = (items) => ({ date: "2026-12-25", items });
test("T28", "the merge keeps the planned rows in order with their stored items", () => {
  const w = T.plannedWork(real, cat, "2026-12-25");
  const stored = day({ "habit:core-plank": { done: true, exercise: "plank", values: [{ unit: "seconds", rep: 1, side: null, value: 30 }] } });
  const m = L.mergeLog(w, stored, cat);
  eq(m.habits.map((r) => [r.key, r.planned, r.item?.done ?? null]), [["habit:balance-one-leg-while-brushing-teeth", true, null], ["habit:core-plank", true, true], ["habit:mobility-deep-squat", true, null]], "habits");
  eq(m.micro.map((r) => [r.key, r.planned, r.item]), [["exercise:grip-strength:fingerboard", true, null]], "micro");
  eq(m.activity.map((r) => [r.key, r.planned]), [[null, true]], "activity: No activity has no key");
});
test("T24", "an item with a log that the plan does not ask shows in its part, with its log", () => {
  const w = T.plannedWork(real, cat, "2026-12-22"); // Tuesday: climbing, no micro exercise
  const stored = day({
    "activity:fitness": { done: true, exercise: null, values: [] },
    "habit:core-plank": { done: true, exercise: "plank", values: [] },
    "exercise:pull-up:dead-hang": { done: false, exercise: "dead-hang", values: [{ unit: "seconds", rep: 1, side: null, value: 20 }] },
    "exercise:grip-strength:fingerboard": { done: false, exercise: "fingerboard", values: [] },
  });
  const m = L.mergeLog(w, stored, cat);
  eq(m.activity.map((r) => [r.key, r.planned, r.title]), [["activity:climbing", true, "Climbing"], ["activity:fitness", false, "Fitness"]], "activity");
  eq(m.micro.map((r) => [r.key, r.planned, r.title, r.note]), [["exercise:pull-up:dead-hang", false, "Dead hang", "Pull-up"]], "micro: the empty item is not shown");
  eq(m.habits.filter((r) => !r.planned).length, 0, "the plank is planned");
  eq(m.micro[0].item.values[0].value, 20, "its log");
  const dropped = L.mergeLog(T.plannedWork(real, cat, "2026-12-22"), day({ "habit:core-plank": { done: false, exercise: "plank", values: [] } }), cat);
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
      "habit:core-plank": { done: true, exercise: "plank" },
      "habit:balance-one-leg-while-brushing-teeth": { done: true, exercise: null, values: "x" },
      "habit:mobility-deep-squat": { done: false, exercise: "deep-squat", values: [null, { unit: "parsecs", rep: 1, side: null, value: 3 }, { unit: "seconds", rep: 1, side: null, value: "high" }] },
    }), cat);
  } finally { console.error = old; }
  eq(m.habits.map((r) => r.item.values.map((v) => v.unit)), [[], [], ["parsecs"]], "values");
  eq(m.habits.map((r) => r.item.done), [true, true, false], "ticks");
  if (!errors.length) throw new Error("no console error");
  eq(fields("plank", { reps: 1 }, [{ unit: "parsecs", rep: 1, side: null, value: 3 }]).map((f) => f.id), ["seconds:1:-"], "an unknown unit has no field");
  eq(L.setTick({ done: false, exercise: null, values: "x" }, true).values, [], "a change tolerates bad values");
});
test("T33", "the short name of a field, for a message", () => {
  const fs = fields("fingerboard", { reps: 2 });
  eq(fs.map((f) => f.short), ["Left, rep 1", "Left, rep 2", "Right, rep 1", "Right, rep 2", "Edge", "Weight"], "short names");
  eq(fields("plank", undefined)[0].short, "Seconds", "one field");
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

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
