// One command for the whole check: type check, build, emulator, browser.
// Run inside the firebase devshell: nix develop /etc/nixos#firebase -c npm test
import { spawnSync } from "node:child_process";

const AUTH_HOST = "127.0.0.1:9099";
const run = (cmd, args, env = {}) =>
  spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;

if (run("node", ["scripts/check-catalog.mjs"]) !== 0) process.exit(1); // C11: bad catalog data stops the check
if (run("node", ["scripts/check-basecamp.mjs"]) !== 0) process.exit(1); // B13 to B17: bad Basecamp data stops the check
if (run("npx", ["tsc", "--noEmit"]) !== 0) process.exit(1);
if (run("npx", ["vite", "build"], { VITE_AUTH_EMULATOR_HOST: AUTH_HOST, VITE_FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }) !== 0) process.exit(1);

if (run("node", ["tests/icons.check.mjs"]) !== 0) process.exit(1); // A28: the app icons

const inner = "nix develop /etc/nixos#browser -c sh -c 'node tests/app-shell.check.mjs && node tests/catalog.check.mjs && node tests/catalog-data.check.mjs && node tests/basecamp-data.check.mjs && node tests/basecamp-rules.check.mjs && node tests/seed-basecamp.check.mjs && node tests/basecamp.check.mjs && node tests/style.check.mjs && node tests/app-update.check.mjs'";
process.exit(
  run("firebase", ["emulators:exec", "--only", "auth,firestore", "--project", "demo-climbing-inc", inner]),
);
