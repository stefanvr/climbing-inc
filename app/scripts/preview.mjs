// The live preview and the branch review preview: `npm run preview:branch [slug]`, `npm run preview:branch -- --stop`.
// Runs `npm run dev` of the main checkout or of the worktree of `work/<slug>`, detached, at http://localhost:5173 plus the machine offset.
// One preview at a time: the state file in the main checkout's app/ names the process group this command started.
import { execFileSync, spawn } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { devPorts, devUrl, viteDevPort } from "./ports.mjs";

export const PORTS = [viteDevPort, devPorts.auth.port, devPorts.firestore.port, devPorts.hub.port, devPorts.logging.port];
export const URL_PREVIEW = devUrl;

// Parse `git worktree list --porcelain` into [{ path, branch|null }].
export const parseWorktrees = (text) =>
  text
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.trim().split("\n");
      const path = lines.find((l) => l.startsWith("worktree "))?.slice(9);
      const ref = lines.find((l) => l.startsWith("branch "))?.slice(7);
      return path ? { path, branch: ref ? ref.replace(/^refs\/heads\//, "") : null } : null;
    })
    .filter(Boolean);

export const workBranches = (worktrees) => worktrees.filter((w) => w.branch?.startsWith("work/")).map((w) => w.branch);

// No slug: the main checkout (the first worktree). A slug: the worktree of `work/<slug>`. Otherwise an error message.
export const resolveTarget = (worktrees, slug) => {
  if (!slug) return { path: worktrees[0].path, branch: worktrees[0].branch ?? "(detached)" };
  const found = worktrees.find((w) => w.branch === `work/${slug}`);
  if (found) return { path: found.path, branch: found.branch };
  const known = workBranches(worktrees);
  return { error: `No worktree for branch work/${slug}. Work branches with a worktree: ${known.length ? known.join(", ") : "none"}.` };
};

const portBusy = (port) =>
  Promise.all(
    ["127.0.0.1", "::1"].map(
      (host) =>
        new Promise((resolve) => {
          const s = net.connect({ port, host });
          s.once("connect", () => (s.destroy(), resolve(true)));
          s.once("error", () => resolve(false));
        }),
    ),
  ).then((r) => r.some(Boolean));
const busyPorts = async () => (await Promise.all(PORTS.map(async (p) => ((await portBusy(p)) ? p : null)))).filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

// Field 22 of /proc/<pid>/stat: the start time of the process, in clock ticks since boot. Null when the process is gone.
export const startTimeOf = (pid) => {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19] ?? null;
  } catch {
    return null;
  }
};

// A recorded group may be signalled only when the live process has the start time that was recorded.
// A state file without a start time, or with another one, is stale: its PID may belong to an unrelated process.
export const mayKill = (state, liveStartTime) => Boolean(state?.pgid && state.startTime && liveStartTime && state.startTime === liveStartTime);

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

async function stopRecorded(stateFile) {
  if (!existsSync(stateFile)) return;
  let state;
  try {
    state = JSON.parse(readFileSync(stateFile, "utf8"));
  } catch {
    state = null;
  }
  if (mayKill(state, startTimeOf(state?.pgid))) {
    for (const [sig, wait] of [["SIGTERM", 20000], ["SIGKILL", 5000]]) {
      try {
        process.kill(-state.pgid, sig);
      } catch {}
      for (let t = 0; t < wait && alive(state.pgid); t += 250) await sleep(250);
      if (!alive(state.pgid)) break;
    }
  }
  rmSync(stateFile, { force: true });
}

async function main() {
  const args = process.argv.slice(2);
  const stop = args.includes("--stop");
  const slug = args.find((a) => !a.startsWith("--"));
  const here = git(process.cwd(), "rev-parse", "--show-toplevel");
  const worktrees = parseWorktrees(git(here, "worktree", "list", "--porcelain"));
  const mainApp = join(worktrees[0].path, "app");
  const stateFile = join(mainApp, ".preview-state.json");
  const logFile = join(mainApp, "preview.log");

  let target;
  if (!stop) {
    target = resolveTarget(worktrees, slug);
    if (target.error) return fail(target.error);
    if (!existsSync(join(target.path, "app/node_modules"))) return fail(`${target.path}/app has no node_modules. This command installs nothing.`);
  }

  await stopRecorded(stateFile);
  for (let t = 0; t < 10000 && (await busyPorts()).length; t += 500) await sleep(500);
  const busy = await busyPorts();
  if (busy.length) return fail(`Port ${busy.join(", ")} is busy, and this command did not start the process that holds it. Stop that process first.`);
  if (stop) return console.log(`Preview stopped. Ports ${PORTS.join(", ")} are free.`);

  const out = openSync(logFile, "w");
  const child = spawn("npm", ["run", "dev"], { cwd: join(target.path, "app"), detached: true, stdio: ["ignore", out, out] });
  child.unref();
  closeSync(out);
  writeFileSync(stateFile, JSON.stringify({ pgid: child.pid, startTime: startTimeOf(child.pid), branch: target.branch, path: target.path }));

  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    if (!alive(child.pid)) break;
    try {
      if ((await fetch(URL_PREVIEW)).ok) {
        const commit = git(target.path, "rev-parse", "--short", "HEAD");
        console.log(`Preview: ${target.branch} @ ${commit} at ${URL_PREVIEW} (log: ${logFile})`);
        return;
      }
    } catch {}
    await sleep(500);
  }
  const tail = readFileSync(logFile, "utf8").split("\n").slice(-20).join("\n");
  await stopRecorded(stateFile);
  fail(`The preview did not answer at ${URL_PREVIEW}. Log tail (${logFile}):\n${tail}`);
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
