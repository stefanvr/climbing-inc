// One command for the whole check: type check, build, emulator, browser.
// Run inside the firebase devshell: nix develop /etc/nixos#firebase -c npm test
import { spawnSync } from "node:child_process";

const AUTH_HOST = "127.0.0.1:9099";
const run = (cmd, args, env = {}) =>
  spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }).status ?? 1;

if (run("npx", ["tsc", "--noEmit"]) !== 0) process.exit(1);
if (run("npx", ["vite", "build"], { VITE_AUTH_EMULATOR_HOST: AUTH_HOST }) !== 0) process.exit(1);

const inner = "nix develop /etc/nixos#browser -c node tests/hello-world.check.mjs";
process.exit(
  run("firebase", ["emulators:exec", "--only", "auth", "--project", "demo-climbing-inc", inner]),
);
