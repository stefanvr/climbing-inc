// One command for the whole check: type check, build, emulator, browser.
// Run inside the firebase-pwa devshell: nix develop /etc/nixos#firebase-pwa -c npm test
// That shell resolves the playwright module, so the browser checks run in it.
// Another shell falls back to a nested nix develop /etc/nixos#browser.
import { spawnSync } from "node:child_process";
import { demoBuildEnv } from "./demo-env.mjs";

const run = (cmd, args, env = {}) =>
  spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;

if (run("node", ["scripts/check-catalog.mjs"]) !== 0) process.exit(1); // C11: bad catalog data stops the check
if (run("node", ["scripts/check-basecamp.mjs"]) !== 0) process.exit(1); // B13 to B17: bad Basecamp data stops the check
if (run("node", ["scripts/check-plan.mjs"]) !== 0) process.exit(1); // P8 and P9: bad plan data stops the check
if (run("npx", ["tsc", "--noEmit"]) !== 0) process.exit(1);
if (run("npx", ["vite", "build"], demoBuildEnv) !== 0) process.exit(1);

if (run("node", ["tests/icons.check.mjs"]) !== 0) process.exit(1); // A28: the app icons
if (run("node", ["tests/demo-env.check.mjs"]) !== 0) process.exit(1); // the test build ignores a real project id

const chain = 'node tests/app-shell.check.mjs && node tests/catalog.check.mjs && node tests/catalog-data.check.mjs && node tests/basecamp-data.check.mjs && node tests/plan-data.check.mjs && node tests/today-data.check.mjs && node tests/today-log-data.check.mjs && node tests/today-added-data.check.mjs && node tests/session-data.check.mjs && node tests/route-log-data.check.mjs && node tests/training-data.check.mjs && node tests/gym-routes-data.check.mjs && node tests/basecamp-rules.check.mjs && node tests/plan-rules.check.mjs && node tests/gym-routes-rules.check.mjs && node tests/today-log-rules.check.mjs && node tests/session-rules.check.mjs && node tests/route-log-rules.check.mjs && node tests/training-rules.check.mjs && node tests/today-store.check.mjs && node tests/route-log-store.check.mjs && node tests/training-store.check.mjs && node tests/seed-basecamp.check.mjs && node tests/seed-plan.check.mjs && node tests/seed-days.check.mjs && node tests/basecamp.check.mjs && node tests/planning-view.check.mjs && node tests/plan.check.mjs && node tests/gym-routes-view.check.mjs && node tests/today-view.check.mjs && node tests/today-log-view.check.mjs && node tests/today-added-view.check.mjs && node tests/session-view.check.mjs && node tests/route-log-view.check.mjs && node tests/training-view.check.mjs && node tests/gym-routes.check.mjs && node tests/today.check.mjs && node tests/today-log.check.mjs && node tests/today-added.check.mjs && node tests/session.check.mjs && node tests/route-log.check.mjs && node tests/training.check.mjs && node tests/style.check.mjs && node tests/app-update.check.mjs';
const hasBrowser = spawnSync("node", ["-e", 'require.resolve("playwright")'], { stdio: "ignore" }).status === 0;
const inner = hasBrowser ? `sh -c '${chain}'` : `nix develop /etc/nixos#browser -c sh -c '${chain}'`;
process.exit(
  run("firebase", ["emulators:exec", "--only", "auth,firestore", "--project", "demo-climbing-inc", inner]),
);
