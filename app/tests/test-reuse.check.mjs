// The pass record of npm test, by git tree (scripts/test-reuse.mjs), in a temporary git repository, without a browser.
// A clean tree with a record is reused; a dirty tree is neither reused nor recorded; another tree is not reused.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { headTree, isClean, record, reusedLine, snapshot } = await import(pathToFileURL(join(process.cwd(), "scripts/test-reuse.mjs")).href);

let failed = false;
const check = (name, ok) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failed = true;
};

const repo = mkdtempSync(join(tmpdir(), "test-reuse-"));
const git = (...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=/dev/null", ...args], { cwd: repo, encoding: "utf8" }).trim();
try {
  git("init", "-q");
  for (const d of ["app", "data", "scenarios"]) mkdirSync(join(repo, d));
  writeFileSync(join(repo, ".gitignore"), "node_modules\n");
  writeFileSync(join(repo, "app/a.txt"), "one\n");
  git("add", "-A");
  git("commit", "-q", "-m", "one");
  const commit = git("rev-parse", "HEAD");

  check("TR1 a clean tree without a record is not reused", reusedLine(repo) === null);
  const firstTree = headTree(repo);
  const file = record(repo, "summary line");
  check("TR2 a clean tree is recorded in the shared git directory", file !== null && file.includes("test-passes") && existsSync(file));
  const line = reusedLine(repo);
  check(
    "TR3 a clean tree with a record is reused, with the tree, the commit and the date",
    line !== null && line.startsWith(`REUSED: npm test passed on tree ${headTree(repo)} (commit ${commit}, `),
  );

  writeFileSync(join(repo, ".sandbox-dotfile"), "");
  mkdirSync(join(repo, "app/node_modules"));
  writeFileSync(join(repo, "app/node_modules/x"), "");
  check("TR4 an untracked root dotfile and an ignored folder leave the tree clean", isClean(repo) && reusedLine(repo) !== null);

  writeFileSync(join(repo, "app/a.txt"), "changed\n");
  check("TR5 a tracked change makes the tree dirty: not reused", !isClean(repo) && reusedLine(repo) === null);
  git("checkout", "--", "app/a.txt");
  writeFileSync(join(repo, "data/new.txt"), "new\n");
  check("TR6 an untracked file in data/ makes the tree dirty: not reused", !isClean(repo) && reusedLine(repo) === null);
  rmSync(join(repo, "data/new.txt"));

  writeFileSync(join(repo, "app/a.txt"), "two\n");
  git("add", "app/a.txt");
  const dirtyTree = git("write-tree"); // the hash of the dirty content: no commit has this tree yet
  git("reset", "-q");
  const dirtyRecord = join(file, "..", dirtyTree);
  check("TR7 a dirty tree is not recorded: record() returns null and no record exists for its hash", record(repo, "x") === null && !existsSync(dirtyRecord));
  const start = snapshot(repo);
  check("TR10 a dirty start is not recorded, even when the tree is clean at the end", start.clean === false);
  git("commit", "-q", "-am", "two");
  check("TR11 a start tree that differs from the end tree is not recorded", record(repo, "y", { tree: firstTree, clean: true }) === null && !existsSync(dirtyRecord) && !existsSync(join(file, "..", headTree(repo))));
  check("TR13 a dirty start is not recorded", record(repo, "w", { tree: headTree(repo), clean: false }) === null && !existsSync(join(file, "..", headTree(repo))));
  check("TR12 a start tree that equals the end tree is recorded", record(repo, "z", snapshot(repo)) !== null);
  rmSync(join(file, "..", headTree(repo)));
  check("TR8 another tree is not reused", headTree(repo) !== firstTree && reusedLine(repo) === null);
  check("TR9 the first tree stays on record", existsSync(file));
} finally {
  rmSync(repo, { recursive: true, force: true });
}
if (failed) process.exit(1);
console.log("all checks passed");
