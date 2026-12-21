// The pure parts of `npm run preview:branch` (scripts/preview.mjs): worktree parsing, slug to worktree, the unknown-slug message.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const { mayKill, parseWorktrees, resolveTarget, startTimeOf, workBranches } = await import(pathToFileURL(join(process.cwd(), "scripts/preview.mjs")).href);

let failed = false;
const check = (name, ok) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failed = true;
};

const porcelain = `worktree /r
HEAD aaa
branch refs/heads/main

worktree /r/.claude/worktrees/agent-1
HEAD bbb
branch refs/heads/work/alpha

worktree /r/.claude/worktrees/odd-name
HEAD ccc
branch refs/heads/work/beta

worktree /r/.claude/worktrees/loose
HEAD ddd
detached
`;
const list = parseWorktrees(porcelain);
check("PV1 the parser reads path and branch, and null for a detached worktree", list.length === 4 && list[1].branch === "work/alpha" && list[3].branch === null);
check("PV2 no slug resolves to the main checkout", resolveTarget(list).path === "/r" && resolveTarget(list).branch === "main");
check("PV3 a slug resolves to its worktree, whatever the folder is called", resolveTarget(list, "beta").path === "/r/.claude/worktrees/odd-name");
const unknown = resolveTarget(list, "nope");
check("PV4 an unknown slug gives an error that lists the work branches with a worktree", !unknown.path && unknown.error.includes("work/nope") && unknown.error.includes("work/alpha, work/beta"));
check("PV5 only work branches are listed", workBranches(list).join() === "work/alpha,work/beta");
check("PV6 the same start time allows the kill", mayKill({ pgid: 10, startTime: "500" }, "500"));
check("PV7 another start time forbids the kill", !mayKill({ pgid: 10, startTime: "500" }, "900"));
check("PV8 a state file without a start time forbids the kill", !mayKill({ pgid: 10 }, "500"));
check("PV9 a gone process forbids the kill", !mayKill({ pgid: 10, startTime: "500" }, null));
check("PV10 the start time of this process reads as a number", /^\d+$/.test(startTimeOf(process.pid) ?? ""));
process.exit(failed ? 1 : 0);
