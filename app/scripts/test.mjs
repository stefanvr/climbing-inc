// One command for the whole check: type check, build, emulators, browser.
// Run from app/ in the firebase-web devshell (direnv loads it): npm test
// `npm run test:fast` (argument "fast") runs the checks that start no browser and no build.
// `npm test -- --workers N` sets the number of workers; the default is one for every 3 cores, at most 8 (scripts/test-lib.mjs).
// `--workers 1` is a serial run. `npm run test:reuse` skips the run when the pass of this git tree is on record (scripts/test-reuse.mjs).
// The steps before the emulators run one after another. The emulator checks run in parallel workers (scripts/test-worker.mjs):
// each worker has its own Auth and Firestore emulators and its own `vite preview` ports, one port block (scripts/ports.mjs).
// The run picks free blocks by itself, so two runs on one machine run at once and meet no port. A busy port stops the run with a message.
// The queue holds the checks longest first (the timings of the last runs, test-timings.json in the git directory; an unknown check
// counts as the longest). Each check prints its whole output when it ends. Every check runs, also after a failure; the summary lists
// each failed check and the exit status is 1. Only a full run with no failure records the pass.
// That shell resolves the playwright module, so the browser checks run in it.
// Another shell falls back to a nested nix develop /etc/nixos#browser.
// Every step prints its time; the summary at the end lists them, slowest first, and the time of each worker.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoBuildEnv } from "./demo-env.mjs";
import { busyPortMessage, pickBlocks, runInEmulators } from "./ports.mjs";
import { snapshot, record } from "./test-reuse.mjs";
import { Timer, emulatorChecks, orderQueue, parseWorkers, readTimings, writeTimings } from "./test-lib.mjs";

const mode = process.argv[2] === "fast" ? "fast" : "full";
const parsed = parseWorkers(process.argv.slice(2));
if (parsed.error) {
  console.error(parsed.error);
  process.exit(2);
}
const t0 = Date.now();
const cwd = process.cwd();
const start = snapshot(cwd); // the tree under test; the pass is recorded only if it is the same at the end
const timer = new Timer();
const gitDir = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, encoding: "utf8" }).stdout.trim();

const stop = () => {
  console.log(`\nTiming summary (${mode}), slowest first:\n${timer.summary((Date.now() - t0) / 1000)}`);
  process.exit(1);
};

const pre = [
  ["scripts/check-catalog.mjs", "node", ["scripts/check-catalog.mjs"]], // C11: bad catalog data stops the check
  ["scripts/check-basecamp.mjs", "node", ["scripts/check-basecamp.mjs"]], // B13 to B17: bad Basecamp data stops the check
  ["scripts/check-plan.mjs", "node", ["scripts/check-plan.mjs"]], // P8 and P9: bad plan data stops the check
  ["tsc --noEmit", "npx", ["tsc", "--noEmit"]],
];
if (mode === "full") {
  pre.push(["vite build", "npx", ["vite", "build"], demoBuildEnv]);
  pre.push(["tests/icons.check.mjs", "node", ["tests/icons.check.mjs"]]); // A28: the app icons
  pre.push(["tests/demo-env.check.mjs", "node", ["tests/demo-env.check.mjs"]]); // the test build ignores a real project id
}
for (const [label, cmd, args, env] of pre) if (timer.step(label, cmd, args, env) !== 0) stop();

const timings = readTimings(gitDir);
const queue = orderQueue(emulatorChecks(mode), timings);
const workers = Math.min(parsed.workers, queue.length);
let blocks;
try {
  blocks = await pickBlocks(workers);
} catch (e) {
  console.error(e.message);
  stop();
}
const runDir = mkdtempSync(join(tmpdir(), "climbing-inc-test-"));
writeFileSync(join(runDir, "queue.json"), JSON.stringify(queue));
console.log(`\nRunning ${queue.length} checks in ${workers} worker${workers === 1 ? "" : "s"} (port blocks ${blocks.join(", ")}), longest first.`);

