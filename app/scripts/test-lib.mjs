// Shared parts of `npm test` and `npm run test:fast`: the list of checks, the timing of each step and the summary.
import { spawnSync } from "node:child_process";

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
  ["training-data", false],
  ["measure-data", false],
  ["stopwatch-data", false],
  ["gym-routes-data", false],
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
  ["migrate-tries", false],
  ["seed-dev", false],
  ["basecamp", true],
  ["planning-view", true],
  ["plan", true],
  ["gym-routes-view", true],
  ["today-view", true],
  ["today-log-view", true],
  ["today-added-view", true],
  ["session-view", true],
  ["route-log-view", true],
  ["route-import-view", true],
  ["stats-view", true],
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
