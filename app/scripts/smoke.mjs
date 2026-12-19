// Signed-out smoke check of the live site: read-only, not part of `npm test`.
// Run: npm run smoke
import { spawnSync } from "node:child_process";

process.exit(spawnSync("nix", ["develop", "/etc/nixos#browser", "-c", "node", "tests/smoke.check.mjs"], { stdio: "inherit" }).status ?? 1);
