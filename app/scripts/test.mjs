// One command for the whole check: type check, build, emulator, browser.
// Run from app/ in the firebase-web devshell (direnv loads it): npm test
// `npm run test:fast` (argument "fast") runs the checks that start no browser and no build.
// `npm run test:reuse` skips the run when the pass of this git tree is on record (scripts/test-reuse.mjs).
// That shell resolves the playwright module, so the browser checks run in it.
// Another shell falls back to a nested nix develop /etc/nixos#browser.
// Every step prints its time; the summary at the end lists them, slowest first.
import { spawnSync } from "node:child_process";
import { demoBuildEnv } from "./demo-env.mjs";
import { snapshot } from "./test-reuse.mjs";
import { Timer } from "./test-lib.mjs";

const mode = process.argv[2] === "fast" ? "fast" : "full";
const t0 = Date.now();
const start = snapshot(process.cwd()); // the tree under test; the pass is recorded only if it is the same at the end
const timer = new Timer();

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

const hasBrowser = spawnSync("node", ["-e", 'require.resolve("playwright")'], { stdio: "ignore" }).status === 0;
const inner = `node scripts/test-checks.mjs ${mode}`;
const wrapped = mode === "fast" || hasBrowser ? inner : `nix develop /etc/nixos#browser -c ${inner}`;
const env = { TEST_TIMINGS: JSON.stringify(timer.rows), TEST_T0: String(t0), TEST_EMU_T0: String(Date.now()), TEST_START_TREE: start.tree, TEST_START_CLEAN: start.clean ? "1" : "0" };
process.exit(
  spawnSync("firebase", ["emulators:exec", "--config", "firebase.test.json", "--only", "auth,firestore", "--project", "demo-climbing-inc", wrapped], {
    stdio: "inherit",
    env: { ...process.env, ...env },
  }).status ?? 1,
);
