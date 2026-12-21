// The part of `npm test` that runs inside the emulators (started by scripts/test.mjs).
// Usage: node scripts/test-checks.mjs full|fast
import { Timer, emulatorChecks } from "./test-lib.mjs";
import { record } from "./test-reuse.mjs";

const mode = process.argv[2] === "fast" ? "fast" : "full";
const previous = JSON.parse(process.env.TEST_TIMINGS ?? "[]");
const t0 = Number(process.env.TEST_T0 ?? Date.now());
const timer = new Timer(previous);
timer.add("emulator start", (Date.now() - Number(process.env.TEST_EMU_T0 ?? Date.now())) / 1000);

let failed = false;
for (const file of emulatorChecks(mode)) {
  if (timer.step(file, "node", [file]) !== 0) {
    failed = true;
    break;
  }
}
const total = (Date.now() - t0) / 1000;
const summary = timer.summary(total);
console.log(`\nTiming summary (${mode}), slowest first:\n${summary}`);
if (failed) process.exit(1);
if (mode === "full") {
  const start = process.env.TEST_START_TREE ? { tree: process.env.TEST_START_TREE, clean: process.env.TEST_START_CLEAN === "1" } : null;
  const file = record(process.cwd(), summary, start);
  if (file) console.log(`Recorded the pass: ${file}`);
}