const hasBrowser = spawnSync("node", ["-e", 'require.resolve("playwright")'], { stdio: "ignore" }).status === 0;
const inner = `node scripts/test-worker.mjs ${runDir} ${mode}`;
const wrapped = mode === "fast" || hasBrowser ? inner : `nix develop /etc/nixos#browser -c ${inner}`;
const emuT0 = Date.now();
const failures = [];
const fail = (what) => failures.push(what);
let busy = null;
const outputs = new Map();
const exits = [];
const running = blocks.map((blockNo) => {
  outputs.set(blockNo, "");
  return runInEmulators("test", wrapped, { CLIMBING_INC_PORT_BLOCK: String(blockNo) }, (text) => outputs.set(blockNo, outputs.get(blockNo) + text), blockNo).then((status) => {
    exits.push({ block: blockNo, status });
    const text = outputs.get(blockNo);
    const port = /Port (\d+) is not open on/.exec(text)?.[1] ?? (/port taken/.test(text) ? "unknown" : null);
    if (status !== 0 && port && !existsSync(join(runDir, `worker-${blockNo}.json`))) {
      busy ??= { block: blockNo, port };
      writeFileSync(join(runDir, "abort"), "busy port");
    }
  });
});

// Print each result whole, once, when it appears.
const seen = new Set();
const results = [];
const drain = () => {
  const dir = join(runDir, "results");
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
    if (seen.has(name)) continue;
    seen.add(name);
    const r = JSON.parse(readFileSync(join(dir, name), "utf8"));
    results.push(r);
    if (r.silent) {
      timer.add(r.file, r.seconds, r.status);
      continue;
    }
    console.log(`\n===== ${r.file} (worker ${blocks.indexOf(r.block) + 1}) =====\n${r.output.trimEnd()}`);
    timer.add(r.file, r.seconds, r.status);
    if (r.status !== 0) fail(r.file);
  }
};
const poll = setInterval(drain, 150);
await Promise.all(running);
clearInterval(poll);
drain();

// Timing rows per worker and the summary.
const workerRows = [];
for (const blockNo of blocks) {
  const read = (n) => (existsSync(join(runDir, n)) ? JSON.parse(readFileSync(join(runDir, n), "utf8")) : null);
  const began = read(`worker-${blockNo}.json`);
  const ended = read(`worker-${blockNo}-done.json`);
  const mine = results.filter((r) => r.block === blockNo);
  if (began) timer.add(`emulator start (worker ${blocks.indexOf(blockNo) + 1})`, (began.started - emuT0) / 1000);
  workerRows.push(`worker ${blocks.indexOf(blockNo) + 1} (block ${blockNo}): ${mine.filter((r) => !r.silent).length} checks, busy ${mine.reduce((a, r) => a + r.seconds, 0).toFixed(1)} s${began && ended ? `, ran ${((ended.finished - began.started) / 1000).toFixed(1)} s` : ", did not finish"}`);
  if (!ended && !busy) fail(`worker ${blocks.indexOf(blockNo) + 1} ended early:\n${outputs.get(blockNo).trimEnd()}`);
}
const total = (Date.now() - t0) / 1000;
const summary = timer.summary(total);
console.log(`\nTiming summary (${mode}), slowest first:\n${summary}\n\nWorkers:\n${workerRows.join("\n")}`);

// Remember the times of the checks that ran, for the order of the next run.
const seconds = Object.fromEntries(results.filter((r) => !r.silent && r.status === 0).map((r) => [r.file, Number(r.seconds.toFixed(1))]));
if (gitDir) writeTimings(gitDir, seconds);
rmSync(runDir, { recursive: true, force: true });

if (busy) {
  console.log(`\nRun stopped: ${busyPortMessage(busy.port === "unknown" ? "of block " + busy.block : busy.port)}`);
  process.exit(1);
}
const missing = queue.filter((f) => !results.some((r) => r.file === f));
for (const f of missing) fail(`${f} did not run`);
if (failures.length) {
  console.log(`\nFAILED (${failures.length}):\n${failures.map((f) => `  ${f}`).join("\n")}`);
  process.exit(1);
}
if (mode === "full") {
  const startInfo = { tree: start.tree, clean: start.clean };
  const file = record(cwd, summary, startInfo);
  if (file) console.log(`Recorded the pass: ${file}`);
}
