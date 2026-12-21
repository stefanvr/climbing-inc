// Signed-out smoke check of the live site: read-only, not part of `npm test`.
// Run from app/: npm run smoke
// Runs in the current shell when it resolves the playwright module (firebase-web),
// otherwise in a nested nix develop /etc/nixos#browser.
import { spawnSync } from "node:child_process";

const hasBrowser = spawnSync("node", ["-e", 'require.resolve("playwright")'], { stdio: "ignore" }).status === 0;
const [cmd, ...args] = hasBrowser
  ? ["node", "tests/smoke.check.mjs"]
  : ["nix", "develop", "/etc/nixos#browser", "-c", "node", "tests/smoke.check.mjs"];
process.exit(spawnSync(cmd, args, { stdio: "inherit" }).status ?? 1);
