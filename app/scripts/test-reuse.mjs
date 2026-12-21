// The pass record of `npm test`, by git tree. A full pass on a clean tree writes a record in the shared git
// directory; `npm run test:reuse` skips the run when the record of the tree exists. A dirty tree never
// reuses and never records. The root dotfiles of the sandbox are untracked and outside the checked folders.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const folders = ["app", "data", "scenarios"];

const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return { status: r.status ?? 1, out: (r.stdout ?? "").trim() };
};

// Clean: no tracked change against HEAD, no untracked file that git does not ignore in the folders.
export function isClean(cwd) {
  if (git(cwd, "diff", "--quiet", "HEAD").status !== 0) return false;
  const top = git(cwd, "rev-parse", "--show-toplevel").out;
  const present = folders.filter((f) => existsSync(join(top, f)));
  return git(top, "ls-files", "--others", "--exclude-standard", "--", ...present).out === "";
}

const recordPath = (cwd, tree) => {
  const dir = git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir").out;
  return join(dir, "test-passes", tree);
};

export const headTree = (cwd) => git(cwd, "rev-parse", "HEAD^{tree}").out;

// The tree hash and the clean state now. `npm test` takes one at its start and passes it to `record`.
export const snapshot = (cwd) => ({ tree: headTree(cwd), clean: isClean(cwd) });

// Write the record. `start` is the snapshot from the start of the run. Returns the path, or null (with the
// reason printed) when the tree was not clean at the start or the end, or changed during the run.
export function record(cwd, summary = "", start = null) {
  const end = snapshot(cwd);
  const why = !end.clean
    ? "Tree not clean: the pass is not recorded."
    : start && !start.clean
      ? "Tree was not clean at the start of the run: the pass is not recorded."
      : start && start.tree !== end.tree
        ? `Tree changed during the run (${start.tree} at the start, ${end.tree} at the end): the pass is not recorded.`
        : null;
  if (why) {
    console.log(why);
    return null;
  }
  const file = recordPath(cwd, end.tree);
  mkdirSync(join(file, ".."), { recursive: true });
  const commit = git(cwd, "rev-parse", "HEAD").out;
  writeFileSync(file, `date: ${new Date().toISOString()}\ncommit: ${commit}\ntree: ${end.tree}\n\n${summary}\n`);
  return file;
}

// The line to print when the pass of this tree is on record, otherwise null.
export function reusedLine(cwd) {
  if (!isClean(cwd)) return null;
  const tree = headTree(cwd);
  const file = recordPath(cwd, tree);
  if (!existsSync(file)) return null;
  const text = readFileSync(file, "utf8");
  const field = (key) => text.match(new RegExp(`^${key}: (.*)$`, "m"))?.[1] ?? "unknown";
  return `REUSED: npm test passed on tree ${tree} (commit ${field("commit")}, ${field("date")})`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const line = reusedLine(process.cwd());
  if (line) {
    console.log(line);
    process.exit(0);
  }
  console.log("No reusable pass: running the full npm test.");
  process.exit(spawnSync("node", ["scripts/test.mjs"], { stdio: "inherit" }).status ?? 1);
}
