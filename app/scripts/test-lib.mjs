// Shared parts of `npm test` and `npm run test:fast`: the list of checks, the timing of each step, the summary, the
// recorded timings that order the queue, and the number of workers.
import { spawnSync } from "node:child_process";
import { availableParallelism } from "node:os";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The checks that run inside the emulators, in their order. `browser: true` marks a check that starts
// Chromium or a vite preview; `npm run test:fast` leaves those out.
const chain = [
  ["test-reuse", false],
  ["emulator-ports", false],
  ["preview", false],
  ["app-shell", true],
  ["catalog", true],
  ["catalog-data", false],
  ["basecamp-data", false],
  ["plan-data", false],
  ["layers-data", false],
  ["traces-data", false],
  ["real-today", false],
  ["today-data", false],
  ["today-log-data", false],
  ["today-added-data", false],
  ["session-data", false],
  ["route-log-data", false],
  ["stats-data", false],
  ["effort-data", false],
  ["progression-data", false],
  ["trends-data", false],
  ["training-data", false],
  ["measure-data", false],
  ["stopwatch-data", false],
  ["gym-routes-data", false],
  ["cheat-sheet-data", false],
  ["8a-day", false],
  ["toplogger-day", false],
  ["import-data", false],
  ["route-import-data", false],
  ["route-import-samples", false],
  ["basecamp-rules", false],
  ["plan-rules", false],
  ["gym-routes-rules", false],
  ["today-log-rules", false],
  ["session-rules", false],
  ["route-log-rules", false],
  ["training-rules", false],
  ["measure-rules", false],
  ["import-rules", false],
  ["route-import-rules", false],
  ["today-store", false],
  ["route-log-store", false],
  ["stats-store", false],
  ["effort-store", false],
  ["trends-store", false],
  ["training-store", false],
  ["measure-store", false],
  ["seed-basecamp", false],
  ["seed-plan", false],
  ["seed-days", false],
  ["seed-measures", false],
  ["seed-routes", false],
  ["seed-sessions", false],
  ["seed-notes", false],
  ["seed-content", false],
  ["clean-live", false],
  ["compare-live", false],
  ["seed-dev", false],
  ["basecamp", true],
  ["planning-view", true],
  ["progression-view", true],
  ["plan", true],
  ["gym-routes-view", true],
  ["today-view", true],
  ["today-log-view", true],
  ["today-added-view", true],
  ["session-view", true],
  ["route-log-view", true],
  ["route-import-view", true],
  ["stats-view", true],
  ["effort-view", true],
  ["trends-view", true],
  ["training-view", true],
  ["measure-view", true],
  ["gym-routes", true],
  ["helpers", true],
  ["today", true],
  ["today-log", true],
  ["today-added", true],
  ["session", true],
  ["route-log", true],
  ["stats", true],
  ["training", true],
  ["measure", true],
  ["stopwatch", true],
  ["style", true],
  ["app-update", true],
];

export const emulatorChecks = (mode) =>
  chain.filter(([, browser]) => mode === "full" || !browser).map(([name]) => `tests/${name}.check.mjs`);

// The checks that start a browser: they need the app build of the worker.
export const browserChecks = () => new Set(chain.filter(([, browser]) => browser).map(([name]) => `tests/${name}.check.mjs`));

export class Timer {
  constructor(previous = []) {
    this.rows = previous;
  }
  // Run one command, print its time, record the row. Returns the exit status.
  step(label, cmd, args, env = {}) {
    const t0 = performance.now();
    const status = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;
    this.add(label, (performance.now() - t0) / 1000, status);
    return status;
  }
  add(label, seconds, status = 0) {
    this.rows.push({ label, seconds, status });
    console.log(`[time] ${label}: ${seconds.toFixed(1)} s${status === 0 ? "" : " (FAILED)"}`);
  }
  summary(totalSeconds) {
    const sorted = [...this.rows].sort((a, b) => b.seconds - a.seconds);
    const lines = sorted.map((row) => `${row.seconds.toFixed(1).padStart(7)} s  ${row.label}${row.status === 0 ? "" : "  FAILED"}`);
    lines.push(`${totalSeconds.toFixed(1).padStart(7)} s  total`);
    return lines.join("\n");
  }
}

// Workers: one for every 3 cores (each worker runs a Java emulator pair and a Chromium), at most 8. Eight workers
// already hold the longest check (about 45 s) as the lower bound of a run; more workers only add emulator starts.
export const MAX_WORKERS = 8;
export const defaultWorkers = (cores = availableParallelism()) => Math.min(MAX_WORKERS, Math.max(1, Math.floor(cores / 3)));

// `--workers N` from the arguments after the mode; returns the number, or an Error text for a bad value.
export function parseWorkers(args) {
  const at = args.indexOf("--workers");
  if (at < 0) return { workers: defaultWorkers() };
  const value = args[at + 1];
  if (!/^[1-9]\d*$/.test(value ?? "")) return { error: `--workers needs a whole number from 1 up, not "${value ?? ""}"` };
  return { workers: Number(value) };
}

// The timings of the last runs, in seconds by check file. The file lives in the shared git directory, next to the pass records.
export const timingsPath = (gitCommonDir) => join(gitCommonDir, "test-timings.json");
export function readTimings(gitCommonDir) {
  const file = timingsPath(gitCommonDir);
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  } catch {
    return {};
  }
}
export function writeTimings(gitCommonDir, seconds) {
  writeFileSync(timingsPath(gitCommonDir), `${JSON.stringify({ ...readTimings(gitCommonDir), ...seconds }, null, 2)}\n`);
}

// The queue: longest first. A check without a recorded time counts as the longest and keeps its list order.
export function orderQueue(files, timings) {
  const weight = (file) => timings[file] ?? Infinity;
  return files.map((file, index) => ({ file, index })).sort((a, b) => weight(b.file) - weight(a.file) || a.index - b.index).map((x) => x.file);
}
