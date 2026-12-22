// Drives T55 and the text rules of T56 (scenarios/track/today.md) without a browser: the pure model of the stopwatch
// (lead-in, count, stop, "−1 s", the seconds that Close copies, the line of the dock) with a fake clock. The module
// src/stopwatch.ts is bundled with vite. No check reads the real clock.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SRC = new URL("../src/", import.meta.url).pathname;
let failed = 0;
const test = (id, msg, fn) => {
  try { fn(); console.log(`PASS ${id} ${msg}`); } catch (e) { failed++; console.log(`FAIL ${id} ${msg}: ${e?.message?.split("\n")[0] ?? e}`); }
};
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

const { build } = await import("vite");
const out = mkdtempSync(join(tmpdir(), "stopwatch-data-"));
await build({ configFile: false, logLevel: "silent", build: { outDir: out, emptyOutDir: true, minify: false, lib: { entry: SRC + "stopwatch.ts", formats: ["es"], fileName: "s" } } });
const S = await import(pathToFileURL(join(out, "s.js")).href);

// A stopwatch with a clock that the check moves by hand.
const make = () => {
  let t = 1_000_000;
  const w = S.createStopwatch(() => t);
  return { w, at: (ms) => { t = 1_000_000 + ms; } };
};
const shape = (v) => [v.digits, v.secsText, v.startLabel, v.showStart, v.showStop, v.stopDisabled, v.showMinus, v.minusDisabled];

test("T55", "a new stopwatch shows 0:00, 0 s and the button Start only", () => {
  const { w } = make();
  eq(shape(w.view()), ["0:00", "0 s", "Start", true, false, true, false, true], "idle view");
});

test("T55", "Start gives a lead-in that counts 5, 4, 3, 2, 1 with the line Get ready, and Stop is disabled", () => {
  const { w, at } = make();
  w.start();
  const seen = [];
  for (const ms of [0, 999, 1000, 2000, 3000, 4000, 4999]) { at(ms); const v = w.view(); seen.push([v.digits, v.secsText, v.lead, v.showStop, v.stopDisabled, v.showStart]); }
  eq(seen, [
    ["5", "Get ready", true, true, true, false], ["5", "Get ready", true, true, true, false], ["4", "Get ready", true, true, true, false],
    ["3", "Get ready", true, true, true, false], ["2", "Get ready", true, true, true, false], ["1", "Get ready", true, true, true, false],
    ["1", "Get ready", true, true, true, false],
  ], "lead-in views");
  w.stop();
  eq(w.view().phase, "running", "Stop in the lead-in does nothing");
});

test("T55", "after the lead-in the count runs up as m:ss and in seconds, and Stop is enabled", () => {
  const { w, at } = make();
  w.start();
  const seen = [];
  for (const ms of [5000, 5999, 6000, 14000, 65000, 70000, 3_605_000]) { at(ms); const v = w.view(); seen.push([v.digits, v.secsText, v.lead, v.stopDisabled]); }
  eq(seen, [["0:00", "0 s", false, false], ["0:00", "0 s", false, false], ["0:01", "1 s", false, false], ["0:09", "9 s", false, false], ["1:00", "60 s", false, false], ["1:05", "65 s", false, false], ["60:00", "3600 s", false, false]], "count views");
});

test("T55", "Stop freezes the time; then the buttons are Restart and −1 s", () => {
  const { w, at } = make();
  w.start(); at(8200); w.stop();
  at(60000);
  eq(shape(w.view()), ["0:03", "3 s", "Restart", true, false, true, true, false], "stopped view");
  eq(w.view().phase, "stopped", "phase");
});

test("T55", "−1 s takes one second off and stops at 0", () => {
  const { w, at } = make();
  w.start(); at(7000); w.stop();
  w.minusOne(); eq(w.view().secsText, "1 s", "after one press");
  w.minusOne(); eq([w.view().digits, w.view().secsText, w.view().minusDisabled], ["0:00", "0 s", true], "at 0");
  w.minusOne(); eq(w.view().secsText, "0 s", "not below 0");
});

test("T55", "Restart starts a new lead-in and a new count from 0", () => {
  const { w, at } = make();
  w.start(); at(9000); w.stop();
  at(20000); w.start(); at(20000 + 2000);
  eq([w.view().phase, w.view().digits, w.view().secsText], ["running", "3", "Get ready"], "second lead-in");
  at(20000 + 5000 + 1000);
  eq(w.view().digits, "0:01", "second count");
});

test("T56", "Close gives the seconds of a stopped time, also 0 and also after −1 s", () => {
  const { w, at } = make();
  w.start(); at(5000 + 12400); w.stop();
  eq(w.close(), 12, "stopped at 12 s");
  at(100000); w.start(); at(100000 + 5000); w.stop(); w.minusOne(); eq(w.close(), 0, "stopped at 0 s then −1 s stays 0");
  at(200000); w.start(); at(200000 + 5000 + 9000); w.stop(); w.minusOne(); eq(w.close(), 8, "after −1 s");
});

test("T56", "Close without a stopped time gives nothing: not started, in the lead-in, running after the lead-in", () => {
  const { w, at } = make();
  eq(w.close(), null, "never started");
  w.start(); at(3000);
  eq(w.close(), null, "in the lead-in");
  eq(w.view().phase, "idle", "idle after Close in the lead-in");
  at(100000); w.start(); at(100000 + 5000 + 7300);
  eq(w.close(), null, "running after the lead-in: the time is discarded");
  eq([w.view().phase, w.view().digits], ["idle", "0:00"], "idle after Close of a running time");
});

test("T56", "after Close the stopwatch is idle again and shows 0:00", () => {
  const { w, at } = make();
  w.start(); at(9000); w.stop(); w.close();
  eq(shape(w.view()), ["0:00", "0 s", "Start", true, false, true, false, true], "idle after close");
  w.start(); at(9000 + 100); eq(w.view().digits, "5", "a new lead-in");
});

test("T56", "reset drops a running stopwatch without a result", () => {
  const { w, at } = make();
  w.start(); at(9000); w.reset();
  eq([w.view().phase, w.view().digits], ["idle", "0:00"], "after reset");
});

test("T56", "the dock line is Copied <n> s, or <n> s (copy failed); the line stays COPIED_MS", () => {
  eq([S.copiedLine(45, true), S.copiedLine(45, false), S.copiedLine(0, true)], ["Copied 45 s", "45 s (copy failed)", "Copied 0 s"], "lines");
  eq([typeof S.COPIED_MS, S.COPIED_MS > 0], ["number", true], "COPIED_MS");
  eq(S.copyText(45), "45", "copied text is the seconds only");
});

console.log(failed ? `${failed} check(s) failed` : "all checks passed");
process.exit(failed ? 1 : 0);
