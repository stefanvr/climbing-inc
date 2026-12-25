// One worker of `npm test` (started by scripts/test.mjs inside its own Auth and Firestore emulators, in its own port block).
// Usage: node scripts/test-worker.mjs <run dir> full|fast
// The worker takes checks from the queue in <run dir>/queue.json, longest first. A claim is a new folder in <run dir>/claims, so
// no two workers run one check. Each check's whole output goes to <run dir>/results/ when it ends; the runner prints it.
// A worker that runs a browser check first builds its own copy of the app in <run dir>/dist-b<block>: the build holds the emulator
// hosts of this worker's block (scripts/demo-env.mjs), and `vite preview` serves it (CLIMBING_INC_DIST, vite.config.ts).
// Vite locks one build or preview for each project; `--bypass-lock` lets the workers build and serve side by side.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { demoBuildEnv } from "./demo-env.mjs";
import { block } from "./ports.mjs";
import { browserChecks } from "./test-lib.mjs";

const [runDir, mode] = process.argv.slice(2);
const queue = JSON.parse(readFileSync(join(runDir, "queue.json"), "utf8"));
const dist = join(runDir, `dist-b${block}`);
const env = { ...process.env, CLIMBING_INC_DIST: dist };
const browser = browserChecks();
const put = (name, data) => {
  writeFileSync(join(runDir, `${name}.tmp`), JSON.stringify(data));
  renameSync(join(runDir, `${name}.tmp`), join(runDir, name));
};
mkdirSync(join(runDir, "claims"), { recursive: true });
mkdirSync(join(runDir, "results"), { recursive: true });
put(`worker-${block}.json`, { block, started: Date.now() });

const run = (cmd, args, extra = {}) => {
  const t0 = performance.now();
  const r = spawnSync(cmd, args, { encoding: "utf8", env: { ...env, ...extra }, maxBuffer: 1 << 28 });
  return { status: r.status ?? 1, output: `${r.stdout ?? ""}${r.stderr ?? ""}`, seconds: (performance.now() - t0) / 1000 };
};

let built = false;
let failed = false;
let done = 0;
for (const file of queue) {
  if (existsSync(join(runDir, "abort"))) break;
  try {
    mkdirSync(join(runDir, "claims", file.replace(/\W/g, "_")));
  } catch {
    continue; // another worker has it
  }
  if (!built && browser.has(file)) {
    built = true;
    const build = run("npx", ["vite", "build", "--bypass-lock"], demoBuildEnv);
    put(`results/build-b${block}.json`, { file: `vite build (block ${block})`, block, ...build, silent: build.status === 0 });
    if (build.status !== 0) failed = true;
  }
  const result = run("node", [file]);
  if (result.status !== 0) failed = true;
  done++;
  put(`results/${file.replace(/\W/g, "_")}.json`, { file, block, ...result });
}
put(`worker-${block}-done.json`, { block, finished: Date.now(), checks: done });
process.exit(failed ? 1 : 0);
