// Drives T51 (scenarios/track/today.md): the search for the day of the signed-in Today checks follows the plan data and the clock,
// not a fixed week. Runs on the plan fixture with every date moved 14 days later, so that its only fitting day lies after the old fixed
// window. Every date is fixed: no check reads the real clock.
import { addDays, bundleToday, findDay, firstPlanDate, makeTestPlan } from "./lib/real-today.mjs";
import { fixtureCatalog, fixturePlan } from "./lib/plan-fixture.mjs";

let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const ok = (c, what) => { if (!c) throw new Error(what); };

const T = await bundleToday();
const cat = fixtureCatalog();
const SHIFT = 14; // 14 days keep every weekday
const shifted = JSON.parse(JSON.stringify(fixturePlan()).replace(/\d{4}-\d{2}-\d{2}/g, (d) => addDays(d, SHIFT)));
const first = firstPlanDate(shifted);

test("T51", "the window starts at the first date of the plan", () => ok(first === addDays(firstPlanDate(fixturePlan()), SHIFT), `first date ${first}`));
test("T51", "a fitting day after the old fixed week is found", () => {
  const f = findDay(T, shifted, cat, "2027-03-01");
  ok(f.day > "2026-12-21", `day ${f.day} is not after 2026-12-21`);
  ok(f.prev === addDays(f.day, -1), "prev is the day before");
});
test("T51", "the window ends tomorrow of the clock date", () => {
  const late = findDay(T, shifted, cat, "2027-03-01").day;
  let err = null;
  try { findDay(T, shifted, cat, addDays(late, -2)); } catch (e) { err = e; } // tomorrow is the day before the fitting day
  ok(err, "a day later than tomorrow was returned");
  findDay(T, shifted, cat, addDays(late, -1)); // tomorrow is the fitting day: found
});
test("T51", "no fitting day: the error names the condition and the window", () => {
  let msg = "";
  try { findDay(T, shifted, cat, first); } catch (e) { msg = e.message; }
  ok(msg.includes("no day of the plan has no activity") && msg.includes(first) && msg.includes(addDays(first, 1)), `message: ${msg}`);
});
test("T51", "the clock before the plan start: the error names the plan start and tomorrow, never a window that ends before it starts", () => {
  const before = addDays(first, -5);
  let msg = "";
  try { findDay(T, shifted, cat, before); } catch (e) { msg = e.message; }
  ok(msg.includes("later than tomorrow") && msg.includes(first) && msg.includes(addDays(before, 1)), `message: ${msg}`);
  ok(!msg.includes(`searched ${first} to`), `the window reads start after end: ${msg}`);
});
test("T51", "the start of the multi-unit exercise after tomorrow: findDay fails on the plan itself and finds a day on the test plan", () => {
  const late = JSON.parse(JSON.stringify(fixturePlan()));
  const f0 = findDay(T, late, cat, "2027-03-01");
  const id = f0.multi.exercise;
  for (const a of late.planning.activations) if (a.exercise === id) a.date = "2027-02-20";
  const today = "2027-01-10"; // tomorrow is 2027-01-11, before the moved start
  let err = null;
  try { findDay(T, late, cat, today); } catch (e) { err = e; }
  ok(err, "the plan itself still has a fitting day");
  const fixed = makeTestPlan(late, cat);
  const f = findDay(T, fixed, cat, today);
  ok(f.multi.exercise === id && f.day <= addDays(today, 1), `day ${f.day}`);
  ok(fixed.planning.activations.filter((a) => a.exercise === id).length === 1 && late.planning.activations.some((a) => a.exercise === id && a.date === "2027-02-20"), "one start; the argument is unchanged");
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("real-today checks passed");
